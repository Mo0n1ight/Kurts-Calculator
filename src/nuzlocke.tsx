// Nuzlocke run tracker: boss order with level caps, an encounter log by area, and a graveyard.
// One run per calc game, kept in localStorage. Marks follow each Pokémon by its personality value (DVs before Gen 3),
// so loading a newer save keeps them.
import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {MonSet, SPECIES_NAMES, MOVE_NAMES, PACK, MODE, gen, emptySet, getSpecies, getMove, monStat, STATS, STAT_LABEL} from './engine';
import {TypeChip} from './components';
import {defaultMoves} from './pokeapi';
import type {PackMon, Trainer} from './packgen';
import {VERSION_GROUP} from './packgen';
import SRC_JSON from './nuzroutes/index.json';
import {PACK_SRC, VG_SRC, TRAINER_DOC, trainerAreas, areaId, findArea, within, R, words, familyOf, isBoss, variantOf, starterPlan, fitsStarter, sourcesFor, tKey, aceLevel, trainerLabel, MAINLINE, gameForList, baseName, otherVersion} from './nuzdata';
import {PACKS} from './packload';
import {BoxSprite, saveMonToSet} from './boxpage';
import type {SaveFile, SaveMon} from './saves';


export type Status = '' | 'caught' | 'dead' | 'failed' | 'skipped';
export interface Enc { species: string; nick: string; status: Status; pid?: number; level?: number }
export interface Grave { key: string; area: string; species: string; nick: string; level: number; killer: string; move: string; epitaph: string; date: string; respects: number }
export interface Run {
  name: string; vg: string; src?: string; dupes: boolean;
  beaten: string[]; hidden: string[]; order: string[]; variant: string; starter?: number; showAll: boolean; blind?: boolean;
  extra: {key: string; name: string}[]; enc: Record<string, Enc>; graves: Grave[];
}

// ---------- Games and storage ----------
const VG_LABEL: Record<string, string> = {
  'red-blue': 'Red / Blue', yellow: 'Yellow', 'gold-silver': 'Gold / Silver', crystal: 'Crystal', 'ruby-sapphire': 'Ruby / Sapphire', emerald: 'Emerald',
  'firered-leafgreen': 'FireRed / LeafGreen', 'diamond-pearl': 'Diamond / Pearl', platinum: 'Platinum', 'heartgold-soulsilver': 'HeartGold / SoulSilver',
  'black-white': 'Black / White', 'black-2-white-2': 'Black 2 / White 2', 'x-y': 'X / Y', 'omega-ruby-alpha-sapphire': 'Omega Ruby / Alpha Sapphire',
  'sun-moon': 'Sun / Moon', 'ultra-sun-ultra-moon': 'Ultra Sun / Ultra Moon', 'lets-go-pikachu-lets-go-eevee': "Let's Go Pikachu / Eevee",
  'sword-shield': 'Sword / Shield', 'the-isle-of-armor': 'Isle of Armor', 'the-crown-tundra': 'Crown Tundra',
};
const GEN_VG: Record<number, string> = {1: 'red-blue', 2: 'crystal', 3: 'emerald', 4: 'platinum', 5: 'black-white', 6: 'x-y', 7: 'sun-moon', 8: 'sword-shield'};
const defaultVg = () => (PACK ? VERSION_GROUP[PACK.id] : MODE === 'classic' ? GEN_VG[gen.num] : '') || '';
const runKey = (game: string) => `kurt-nuz-${game}`;

// Area lists in play order, with boss battles, from Nuzlocke Redux and Emi's Calc (see scripts/import-nuzlocke-routes.mjs).
// Older lists from PokeAPI ("pa:<version group>") are ordered by their wild Pokémon's levels.
interface SrcInfo { title: string; from: string; areas: number; bosses: number }
const SRC_INDEX = SRC_JSON as Record<string, SrcInfo>;
const srcLoaders = import.meta.glob(['./nuzroutes/*.json', '!./nuzroutes/index.json']);
const methodLoaders = import.meta.glob('./nuzmethods/*.json');
type Methods = Record<string, Record<string, [string, number, number, number][]>>;
// Nuzlocke Redux's lists of the official games -> the PokeAPI version group whose encounter methods they follow.
const METHOD_VG: Record<string, string> = {'nr-red': 'red-blue', 'nr-blue': 'red-blue', 'nr-rb': 'red-blue', 'nr-yel': 'yellow', 'nr-gold': 'gold-silver', 'nr-silv': 'gold-silver',
  'nr-gsc': 'crystal', 'nr-crys': 'crystal', 'nr-ruby': 'ruby-sapphire', 'nr-saph': 'ruby-sapphire', 'nr-em': 'emerald', 'nr-fr': 'firered-leafgreen', 'nr-lg': 'firered-leafgreen',
  'nr-frlg': 'firered-leafgreen', 'nr-d': 'diamond-pearl', 'nr-p': 'diamond-pearl', 'nr-dp': 'diamond-pearl', 'nr-pt': 'platinum', 'nr-plat': 'platinum',
  'nr-hg': 'heartgold-soulsilver', 'nr-ss': 'heartgold-soulsilver', 'nr-bl': 'black-white', 'nr-wh': 'black-white', 'nr-bl2n': 'black-2-white-2', 'nr-bl2c': 'black-2-white-2',
  'nr-wh2n': 'black-2-white-2', 'nr-wh2c': 'black-2-white-2', 'nr-x': 'x-y', 'nr-y': 'x-y', 'nr-xy': 'x-y', 'nr-or': 'omega-ruby-alpha-sapphire', 'nr-as': 'omega-ruby-alpha-sapphire',
  'nr-sun': 'sun-moon', 'nr-moon': 'sun-moon', 'nr-usun': 'ultra-sun-ultra-moon', 'nr-umoon': 'ultra-sun-ultra-moon', 'nr-sw': 'sword-shield', 'nr-sh': 'sword-shield',
  // Drayano's hacks, from their own documentation (scripts/import-hack-methods.mjs).
  'nr-renplat': 'hack-renplat', 'nr-stormsilv': 'hack-sgss', 'nr-sacredgold': 'hack-sgss', 'nr-blazevolt2_n': 'hack-bb2redux', 'nr-blazevolt2_c': 'hack-bb2redux',
  'nr-blaze': 'hack-bbvw', 'nr-volt': 'hack-bbvw'};
// The list's area name as PokeAPI's location ("The Old Chateau" is "Old Chateau", "Fuschia" is "Fuchsia").
const LOC_FIX: Record<string, string> = {vermillioncity: 'vermilioncity', fuschiacity: 'fuchsiacity', theoldchateau: 'oldchateau', thelosttower: 'losttower', routes219: 'route219', fiveisalnd: 'fiveisland', sixisalnd: 'sixisland', giantschasm: 'giantchasm', driftveildrawbidge: 'driftveildrawbridge'};
function methodsFor(M: Methods, area: string, species: string): Way[] | null {
  let id = tid(area.split('~')[0].replace(/\([^)]*\)/g, '').normalize('NFD')); id = LOC_FIX[id] || id;
  const locs = M[id] ? [id] : Object.keys(M).filter(x => x.startsWith(id) || (id.startsWith(x) && !/\d/.test(id.charAt(x.length))));
  const ways = locs.flatMap(L => M[L][species] || []);
  return ways.length ? ways.map(([how, lo, , pct]) => ({how, lv: lo || undefined, pct: pct || undefined})) : null;
}
type SrcRow = {a: string; m: [string, number?, number?, string?][]; v?: string; id?: string} | {b: string; g: string; at: string};
const defaultSrc = () => (PACK ? PACK_SRC[PACK.id] : '') || VG_SRC[defaultVg()] || (defaultVg() ? `pa:${defaultVg()}` : '');
const srcOf = (run: Run) => run.src ?? defaultSrc();
const areaKey = (name: string) => `a:${tid(name)}`;
const STARTER_KEY = 'a:starter'; // areaKey('Starter')
const newRun = (): Run => ({name: '', vg: defaultVg(), src: defaultSrc(), dupes: true, beaten: [], hidden: [], order: [], variant: '', showAll: false, extra: [], enc: {}, graves: []});
export const loadRun = (game: string): Run => {
  try {
    const r = JSON.parse(localStorage.getItem(runKey(game)) || '');
    if (r?.enc) {
      // 0.03 runs keyed areas by PokeAPI location id; they are keyed by name now, so any area list can match them.
      const names = new Map((R.games[r.vg] || []).map(a => [`loc:${a[0]}`, a[1]]));
      const fix = (k: string) => (names.has(k) ? areaKey(names.get(k)!) : k);
      const enc = Object.fromEntries(Object.entries(r.enc).map(([k, e]) => [fix(k), e]));
      return {...newRun(), ...r, src: r.src ?? srcOf(r), enc, graves: (r.graves || []).map((g: Grave) => ({...g, key: fix(g.key)})),
        extra: (r.extra || []).map((x: {key: string; name: string}) => ({...x, key: x.key.startsWith('loc:') ? areaKey(x.name) : x.key}))};
    }
  } catch { /* new run */ }
  return newRun();
};
/** Personality values of the Pokémon that died in this game's run (the Box page marks them). */
export const deadPids = (game: string) => new Set(Object.values(loadRun(game).enc).filter(e => e.status === 'dead' && e.pid != null).map(e => e.pid!));
const loadSave = (): SaveFile | null => { try { return JSON.parse(localStorage.getItem('kurt-save-v1') || 'null'); } catch { return null; } };

// ---------- Names and the dupes clause ----------
const tid = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
let nameMap: Map<string, string> | null = null;
const calcName = (ident: string) => {
  if (!nameMap || nameMap.size !== SPECIES_NAMES.length) nameMap = new Map(SPECIES_NAMES.map(n => [tid(n), n]));
  return nameMap.get(tid(ident)) || ident.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join('-');
};
// ---------- A boss's team, ready to read ----------
const KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
const packSet = (m: PackMon): MonSet => ({...emptySet(), species: m.s, nature: m.n || 'Hardy', ability: m.a, item: m.it, moves: [...m.m, '', '', '', ''].slice(0, 4),
  level: m.l, evs: Object.fromEntries(KEYS.map((k, i) => [k, m.ev[i] ?? 0])) as any, ivs: Object.fromEntries(KEYS.map((k, i) => [k, m.iv[i] ?? 0])) as any});

function TeamMon({m}: {m: PackMon}) {
  const set = useMemo(() => packSet(m), [m]);
  const [auto, setAuto] = useState<string[]>([]);
  useEffect(() => {
    const vg = PACK ? VERSION_GROUP[PACK.id] : undefined;
    if (m.m.length || !vg) return;
    let live = true;
    defaultMoves(m.s, m.l || 50, vg).then(mv => live && setAuto(mv)).catch(() => { /* offline */ });
    return () => { live = false; };
  }, [m]);
  const sp = getSpecies(set.species);
  const moves = m.m.length ? m.m : auto;
  return <div className="tmon">
    <div className="tmhead"><BoxSprite species={m.s} /><div>
      <div className="tmname">{m.s} <span className="muted">Lv {m.l}</span></div>
      <div>{sp?.types.map(t => <TypeChip key={t} t={t} small />)}</div>
      {m.it && <div className="tmitem" title="Held item">{m.it}</div>}
      <div className="muted small">{[m.a, gen.num >= 3 && m.n].filter(Boolean).join(' · ')}</div>
    </div></div>
    <div className={'tmmoves' + (m.m.length ? '' : ' auto')} title={m.m.length ? '' : 'Moves not listed: default level-up moves'}>
      {moves.map(mv => { const d = getMove(mv); return <div key={mv}>{d && <TypeChip t={d.type} small abbr />}<span>{mv}</span>
        <span className={'muted pw ' + (d?.category === 'Physical' ? 'phys' : d?.category === 'Special' ? 'spec' : '')}>{d?.basePower || ''}</span></div>; })}
    </div>
    {sp && <div className="tmstats">{STATS.map(k => <span key={k}><b>{STAT_LABEL[k]}</b>{monStat(set, k)}</span>)}</div>}
  </div>;
}
function BossTeam({t}: {t: Trainer}) {
  return <div className="bteamgrid">{t.mons.map((m, i) => <TeamMon key={i} m={m} />)}</div>;
}

// ---------- Picking an area's encounter ----------
interface Way { how: string; lv?: number; pct?: number }
interface Mon { s: string; lv?: number; pct?: number; how?: string; ways?: Way[] }
// How a Pokémon is found, as a small icon on its card: grass (or a cave's floor), water, rods, gifts...
const CAVE = /cave|tunnel|cavern|\bmt\.?\s|mount|tower|ruins|chamber|grotto|hideout|victory road|\bmine\b|falls|pillar|path\b|\bden\b|underground|chateau|catacomb|seafloor|abyssal|dungeon/i;
const WAY_ICON: Record<string, [string, string]> = {
  walking: ['🌿', 'Grass'], cave: ['🦇', 'Cave / walking'], surfing: ['🌊', 'Surfing'], 'old-rod': ['🎣', 'Old Rod'], 'good-rod': ['🎣', 'Good Rod'], 'super-rod': ['🎣', 'Super Rod'],
  fishing: ['🎣', 'Fishing'], rock: ['🪨', 'Rock Smash'], headbutt: ['🌳', 'Headbutt'], honey: ['🍯', 'Honey tree'], 'local-honey-tree': ['🍯', 'Honey tree'], 'global-honey-tree': ['🍯', 'Honey tree'],
  gift: ['🎁', 'Gift'], egg: ['🥚', 'Egg'], static: ['⭐', 'Static encounter'], trade: ['🔄', 'Trade'], underwater: ['🤿', 'Diving'], roaming: ['💨', 'Roaming'],
  swarm: ['🐝', 'Swarm'], radar: ['📡', 'Poké Radar'], horde: ['👥', 'Horde'], grotto: ['🕳️', 'Hidden Grotto'],
};
const ROD_MARK: Record<string, string> = {'old-rod': 'O', 'good-rod': 'G', 'super-rod': 'S'};
const wayKey = (how: string, area: string) => (how === 'walking' && CAVE.test(area) ? 'cave' : how);
// Drawn icons where an emoji doesn't look like the game: a patch of tall grass, and a cracked Rock Smash boulder.
const TALL_GRASS = <svg viewBox="0 0 16 16" width="1.15em" height="1.15em" aria-hidden="true">
  <path d="M1 15 L2.5 6 L4 11 L5.5 3 L7.5 10 L8.5 4 L10 10 L11.5 2.5 L13 11 L14 6.5 L15 15 Z" fill="#3f9b3a" stroke="#1f5e22" strokeWidth=".8" strokeLinejoin="round" />
  <path d="M3.2 15 L4.6 9 L6 15 M8 15 L9.3 8.5 L10.6 15 M11.6 15 L12.8 10 L14 15" fill="#6cc25a" stroke="#1f5e22" strokeWidth=".6" strokeLinejoin="round" />
</svg>;
const SMASH_ROCK = <svg viewBox="0 0 16 16" width="1.15em" height="1.15em" aria-hidden="true">
  <path d="M2 13.5 C1 11 1.5 7 4 5 C6 3 10 2.8 12.3 4.6 C14.6 6.4 15.3 10.5 14 13.5 Z" fill="#a98b6a" stroke="#5a4330" strokeWidth=".9" strokeLinejoin="round" />
  <path d="M4.5 6.2 C6 4.6 8.6 4.2 10.4 5" fill="none" stroke="#d6bf9f" strokeWidth=".9" strokeLinecap="round" />
  <path d="M8 4.2 L7.2 7 L9 8.6 L8 11.5 M9 8.6 L11.4 9.4 M7.2 7 L5 8" fill="none" stroke="#5a4330" strokeWidth=".8" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M1.2 13.5 H14.8" stroke="#5a4330" strokeWidth=".9" strokeLinecap="round" />
</svg>;
const WAY_SVG: Record<string, React.ReactElement> = {walking: TALL_GRASS, rock: SMASH_ROCK};
function WayIcon({how, area}: {how: string; area: string}) {
  const k = wayKey(how, area), [icon, label] = WAY_ICON[k] || ['❔', how.replace(/-/g, ' ')];
  return <span className="away" title={label}>{WAY_SVG[k] || icon}{ROD_MARK[k] && <b>{ROD_MARK[k]}</b>}</span>;
}
// One line per way to meet the Pokémon: its icon, then its level and rate (ways that read the same shown once).
function wayLines(m: Mon, area: string): {k: string; how: string; text: string}[] {
  if (!m.ways?.length) return wayText(m) ? [{k: '', how: '', text: wayText(m)}] : [];
  const seen = new Set<string>();
  return m.ways.map(w => ({k: wayKey(w.how, area), how: w.how, text: wayText(w)})).filter(l => !seen.has(l.k + l.text) && !!seen.add(l.k + l.text));
}
const wayText = (w: {lv?: number; pct?: number}) => `${w.lv ? `Lv ${w.lv}` : ''}${w.lv && w.pct ? ' · ' : ''}${w.pct ? `${w.pct}%` : ''}`;
function AreaPicker({value, mons, dupe, onPick, area = ''}: {value: string; mons: Mon[]; dupe: (s: string) => boolean; onPick: (s: string) => void; area?: string}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const btn = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({left: 0, top: 0});
  // As many sprites as the column has room for (it widens when the boss order is folded away), then "+N".
  const [fit, setFit] = useState(8);
  useLayoutEffect(() => {
    const b = btn.current; if (!b || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setFit(Math.max(3, Math.floor((b.clientWidth - 40) / 24))));
    ro.observe(b); return () => ro.disconnect();
  }, []);
  // The page is zoomed to fit the window: the button's screen position is divided by that zoom to place the popup.
  const show = () => { const b = btn.current!, r = b.getBoundingClientRect(), z = r.width / (b.offsetWidth || r.width) || 1;
    const below = r.bottom / z + 330 <= window.innerHeight / z;
    setPos({left: r.left / z, top: below ? r.bottom / z + 2 : r.top / z - 330}); setText(''); setOpen(true); };
  const pick = (s: string) => { onPick(s); setOpen(false); };
  return <>
    <button ref={btn} className={'apick' + (value ? ' has' : '')} onClick={show} title={mons.length ? `${mons.length} Pokémon in this area` : 'Pick a Pokémon'}>
      {value ? <><BoxSprite species={value} /><span>{value}</span></>
        : mons.length ? <span className="astrip">{(mons.length > fit ? mons.slice(0, fit - 1) : mons).map(m => <BoxSprite key={m.s} species={m.s} />)}{mons.length > fit && <span className="muted">+{mons.length - fit + 1}</span>}</span>
        : <span className="muted">Pick a Pokémon</span>}
    </button>
    {open && <div className="apop-bg" onClick={() => setOpen(false)}>
      <div className="apop" style={{left: pos.left, top: Math.max(0, pos.top)}} onClick={e => e.stopPropagation()}>
        {mons.length > 0 && <div className="agrid">{mons.map(m => <button key={m.s} className={'atile' + (dupe(m.s) ? ' dupe' : '') + (m.s === value ? ' on' : '')} onClick={() => pick(m.s)}
          title={m.ways?.length ? `${m.s}: ${m.ways.map(w => `${(WAY_ICON[wayKey(w.how, area)] || [, w.how])[1]}${wayText(w) ? ` (${wayText(w)})` : ''}`).join(', ')}` : m.s}>
          <BoxSprite species={m.s} /><span>{m.s}</span>
          {wayLines(m, area).map((l, j) => <span key={j} className="ainfo">{l.how && <WayIcon how={l.how} area={area} />}{l.text}</span>)}
          {dupe(m.s) && <i>dupe</i>}</button>)}</div>}
        <div className="aother">
          <input autoFocus list="dl-species" value={text} placeholder={mons.length ? 'Something else (gift, trade, hack change)…' : 'Search any Pokémon…'}
            onChange={e => { setText(e.target.value); if (SPECIES_NAMES.includes(e.target.value)) pick(e.target.value); }}
            onKeyDown={e => { if (e.key === 'Enter' && text.trim()) pick(text.trim()); if (e.key === 'Escape') setOpen(false); }} />
          {value && <button onClick={() => pick('')}>Clear</button>}
        </div>
      </div>
    </div>}
  </>;
}

// ---------- Tombstones ----------
const EPITAPHS = [
  'Crit happens.', 'It was only a 6.25% chance.', 'The calc said it would live.', 'Should have used Protect.', 'Outsped and outplayed.',
  'Died as it lived: underleveled.', 'Never trust a 90% move.', 'Gone, but still in the PC in spirit.', 'It tried its best.',
  'Hit by the high roll.', 'Fainted doing what it loved: tanking.', 'Forgot the AI had coverage.', 'Should have stayed in the box.',
  'Rest easy. You carried us.', 'Sturdy in our hearts.', 'Switched in. Never switched out.',
];

function Tombstone({g, big}: {g: Grave; big?: boolean}) {
  return <div className={'tomb' + (big ? ' big' : '')}>
    <div className="stone">
      <div className="rip">R.I.P.</div>
      <span className="ghost"><BoxSprite species={g.species} /></span>
      <div className="tname">{g.nick || g.species}</div>
      {g.nick && g.nick !== g.species && <div className="tsp">{g.species}</div>}
      <div className="tlv">Lv {g.level || '?'}{g.area ? ` · ${g.area}` : ''}</div>
      {(g.killer || g.move) && <div className="tkill">Fell to {g.killer || 'a wild Pokémon'}{g.move ? `'s ${g.move}` : ''}</div>}
      {g.epitaph && <div className="tep">“{g.epitaph}”</div>}
      {big && <div className="tdate">{g.date}</div>}
    </div>
    <div className="grass" />
  </div>;
}

function TombModal({g, trainers, onSave, onClose}: {g: Grave; trainers: string[]; onSave: (g: Grave) => void; onClose: () => void}) {
  const [d, setD] = useState(g);
  const u = (p: Partial<Grave>) => setD(x => ({...x, ...p}));
  return <div className="tmodal" onClick={onClose}>
    <div className="tbox" onClick={e => e.stopPropagation()}>
      <Tombstone g={d} big />
      <div className="tform">
        <h2>Here lies {d.nick || d.species}</h2>
        <label>Fell to<input list="dl-nuz-trainers" value={d.killer} placeholder="Trainer or wild Pokémon" onChange={e => u({killer: e.target.value})} /></label>
        <label>Move<input list="dl-nuz-moves" value={d.move} placeholder="The move that did it" onChange={e => u({move: e.target.value})} /></label>
        <label>Level<input type="number" value={d.level || ''} onChange={e => u({level: +e.target.value})} /></label>
        <label className="ep">Epitaph<textarea value={d.epitaph} maxLength={90} rows={3} placeholder="Scribe a few last words" onChange={e => u({epitaph: e.target.value})} /></label>
        <div className="tbtns">
          <button onClick={() => u({epitaph: EPITAPHS[Math.floor(Math.random() * EPITAPHS.length)]})}>🎲 Suggest one</button>
          <button onClick={() => u({respects: (d.respects || 0) + 1})} title="Press F">F to pay respects{d.respects ? ` (${d.respects})` : ''}</button>
          <span className="spacer" />
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={() => onSave(d)}>Lay to rest</button>
        </div>
      </div>
      <datalist id="dl-nuz-trainers">{trainers.map(t => <option key={t} value={t} />)}</datalist>
      <datalist id="dl-nuz-moves">{MOVE_NAMES.map(m => <option key={m} value={m} />)}</datalist>
    </div>
  </div>;
}

// ---------- The page ----------
export function NuzlockePage({game, onLoadTrainer, current, onSwitchGame}: {game: string; onLoadTrainer: (i: number) => void; current?: number; onSwitchGame?: (id: string) => void}) {
  const [run, setRunState] = useState<Run>(() => loadRun(game));
  const setRun = (f: (r: Run) => Run) => setRunState(r => { const n = f(r); try { localStorage.setItem(runKey(game), JSON.stringify(n)); } catch { /* full */ } return n; });
  const [tomb, setTomb] = useState<Grave | null>(null);
  const [note, setNote] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const save = useMemo(loadSave, []);
  useEffect(() => { if (!confirmReset) return; const t = setTimeout(() => setConfirmReset(false), 4000); return () => clearTimeout(t); }, [confirmReset]);

  // Bosses, in the run's order (by default, by their strongest Pokémon's level).
  const trainers = PACK?.trainers || [];
  // A gym leader's rematch (Emerald's Roxanne2): the game's scripts place the first fight but not this one, so it's
  // listed with "All trainers" rather than in the boss order.
  const all = useMemo(() => {
    const placedBase = new Set(trainers.filter(t => t.ar).map(t => tid(trainerLabel(t).replace(/\d+$/, ''))));
    const rematch = (t: Trainer) => !t.ar && /\d$/.test(trainerLabel(t)) && placedBase.has(tid(trainerLabel(t).replace(/\d+$/, '')));
    return trainers.map((t, i) => ({t, i, key: tKey(t), ace: aceLevel(t), variant: variantOf(t.name), boss: isBoss(t) && !rematch(t)}));
  }, [trainers]);
  // Rival teams that depend on the player's starter: once it's picked, only the rival's matching teams are listed.
  const plan = useMemo(() => starterPlan(trainers), [trainers]);
  // The starter is the Pokémon logged in the list's "Starter" area (or picked in the top bar when the list has none).
  const starterMon = run.enc[STARTER_KEY]?.species;
  const pick = !plan ? -1 : starterMon ? plan.trio.map(familyOf).indexOf(familyOf(starterMon)) : run.starter ?? -1;
  const variants = useMemo(() => (plan ? [] : [...new Set(all.filter(b => b.boss && b.variant).map(b => b.variant))].sort()), [all, plan]);
  // Trainers the story never battles (marked from the game's own scripts, see scripts/import-pret-parties.mjs) stay off the page.
  const fits = (b: {t: Trainer; i: number; variant: string}) => !b.t.x && (plan ? fitsStarter(plan, b.i, pick) : !run.variant || !b.variant || b.variant === run.variant);
  const bosses = useMemo(() => {
    const pos = new Map(run.order.map((k, i) => [k, i]));
    return all.filter(b => (run.showAll || b.boss) && !run.hidden.includes(b.key) && fits(b))
      .sort((a, b) => (pos.get(a.key) ?? 1e9) - (pos.get(b.key) ?? 1e9) || a.ace - b.ace || a.i - b.i);
  }, [all, run.order, run.hidden, run.variant, run.showAll, plan, pick]);
  const [focus, setFocus] = useState('');
  const move = (k: number, by: number) => setRun(r => {
    const keys = ordered.map(b => b.key); const j = k + by;
    if (j < 0 || j >= keys.length) return r;
    [keys[k], keys[j]] = [keys[j], keys[k]];
    return {...r, order: keys};
  });
  const toggle = (list: 'beaten' | 'hidden', key: string) => setRun(r => ({...r, [list]: r[list].includes(key) ? r[list].filter(k => k !== key) : [...r[list], key]}));

  // Areas: the chosen list (with its boss battles), then any added by hand or by a save.
  const src = srcOf(run);
  const customSrc = run.src !== undefined && run.src !== defaultSrc();
  const [srcRows, setSrcRows] = useState<SrcRow[] | null>(null);
  useEffect(() => {
    let live = true;
    setSrcRows(null);
    if (src.startsWith('pa:')) setSrcRows((R.games[src.slice(3)] || []).map(([, name, lv, mons]) => ({a: name, m: mons.map(x => [x, lv] as [string, number])})));
    else if (srcLoaders[`./nuzroutes/${src}.json`]) srcLoaders[`./nuzroutes/${src}.json`]().then((m: any) => live && setSrcRows(m.default || m));
    else setSrcRows([]);
    return () => { live = false; };
  }, [src]);
  const byLevel = src.startsWith('pa:') || !SRC_INDEX[src]?.bosses;
  // How each Pokémon is found in the official game behind the list (PokeAPI, scripts/import-encounter-methods.mjs).
  const [methods, setMethods] = useState<Methods | null>(null);
  useEffect(() => {
    let live = true; setMethods(null);
    const vg = src.startsWith('pa:') ? src.slice(3) : METHOD_VG[src];
    if (vg && methodLoaders[`./nuzmethods/${vg}.json`]) methodLoaders[`./nuzmethods/${vg}.json`]().then((m: any) => live && setMethods(m.default || m));
    return () => { live = false; };
  }, [src]);
  type AreaT = {key: string; name: string; lv: number; mons: Mon[]; visit?: string; id?: string};
  type SrcBoss = {label: string; group: string; at: string};
  // Every trainer's area: Drayano's documents for the games that share his hacks' trainers, else the area in the trainer's name.
  const [doc, setDoc] = useState<[string, string[]][] | null>(null);
  useEffect(() => {
    let live = true; const d = PACK && TRAINER_DOC[PACK.id];
    setDoc(null);
    if (d) srcLoaders[`./nuzroutes/trainers-${d}.json`]?.().then((m: any) => live && setDoc(m.default || m));
    return () => { live = false; };
  }, []);
  const placed = useMemo(() => trainerAreas(trainers, doc).map(([a, list]) => [a, list.filter(i => !otherVersion(trainers[i], src))] as [string, number[]]), [trainers, doc, src]);
  const {areas, srcBosses, lateOf} = useMemo(() => {
    const out: (AreaT | SrcBoss)[] = []; const seen = new Set<string>();
    if (!(srcRows || []).some(r => 'a' in r && tid(r.a) === 'starter')) { out.push({key: areaKey('Starter'), name: 'Starter', lv: 0, mons: []}); seen.add(areaKey('Starter')); }
    for (const r of srcRows || []) {
      if ('b' in r) { out.push({label: r.b, group: r.g, at: r.at}); continue; }
      // A place the story comes back to: its later battles, with no encounter of its own.
      if (r.v) { const key = areaKey(r.id || `${r.a} · ${r.v}`); if (!seen.has(key)) { seen.add(key); out.push({key, name: r.a, lv: 0, mons: [], visit: r.v, id: r.id}); } continue; }
      let key = areaKey(r.a); for (let n = 2; seen.has(key); n++) key = areaKey(`${r.a} ${n}`);
      seen.add(key);
      // One card per species, with every way of finding it (a list can name a species once per way).
      const bySp = new Map<string, Mon>();
      for (const [x, lv, pct, how] of r.m) {
        const sp = calcName(x), l = src.startsWith('pa:') ? undefined : lv || undefined;
        const m = bySp.get(sp) || bySp.set(sp, {s: sp, ways: []}).get(sp)!;
        m.lv = m.lv && l ? Math.min(m.lv, l) : m.lv || l; m.pct = Math.max(m.pct || 0, pct || 0) || undefined;
        for (const h of (how || '').split(', ').filter(Boolean)) m.ways!.push({how: h, lv: l, pct});
        // Lists without ways of their own (Nuzlocke Redux's) get the official game's, from PokeAPI.
        if (!how && methods) { const w = methodsFor(methods, r.a, x); if (w) m.ways!.push(...w); }
      }
      const mons = [...bySp.values()].map(m => (m.ways!.length ? {...m, how: m.ways!.map(w => w.how).join(', ')} : {...m, ways: undefined}));
      out.push({key, name: r.a, lv: src.startsWith('pa:') ? r.m[0]?.[1] || 0 : Math.min(...r.m.map(x => x[1] || 999)) % 999, mons});
    }
    // Places with trainers but no wild Pokémon (Pewter City, Mauville City, Nimbasa City...) aren't in encounter lists:
    // each gets a "battles only" row, before the first area with stronger trainers.
    const lateOf = new Map<number, string>();
    if (srcRows?.length) {
      const byId = new Map<string, string>();
      for (const x of out) if ('key' in x) { const id = areaId(x.id || x.name); if (!byId.has(id)) byId.set(id, x.key); }
      const areaAce = new Map<string, number>(), here = new Map<string, number[]>();
      // Trainers met on a later visit to an early place (Black's Route 1 Rangers, Storm Silver's Route 30 rematch-level trainers):
      // walking the list in order, a place's regular trainers far stronger than the game so far get a "later visit" row of
      // their own, where the game's progress reaches them. Bosses keep their own cards, in the boss order.
      for (const [area, list] of placed) { const key = findArea(byId, area); if (key) for (const i of list) if (!trainers[i].x && !isBoss(trainers[i])) (here.get(key) || here.set(key, []).get(key)!).push(i); }
      const all = [...here.values()].flat().map(i => aceLevel(trainers[i])).sort((a, b) => a - b);
      const floor = all[Math.floor(all.length / 10)] || 0;
      const late = new Map<string, number[]>(), topAfter: [number, number][] = [];
      let top = 0;
      out.forEach((x, k) => {
        if (!('key' in x) || x.visit) return;
        const ts = here.get(x.key) || [], p = Math.max(top, x.lv || 0, floor), cut = p + Math.max(10, Math.round(p * 0.35));
        const early = ts.filter(i => aceLevel(trainers[i]) <= cut), later = ts.filter(i => aceLevel(trainers[i]) > cut);
        if (later.length) late.set(x.key, later);
        // A listed place's level: the middle of its first visit's trainers.
        if (early.length) { const e = early.map(i => aceLevel(trainers[i])).sort((a, b) => a - b), mid = e[e.length >> 1]; areaAce.set(x.key, mid); top = Math.max(top, mid); }
        else if (x.lv) top = Math.max(top, x.lv);
        topAfter.push([k, top]);
      });
      for (const [key, list] of late) {
        const a = out.find(x => 'key' in x && x.key === key) as AreaT, lk = areaKey(`${a.id || a.name} · later`);
        if (seen.has(lk)) continue; seen.add(lk);
        const lo = Math.min(...list.map(i => aceLevel(trainers[i])));
        // Only where the game reaches them later in the list (post-game routes listed after the league stay where they are).
        const from = out.findIndex(x => 'key' in x && x.key === key);
        const after = topAfter.find(([k, t]) => k > from && t > lo);
        if (!after) continue;
        // Right before the list's later battle there (Giovanni @ Viridian Gym), when one is close to where the level says.
        const row = out[after[0]], byLv = out.indexOf(row), id = areaId(a.name), first = words(a.name)[0];
        const boss = out.findIndex((x, k) => k > from && k >= byLv - 12 && k < byLv + 8 && 'at' in x && !!x.at && (within(areaId(x.at), id) || (first !== 'route' && first.length >= 4 && words(x.at)[0] === first)));
        const at = boss >= 0 ? boss : byLv;
        out.splice(at, 0, {key: lk, name: a.name, lv: 0, mons: [], visit: 'later'});
        for (const i of list) lateOf.set(i, lk);
      }
      const extraTs = new Map<string, number[]>();
      for (const [area, list] of placed) {
        const live = list.filter(i => !trainers[i].x && !isBoss(trainers[i]));
        // Bosses have their own cards: a place gets a row for its other trainers.
        if (!live.length || findArea(byId, area)) continue;
        const name = area.replace(/ ~ .*$/, '').replace(/^(.*(?:\d|City|Town)) \d+$/, '$1');
        if (findArea(byId, name) || /^Pok[eé]mon Center$/i.test(name)) continue;
        extraTs.set(name, [...(extraTs.get(name) || []), ...live]);
      }
      const byLevel = (ace: number) => { let top = 0; return out.findIndex(x => 'key' in x && !x.visit && (top = Math.max(top, areaAce.get(x.key) ?? x.lv)) > ace); };
      for (const [name, list] of [...extraTs].map(([n, l]) => [n, l, Math.min(...l.map(i => aceLevel(trainers[i])))] as const).sort((x, y) => x[2] - y[2]).map(([n, l]) => [n, l] as const)) {
        const key = areaKey(`${name} · trainers`); if (seen.has(key)) continue; seen.add(key);
        // Its first visit's trainers; ones far stronger (Nimbasa's post-game Big Stadium) get a later-visit row of their own.
        const lo = Math.min(...list.map(i => aceLevel(trainers[i]))), cut = lo + Math.max(10, Math.round(lo * 0.35));
        const later = list.filter(i => aceLevel(trainers[i]) > cut), ace = lo;
        // Before the list's first battle there ("Elesa @ Nimbasa Gym"), else before the first area where the game so far
        // (its trainers', or wild Pokémon's, levels) is past this place's.
        const id = areaId(name), first = words(name)[0];
        const here = out.findIndex(x => 'at' in x && !!x.at && (within(areaId(x.at), id) || (first !== 'route' && first.length >= 4 && words(x.at)[0] === first)));
        // The list's battle there, unless the game is far past these trainers by then.
        const topHere = here >= 0 ? out.slice(0, here).reduce((m, x) => ('key' in x && !x.visit ? Math.max(m, areaAce.get(x.key) ?? x.lv) : m), 0) : 0;
        const at = here >= 0 && ace - topHere <= Math.max(12, topHere * 0.35) ? here : byLevel(ace);
        out.splice(at < 0 ? out.length : at, 0, {key, name, lv: 0, mons: [], visit: 'trainers'});
        if (later.length) {
          const lk = areaKey(`${name} · later`); if (seen.has(lk)) continue; seen.add(lk);
          const at2 = byLevel(Math.min(...later.map(i => aceLevel(trainers[i]))));
          out.splice(at2 < 0 ? out.length : at2, 0, {key: lk, name, lv: 0, mons: [], visit: 'later'});
          for (const i of later) lateOf.set(i, lk);
        }
      }
    }
    for (const x of run.extra) if (!seen.has(x.key)) out.push({...x, lv: 0, mons: []});
    return {areas: out.filter((x): x is AreaT => 'key' in x), srcBosses: out, lateOf};
  }, [srcRows, run.extra, src, methods, placed, trainers]);
  const [newArea, setNewArea] = useState('');
  const [peek, setPeek] = useState<string[]>([]);
  // A blind run keeps every team out of sight until it's beaten or peeked at.
  const hideTeam = (b: {key: string}) => !!run.blind && !run.beaten.includes(b.key) && !peek.includes(b.key);
  const peekBtn = (key: string) => <button className="bpeek" title="Blind run: show this team" onClick={() => setPeek(p => [...p, key])}>Peek</button>;
  const [openAreas, setOpenAreas] = useState<string[]>([]);
  // The boss order can fold away to a thin strip, for more room on smaller screens (kept between visits).
  const [bossFold, setBossFoldState] = useState(() => localStorage.getItem('kurt-nuz-bossfold') === '1');
  const setBossFold = (v: boolean) => { setBossFoldState(v); try { localStorage.setItem('kurt-nuz-bossfold', v ? '1' : '0'); } catch { /* ignore */ } };
  // Bosses sit in the area list after the areas whose wild Pokémon are weaker than their ace (when levels say anything).
  // Each placed trainer's area in the list, by trainer index.
  const areaOf = useMemo(() => {
    const byId = new Map<string, string>();
    for (const a of areas) { const id = areaId(a.id || a.name); if (!byId.has(id)) byId.set(id, a.key); }
    const m = new Map<number, string>();
    for (const [area, list] of placed) { const key = findArea(byId, area); if (key) for (const i of list) m.set(i, key); }
    for (const [i, key] of lateOf) m.set(i, key);
    return m;
  }, [placed, areas, lateOf]);
  // When the list places its boss battles, each is matched to this game's trainer of that name; the game's other bosses
  // slot in by level. Lists without bosses get them after the areas whose wild Pokémon are weaker than their ace.
  type BossT = (typeof bosses)[number];
  type Row = AreaT | {boss: BossT} | {label: string; group: string};
  const rows = useMemo(() => {
    const inline = bosses.filter(b => b.boss || !byLevel);
    if (byLevel) {
      // Bosses whose area is known go right after it; the rest by level.
      const known = inline.filter(b => areaOf.has(b.i)), rest = inline.filter(b => !areaOf.has(b.i));
      const levels = new Set(rest.map(b => b.ace)).size > 1;
      const out: Row[] = []; let k = 0;
      for (const a of areas) {
        while (levels && k < rest.length && a.lv && a.lv > rest[k].ace) out.push({boss: rest[k++]});
        out.push(a);
        for (const b of known) if (areaOf.get(b.i) === a.key) out.push({boss: b});
      }
      if (levels) while (k < rest.length) out.push({boss: rest[k++]});
      return out;
    }
    const left = [...inline];
    const used = new Set(inline.map(b => b.key));
    const sibs = new Map<string, BossT[]>();
    const amped = new Set<string>(); // bosses the list names as a pair or tag battle ("Executive Ariana & Grunt")
    const nameWords = (b: BossT) => words(trainerLabel(b.t).split(' · ')[0]);
    let prev = 0; // bosses get stronger through the game: a match can't be much weaker than the boss before it (8 levels of slack: Mauville Wally after a Lv 20 rival)
    // Same person, spelled differently by the list and the game data (or a calc pack that names the role, not the person).
    const ALIAS: Record<string, string[]> = {erica: ['erika'], valeria: ['valerie'], girls: ['girl'], executives: ['executive'], barry: ['cedric'], hugh: ['rival']};
    const TITLE = ['leader', 'gym', 'elite', 'four', 'champion', 'rival', 'boss', 'executive', 'executives', 'admin', 'rocket', 'team', 'pkmn', 'trainer', 'captain', 's', 'trial'];
    const take = (label: string, area?: string, ctx = '', laterSame = false) => {
      const all0 = words(label.replace(/\([^)]*\)/g, ' '));
      const w = all0.filter(x => !TITLE.includes(x));
      // No name left ("Rival", "Executives"): the title is what the game data calls them.
      const name = w[w.length - 1] || all0.filter(x => ['rival', 'executive', 'executives', 'admin', 'boss', 'captain'].includes(x)).pop();
      if (!name) return null;
      const title = all0.find(x => ['rival', 'executive', 'executives', 'admin'].includes(x));
      const amp = label.includes('&');
      // The trainer's own name, not where they're fought ("Aliana · Lysandre Labs" is no Lysandre).
      const fitter = (need: string[], strict: boolean, sameAmp: boolean) => (b: BossT) => {
        const tw = nameWords(b);
        // Strict: about as strong as the bosses so far (a rematch far stronger isn't the first fight).
        // Never a placeholder team far below the run so far (Lv 1 Colress, Lv 5 Maxie in some hacks).
        return need.every(n => [n, ...(ALIAS[n] || [])].some(x => tw.includes(x))) && b.ace >= prev * 0.4 && (!strict || (b.ace >= prev - 8 && (!prev || b.ace <= prev + Math.max(15, prev * 0.6))))
          && (!sameAmp || trainerLabel(b.t).split(' · ')[0].includes('&') === amp);
      };
      const need = w.length ? w : [name];
      // Most to least exact: a pair ("Faba & Employee") is a different fight from the person alone; levels tell rematches apart;
      // then the name alone (a boss far stronger or weaker than the one before); then the title (GSC executives have no names in the game).
      const passes = [fitter(need, true, true), fitter(need, false, true), fitter(need, true, false), fitter(need, false, false),
        // A pair or a choice ("Mars & Jupiter", "Chili, Cress or Cilan"): any one of the named people, not the grunt beside them.
        ...[true, false].flatMap(strict => need.filter(x => !['grunt', 'employee', 'or', 'and', 'crasher'].includes(x)).map(x => fitter([x], strict, false))),
        ...(title && title !== name ? [fitter([title], true, false), fitter([title], false, false)] : [])];
      // A title the list gives the battle ("elite-four" at "Champion Fight") picks the trainer with that title first:
      // HeartGold's Champion Lance, not the Lv 40 Lance who helps at the Rocket Hideout.
      const ROLE = ['champion', 'leader', 'elite', 'four', 'admin', 'executive', 'boss'];
      const roles = words(`${label} ${ctx.replace(/-/g, ' ')}`).filter(x => ROLE.includes(x));
      const titled = (b: BossT) => nameWords(b).some(x => roles.includes(x));
      if (roles.length) passes.unshift(...passes.slice(0, 4).map(f => (b: BossT) => f(b) && titled(b)));
      const weakest = (f: (b: BossT) => boolean) => left.reduce((k, b, i) => (f(b) && (k < 0 || b.ace < left[k].ace) ? i : k), -1);
      // The one fought in this area (when the game's trainer locations say), unless it's far stronger than another that
      // fits (Platinum's Lv 69 rematch Aaron at the League vs the Lv 53 first battle); else the weakest detected boss that fits...
      const inArea = (f: (b: BossT) => boolean) => {
        const k = area ? weakest(b => f(b) && areaOf.get(b.i) === area) : -1, w = weakest(f);
        return k >= 0 && w >= 0 && left[k].ace > left[w].ace + Math.max(8, left[w].ace * 0.15) ? -1 : k;
      };
      const j = passes.flatMap(f => [inArea(f), weakest(f)]).find(k => k >= 0) ?? -1;
      // Far stronger than the run so far while the list names this person again later: the game data lacks this fight
      // (BW2's tournament Colress), so the stronger team is left for the later label.
      const found = j >= 0 ? left.splice(j, 1)[0]
        // ...else any trainer of that name, for one not detected as a boss (Sage Li, ...).
        : passes.map(f => all.filter(b => !used.has(b.key) && !run.hidden.includes(b.key) && fits(b) && f(b)).sort((x, y) => x.ace - y.ace)[0]).find(Boolean);
      if (found && laterSame && prev && found.ace > prev + Math.max(12, prev * 0.35)) { if (j >= 0) left.splice(j, 0, found); return null; }
      if (found) { used.add(found.key); prev = Math.max(prev, found.ace); }
      if (found && amp) amped.add(found.key);
      // The same fight's other versions come along (not left for a later label to take): its starter variants when no
      // starter is logged, and teams under the very same name (Yellow's rival, whose Eevee evolves by how early fights went).
      if (found) {
        const bn = baseName(found.t), nm = trainerLabel(found.t), starterless = pick < 0 && !!plan?.rival.has(found.i);
        const sb = left.filter(b => Math.abs(b.ace - found.ace) <= 1 && (trainerLabel(b.t) === nm || (starterless && plan!.rival.has(b.i) && baseName(b.t) === bn)));
        for (const b of sb) { left.splice(left.indexOf(b), 1); used.add(b.key); }
        if (sb.length) sibs.set(found.key, sb);
      }
      return found || null;
    };
    let lastArea: string | undefined;
    const byId = new Map<string, string>();
    for (const a of areas) { const id = areaId(a.id || a.name); if (!byId.has(id)) byId.set(id, a.key); }
    // Where the list says the battle is ("Rocket Hideout"), else the area it comes after.
    const out: Row[] = srcBosses.map((r, ri) => ('key' in r ? (lastArea = r.key, r) : (b => (b ? {boss: b} : {label: r.label, group: r.group}))(take(r.label, (r.at && findArea(byId, r.at)) || lastArea, `${r.group} ${r.at || ''}`,
      srcBosses.slice(ri + 1).some(x => 'label' in x && x.label === r.label)))));
    // The game's remaining bosses (rematches, extra rival fights): after their area when it's known, else before the
    // first placed boss with a stronger ace.
    // A boss far stronger than the bosses up to its area is a later visit there (a rematch, the final Route 22 rival): by level.
    // No starter logged yet: a rival fight's other starter variants sit right beside the one the list matched.
    for (let r = out.length - 1; r >= 0; r--) { const x = out[r], sb = 'boss' in x && sibs.get(x.boss.key); if (sb) out.splice(r + 1, 0, ...sb.map(b => ({boss: b}))); }
    // The run's level at a place: the list's own bosses up to there (not leftovers already slotted in by level).
    const listed = new Set(out.flatMap(r => ('boss' in r ? [r.boss.key] : [])));
    const levelAt = (i: number) => out.slice(0, i + 1).reduce((m, r) => ('boss' in r && listed.has(r.boss.key) ? Math.max(m, r.boss.ace) : m), 0);
    for (const b of left) {
      const ak = areaOf.get(b.i), a0 = ak ? out.findIndex(r => 'key' in r && r.key === ak) : -1;
      const l0 = a0 >= 0 ? levelAt(a0) : 0, ai = a0 >= 0 && (!l0 || (b.ace <= l0 + Math.max(12, l0 * 0.35) && b.ace >= l0 * 0.4)) ? a0 : -1;
      // After the place's battles, but before a far stronger one there (rematches before Red on Mt. Silver).
      if (ai >= 0) { let j = ai + 1; while (j < out.length && (r => 'boss' in r && r.boss.ace <= b.ace + Math.max(12, b.ace * 0.35))(out[j])) j++; out.splice(j, 0, {boss: b}); continue; }
      // A champion's one-Pokémon team is them fighting beside you (HeartGold's Lance at the Rocket Hideout): at the list's
      // tag battle ("Executive Ariana & Grunt") near its level.
      const nw = nameWords(b);
      if (b.t.mons.length === 1 && out.some(r => 'boss' in r && r.boss !== b && nameWords(r.boss).includes('champion') && nameWords(r.boss).includes(nw[nw.length - 1]))) {
        const tag = out.findIndex(r => 'boss' in r && amped.has(r.boss.key) && r.boss.ace <= b.ace + 2 && r.boss.ace >= b.ace - 15);
        if (tag >= 0) { out.splice(tag + 1, 0, {boss: b}); continue; }
      }
      let at = out.findIndex(r => 'boss' in r && r.boss.ace > b.ace);
      // Never inside a league's run of battles (Elite Four, Champion): after it.
      if (at > 0 && 'boss' in out[at - 1]) {
        let s0 = at - 1, e = at; while (s0 > 0 && 'boss' in out[s0 - 1]) s0--; while (e < out.length && 'boss' in out[e]) e++;
        if (e - s0 >= 4 && out.slice(s0, e).some(r => 'boss' in r && listed.has(r.boss.key) && nameWords(r.boss).includes('elite'))) {
          at = e; const c = out.slice(e, e + 4).findIndex(r => 'boss' in r && nameWords(r.boss).includes('champion'));
          if (c >= 0) at = e + c + 1; // and the Champion right after it
        }
      }
      out.splice(at < 0 ? out.length : at, 0, {boss: b});
    }
    return out;
  }, [areas, srcBosses, bosses, byLevel, all, run.hidden, areaOf, plan, pick]);
  // Regular trainers per area (bosses already have their own cards in the list).
  const {areaTrainers, otherTrainers} = useMemo(() => {
    const inRows = new Set(rows.flatMap(r => ('boss' in r ? [r.boss.key] : [])));
    const m = new Map<string, BossT[]>(); const other: [string, BossT[]][] = [];
    for (const [area, list] of placed) {
      const ts = list.map(i => all[i]).filter(b => b && !inRows.has(b.key) && !run.hidden.includes(b.key) && fits(b));
      if (!ts.length) continue;
      // Each trainer's own area: a place's later-visit trainers have a row of their own.
      const rest: BossT[] = [];
      for (const b of ts) { const key = areaOf.get(b.i); if (key) m.set(key, [...(m.get(key) || []), b]); else rest.push(b); }
      if (rest.length) other.push([area, rest]);
    }
    return {areaTrainers: m, otherTrainers: other};
  }, [placed, areaOf, rows, all, run.hidden, run.variant, plan, pick]);
  const toggleArea = (k: string) => setOpenAreas(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k]));
  const trainerList = (ts: BossT[]) => <div className="etrainers">{ts.map(b => {
    const beaten = run.beaten.includes(b.key), open = peek.includes(b.key);
    return <div key={b.key} className={'etr' + (beaten ? ' beaten' : '')}>
      <div className="etrhead">
        <input type="checkbox" checked={beaten} title="Beaten" onChange={() => toggle('beaten', b.key)} />
        <span className="etrname" title={b.t.name}>{trainerLabel(b.t).replace(/\s(?:·|-|@)\s+[A-Z].*$/, '')}</span>
        {b.t.battle === 'Doubles' && <span className="muted small">Doubles</span>}
        {hideTeam(b) ? <span className="etrmons muted small">{b.t.mons.length} Pokémon</span> : <span className="etrmons">{b.t.mons.map((m, j) => <span key={j} className="etrmon" title={`${m.s} Lv ${m.l}`}><BoxSprite species={m.s} /><i>{m.l}</i></span>)}</span>}
        <span className="spacer" />
        <button onClick={() => setPeek(p => (open ? p.filter(k => k !== b.key) : [...p, b.key]))}>{open ? 'Hide team' : 'Team'}</button>
        <button className="bload" onClick={() => onLoadTrainer(b.i)}>Fight in calc</button>
      </div>
      {open && <BossTeam t={b.t} />}
    </div>;
  })}</div>;

  // The boss order follows the area list, unless it was rearranged by hand.
  const ordered = useMemo(() => {
    if (run.order.length) return bosses;
    const seq = rows.flatMap(r => ('boss' in r ? [r.boss] : []));
    const inSeq = new Set(seq);
    return [...seq, ...bosses.filter(b => !inSeq.has(b))];
  }, [rows, bosses, run.order]);
  const next = ordered.find(b => !run.beaten.includes(b.key));
  const cap = next?.ace || 0;
  const shown = ordered.find(b => b.key === focus) || next;
  const setEnc = (key: string, p: Partial<Enc>) => setRun(r => ({...r, enc: {...r.enc, [key]: {...{species: '', nick: '', status: '' as Status}, ...r.enc[key], ...p}}}));

  // The save's Pokémon, by personality value: current level and whether they're in the party.
  const live = useMemo(() => {
    const m = new Map<number, {mon: SaveMon; party: boolean}>();
    if (save) { save.party.forEach(x => m.set(x.pid, {mon: x, party: true})); save.boxes.forEach(b => b.mons.forEach(x => x && !m.has(x.pid) && m.set(x.pid, {mon: x, party: false}))); }
    return m;
  }, [save]);
  const levelOf = (e: Enc) => (e.pid != null && live.get(e.pid)?.mon.level) || e.level || 0;

  // Dupes clause: families already caught (or lost) in another area.
  const famArea = useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, e] of Object.entries(run.enc)) if (e.species && (e.status === 'caught' || e.status === 'dead')) m.set(familyOf(e.species), k);
    return m;
  }, [run.enc]);
  const isDupe = (key: string, species: string) => { const a = species && famArea.get(familyOf(species)); return !!a && a !== key; };

  const fillFromSave = () => {
    if (!save) { setNote('Load a save on the Pokémon Box page first.'); return; }
    const met = R.met[String(save.gen)];
    const mons = [...save.party, ...save.boxes.flatMap(b => b.mons.filter((x): x is SaveMon => !!x))];
    const withMet = mons.filter(m => m.met);
    if (!met || !withMet.length) { setNote(`${save.game} saves don't record where Pokémon were caught, so fill the log in by hand.`); return; }
    let added = 0, updated = 0;
    setRun(r => {
      const enc = {...r.enc}, extra = [...r.extra];
      const known = new Set([...areas.map(a => a.key), ...extra.map(x => x.key)]);
      const encAreas = areas.filter(a => !a.visit);
      const byPid = new Map(Object.entries(enc).filter(([, e]) => e.pid != null).map(([k, e]) => [e.pid!, k]));
      for (const m of withMet) {
        const set: MonSet = saveMonToSet(m);
        const species = set.species || calcName(m.species);
        const had = byPid.get(m.pid);
        if (had) { enc[had] = {...enc[had], species, level: m.level}; updated++; continue; }
        if (!m.metLevel) continue; // hatched from an egg: not an area's encounter
        const loc = met[String(m.met)];
        const name = loc ? loc[1] : `Location #${m.met}`;
        // Match the list's area by name ("Union Cave" also matches "Union Cave 1F").
        const t = tid(name);
        const key = encAreas.find(a => tid(a.name) === t)?.key || encAreas.find(a => within(tid(a.name), t))?.key || areaKey(name);
        if (!known.has(key)) { extra.push({key, name}); known.add(key); }
        if (enc[key]?.species) continue; // first encounter there is already logged
        enc[key] = {species, nick: m.nickname && tid(m.nickname) !== tid(species) ? m.nickname : '', status: 'caught', pid: m.pid, level: m.level};
        byPid.set(m.pid, key); added++;
      }
      return {...r, enc, extra};
    });
    setTimeout(() => setNote(`Filled ${added} new encounter${added === 1 ? '' : 's'} and updated ${updated} from ${save.game}.`));
  };

  const killed = (key: string, e: Enc, areaName: string) => {
    const g: Grave = {key, area: areaName, species: e.species, nick: e.nick, level: levelOf(e), killer: next ? trainerLabel(next.t) : '', move: '', epitaph: '',
      date: new Date().toLocaleDateString(), respects: 0};
    setEnc(key, {status: 'dead'});
    setTomb(run.graves.find(x => x.key === key) || g);
  };
  const setStatus = (key: string, e: Enc, s: Status, areaName: string) => {
    if (s === 'dead') return killed(key, e, areaName);
    setRun(r => ({...r, enc: {...r.enc, [key]: {...e, status: s}}, graves: r.graves.filter(g => g.key !== key)}));
  };
  const lay = (g: Grave) => { setRun(r => ({...r, graves: [...r.graves.filter(x => x.key !== g.key), g]})); setTomb(null); };

  const encs = Object.values(run.enc);
  const alive = encs.filter(e => e.status === 'caught').length, dead = encs.filter(e => e.status === 'dead').length;
  const hasStarterArea = areas.some(a => a.key === STARTER_KEY);
  const encCount = areas.filter(a => !a.visit).length;
  const done = areas.filter(a => !a.visit && run.enc[a.key]?.status).length;
  const trainerNames = useMemo(() => [...new Set(trainers.map(trainerLabel))], [trainers]);

  // The area list is a main-series game whose trainers are in that game's own entry (picked "Gen 4", or Platinum with
  // HeartGold's list): offer to switch, carrying this run over when that game has none yet.
  const listGame = gameForList(src);
  const otherGame = listGame && listGame !== PACK?.id && (!PACK || MAINLINE.includes(PACK.id)) ? PACKS.find(p => p.id === listGame) : undefined;
  const switchTo = (id: string) => {
    try { if (!localStorage.getItem(runKey(id))) localStorage.setItem(runKey(id), JSON.stringify({...run, src: undefined})); } catch { /* full */ }
    onSwitchGame?.(id);
  };

  return <div className={'nuzpage' + (bossFold ? ' bossfold' : '')}>
    {otherGame && onSwitchGame && <div className="panel nswitch">
      <span>{PACK ? `These areas are ${otherGame.title}'s, but the trainers and bosses shown are ${PACK.title}'s.` : `No trainers or bosses here: "${game.replace(/^gen/, 'Gen ')}" has every Pokémon and move but no game's trainers.`}</span>
      <button className="boxbtn on" onClick={() => switchTo(otherGame.id)}>Switch to {otherGame.title} ({otherGame.trainers} trainers)</button>
    </div>}
    <section className="panel nbar">
      <h2>Nuzlocke run</h2>
      <input className="nname" value={run.name} placeholder="Name this run" onChange={e => setRun(r => ({...r, name: e.target.value}))} />
      {/* The top Game menu picks the game, and with it the area list. The list picker is only for a generation with no
          game's data ("Gen 4"), a hack with no list, or a run saved with another game's list. */}
      {PACK && !customSrc && defaultSrc() ? null : <label className="small">Areas from<select className="nsrc" value={src} onChange={e => setRun(r => ({...r, src: e.target.value}))}>
        <option value="">None (add areas by hand)</option>
        {['Nuzlocke Redux', "Emi's Calc", 'EK Mastersheet'].map(from => <optgroup key={from} label={`${from} (play order)`}>
          {Object.entries(SRC_INDEX).filter(([, v]) => v.from === from).sort((x, y) => x[1].title.localeCompare(y[1].title))
            .map(([k, v]) => <option key={k} value={k}>{v.title}</option>)}</optgroup>)}
        <optgroup label="PokeAPI (base games, by level)">
          {Object.keys(VG_LABEL).filter(v => R.games[v]).map(v => <option key={v} value={`pa:${v}`}>{VG_LABEL[v]}</option>)}</optgroup></select></label>}
      {PACK && customSrc && <button className="boxbtn" onClick={() => setRun(r => ({...r, src: defaultSrc()}))}>Use {PACK.title}'s areas</button>}
      {plan && !hasStarterArea && <label className="small nstarter" title="Your starter decides which of the rival's teams you'll face: only those are listed">Starter
        {plan.trio.map((m, k) => <button key={m} className={pick === k ? 'on' : ''} title={pick === k ? 'Show every rival team again' : `I picked ${m}`}
          onClick={() => setRun(r => ({...r, starter: pick === k ? -1 : k}))}><BoxSprite species={m} /></button>)}</label>}
      {trainers.length > 0 && <label className="small nchk" title="Hide every trainer's team until you beat them (each has a Peek button). Level caps still show."><input type="checkbox" checked={!!run.blind} onChange={e => setRun(r => ({...r, blind: e.target.checked}))} />Blind run</label>}
      <label className="small nchk"><input type="checkbox" checked={run.dupes} onChange={e => setRun(r => ({...r, dupes: e.target.checked}))} />Dupes clause</label>
      <div className="nstats">
        <span className="alive">{alive} alive</span><span className="dead">{dead} dead</span><span>{done}/{encCount} areas</span>
        {next ? <span className="cap" title={`Next: ${trainerLabel(next.t)}`}>Level cap {cap} · {trainerLabel(next.t)}</span> : trainers.length ? <span className="cap">All bosses beaten</span> : null}
      </div>
      <span className="spacer" />
      {note && <span className="small nnote">{note}</span>}
      <details className="nsources"><summary>Sources</summary><div className="nsrcpop">
        <p className="small muted">Where this page's data comes from. Check the documentation when something looks off, and report it.</p>
        {sourcesFor(PACK, src.startsWith('pa:') ? 'PokeAPI' : SRC_INDEX[src]?.from, PACK?.title || VG_LABEL[run.vg] || '').map(x =>
          <div key={x.url} className="nsrc1"><b>{x.what}</b><a href={x.url} target="_blank" rel="noreferrer">{x.label}</a>{x.note && <span className="muted small">{x.note}</span>}</div>)}
      </div></details>
      <button onClick={fillFromSave} title={save ? `Use ${save.game} (${save.trainer}) from the Pokémon Box page` : 'Load a save on the Pokémon Box page first'}>Fill from save</button>
      <button className={confirmReset ? 'primary' : ''} onClick={() => { if (!confirmReset) { setConfirmReset(true); return; } setConfirmReset(false); setRunState(newRun()); localStorage.removeItem(runKey(game)); setNote('Started a new run.'); }}>
        {confirmReset ? 'Click again to wipe this run' : 'New run'}</button>
    </section>

    {bossFold ? <section className="panel nboss folded">
      <button className="nfold" title="Show the boss order" onClick={() => setBossFold(false)}>▸</button>
      <span className="nfoldlabel">Boss order · {ordered.length}</span>
    </section> :
    <section className="panel nboss">
      <h2><button className="nfold" title="Hide the boss order to give the encounters and next battle more room" onClick={() => setBossFold(true)}>◂</button>
        Boss order <span className="muted small">{ordered.length}</span>
        {variants.length > 0 && <select value={run.variant} onChange={e => setRun(r => ({...r, variant: e.target.value}))} title="Rival and boss teams that depend on a starter">
          <option value="">All variants</option>{variants.map(v => <option key={v} value={v}>{v}</option>)}</select>}
        {trainers.length > 0 && <label className="small nchk"><input type="checkbox" checked={run.showAll} onChange={e => setRun(r => ({...r, showAll: e.target.checked}))} />All trainers</label>}
      </h2>
      {!trainers.length && <div className="bempty">This game has no trainer data. Pick a ROM hack or remake with trainers (Renegade Platinum, Storm Silver, Emerald, Black 2 and more) to get its boss order and level caps.</div>}
      <div className="blist">{ordered.map((b, k) => {
        const beaten = run.beaten.includes(b.key);
        return <div key={b.key} className={'brow' + (beaten ? ' beaten' : '') + (b === next ? ' next' : '') + (current === b.i ? ' loaded' : '') + (shown === b ? ' shown' : '')}>
          <input type="checkbox" checked={beaten} title="Beaten" onChange={() => toggle('beaten', b.key)} />
          <span className="bcap" title="Their strongest Pokémon's level">{b.ace}</span>
          <span className="btn-name" title={`${b.t.name}: click to preview the team`} onClick={() => setFocus(b.key)}>{trainerLabel(b.t)}{b.t.battle === 'Doubles' ? <span className="muted"> · Doubles</span> : null}</span>
          <span className="bmons">{hideTeam(b) ? null : b.t.mons.slice(0, 6).map((m, j) => <BoxSprite key={j} species={m.s} />)}</span>
          <span className="barrows"><button onClick={() => move(k, -1)} title="Move up">▲</button><button onClick={() => move(k, 1)} title="Move down">▼</button></span>
          <button className="bload" onClick={() => onLoadTrainer(b.i)} title="Load as Team B">Fight</button>
          <button className="bhide" onClick={() => toggle('hidden', b.key)} title="Hide from this run">✕</button>
        </div>;
      })}</div>
      {run.hidden.length > 0 && <button className="small nunhide" onClick={() => setRun(r => ({...r, hidden: []}))}>Show {run.hidden.length} hidden</button>}
    </section>}

    <section className="panel nenc">
      <h2>Encounters <span className="muted small">First Pokémon in each area. {!src ? '' : byLevel && src.startsWith('pa:') ? 'Areas are in rough game order, by their wild Pokémon\'s levels.' : `Areas in play order from ${SRC_INDEX[src]?.from}.`}</span>
        <span className="spacer" />
        <input value={newArea} placeholder="Add an area (gift, static, …)" onChange={e => setNewArea(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && newArea.trim()) { const name = newArea.trim(); setRun(r => ({...r, extra: [...r.extra, {key: `x:${name}:${Date.now()}`, name}]})); setNewArea(''); } }} />
      </h2>
      <div className="elist">
        <div className="erow ehead"><span>Area</span><span>Pokémon</span><span>Nickname</span><span>Lv</span><span>Trainers</span><span>Status</span></div>
        {rows.map((row, ri) => {
          if ('boss' in row) { const b = row.boss, beaten = run.beaten.includes(b.key);
            const showTeam = beaten ? peek.includes(b.key) : !hideTeam(b);
            return <div key={'b' + b.key} data-ace={b.ace} className={'eboss' + (beaten ? ' beaten' : '') + (b === next ? ' next' : '')}>
              <div className="ebhead">
                <label className="nchk"><input type="checkbox" checked={beaten} onChange={() => toggle('beaten', b.key)} />Beaten</label>
                <span className="ebname">{trainerLabel(b.t)}</span>
                {b === next && <span className="ebnext">Next battle</span>}
                {b.t.battle === 'Doubles' && <span className="muted">Doubles</span>}
                <span className="spacer" />
                {beaten ? <span className="ebmons">{b.t.mons.slice(0, 6).map((m, j) => <BoxSprite key={j} species={m.s} />)}</span> : null}
                <span className="bcap" title="Level cap: their strongest Pokémon's level">{b.ace}</span>
                {beaten && <button onClick={() => setPeek(p => (p.includes(b.key) ? p.filter(k => k !== b.key) : [...p, b.key]))}>{showTeam ? 'Hide team' : 'Show team'}</button>}
                {!showTeam && !beaten && peekBtn(b.key)}
                <button className="bload primary" onClick={() => onLoadTrainer(b.i)}>Fight in calc</button>
              </div>
              {showTeam && <BossTeam t={b.t} />}
            </div>; }
          if ('label' in row) return <div key={'l' + ri} className="eboss elabel">
            <div className="ebhead"><span className="ebname">{row.label}</span><span className="muted small">{row.group.replace(/-/g, ' ')} · not in this game's trainer data</span></div></div>;
          const a = row;
          if (a.visit === 'later' && !areaTrainers.get(a.key)?.length) return null;
          if (a.visit) { const ts = areaTrainers.get(a.key) || [], tOpen = openAreas.includes(a.key), left = ts.filter(b => !run.beaten.includes(b.key));
            return <React.Fragment key={a.key}><div className="erow evisit" data-visit={a.visit} data-ace={ts.length ? Math.min(...ts.map(b => b.ace)) : undefined}>
              <span className="ename" title={a.visit === 'trainers' ? `No wild Pokémon at ${a.name}: its trainers, placed by their levels.`
                : a.visit === 'later' ? `Back to ${a.name} later in the game: trainers there you can only beat (or only reach) by now. Your encounter stays with the first visit.`
                : `Back to ${a.name} later in the game (${a.visit}): its battles from then. No new encounter here.`}>{a.name} {a.visit !== 'trainers' && <small className="muted">{a.visit === 'later' ? 'later visit' : a.visit}</small>}</span>
              <span className="muted small">battles only</span><span /><span />
              <span>{ts.length > 0 && <button className={'etbtn' + (tOpen ? ' on' : '') + (left.length ? '' : ' done')} onClick={() => toggleArea(a.key)}
                title={`${ts.length} trainer${ts.length === 1 ? '' : 's'} here, ${left.length} not beaten. Strongest: Lv ${Math.max(...ts.map(b => b.ace))}`}>⚔ {left.length || '✓'}<small>/{ts.length}</small></button>}</span><span />
            </div>{tOpen && trainerList(ts)}</React.Fragment>; }
          const e = run.enc[a.key] || {species: '', nick: '', status: '' as Status};
          const dupe = run.dupes && isDupe(a.key, e.species) && e.status !== 'skipped';
          const lv = levelOf(e), l = e.pid != null ? live.get(e.pid) : undefined;
          const ts = areaTrainers.get(a.key) || [], tOpen = openAreas.includes(a.key);
          const left = ts.filter(b => !run.beaten.includes(b.key));
          return <React.Fragment key={a.key}><div className={'erow st-' + (e.status || 'none')}>
            <span className="ename" title={a.lv ? `Wild Pokémon from about Lv ${a.lv}` : ''}>{a.name}{a.key.startsWith('x:') && <button className="ex" onClick={() => setRun(r => ({...r, extra: r.extra.filter(x => x.key !== a.key)}))}>✕</button>}</span>
            <span><AreaPicker area={a.name} value={e.species} mons={a.key === STARTER_KEY && !a.mons.length && plan ? plan.trio.map(sp => ({s: sp})) : a.mons} dupe={m => run.dupes && isDupe(a.key, m)}
              onPick={sp => setEnc(a.key, sp ? {species: sp, status: e.status || 'caught'} : {species: '', status: ''})} />
              {dupe && <span className="edupe" title="Same evolution line as an earlier catch">dupe</span>}</span>
            <span><input value={e.nick} placeholder="" onChange={ev => setEnc(a.key, {nick: ev.target.value})} /></span>
            <span className={'elv' + (cap && lv > cap && e.status === 'caught' ? ' over' : '')} title={cap && lv > cap ? `Over the level cap (${cap})` : l?.party ? 'In your party' : ''}>{lv || ''}{l?.party && e.status === 'caught' ? ' ●' : ''}</span>
            <span>{ts.length > 0 && <button className={'etbtn' + (tOpen ? ' on' : '') + (left.length ? '' : ' done')} onClick={() => toggleArea(a.key)}
              title={`${ts.length} trainer${ts.length === 1 ? '' : 's'} here, ${left.length} not beaten. Strongest: Lv ${Math.max(...ts.map(b => b.ace))}`}>⚔ {left.length || '✓'}<small>/{ts.length}</small></button>}</span>
            <span><select value={e.status} onChange={ev => setStatus(a.key, e, ev.target.value as Status, a.name)}>
              <option value="">-</option><option value="caught">Caught</option><option value="dead">Dead</option>
              <option value="failed">Failed / fled</option><option value="skipped">Skipped (dupe)</option></select>
              {e.status === 'dead' && <button className="etomb" title="Tombstone" onClick={() => setTomb(run.graves.find(g => g.key === a.key) || null)}>🪦</button>}</span>
          </div>{tOpen && trainerList(ts)}</React.Fragment>;
        })}
        {otherTrainers.length > 0 && <div className="eother"><h3>Trainers in other places</h3>
          {otherTrainers.map(([area, ts]) => <div key={area}><button className={'etbtn wide' + (openAreas.includes('o:' + area) ? ' on' : '')} onClick={() => toggleArea('o:' + area)}>
            {area} <small>⚔ {ts.length}</small></button>{openAreas.includes('o:' + area) && trainerList(ts)}</div>)}</div>}
      </div>
    </section>

    <div className="nright">
    <section className="panel nnext">
      {shown ? <>
        <h2>{shown === next ? 'Next battle' : 'Battle'} <span className="nnname">{trainerLabel(shown.t)}</span>
          <span className="bcap" title="Level cap">{shown.ace}</span><span className="spacer" />
          {shown !== next && next && <button onClick={() => setFocus('')}>Back to next</button>}
          <button className="primary" onClick={() => onLoadTrainer(shown.i)}>Fight in calc</button></h2>
        <div className="muted small nnmeta">{shown.t.battle === 'Doubles' ? 'Double battle · ' : ''}{shown.t.mons.length} Pokémon · click any boss on the left to preview it here</div>
        <div className="nnteam">{hideTeam(shown) ? <div className="bempty">Blind run: the team stays hidden until you beat them. {peekBtn(shown.key)}</div> : <BossTeam t={shown.t} />}</div>
      </> : <><h2>Next battle</h2><div className="bempty">{trainers.length ? 'Every boss is beaten. Nice run.' : 'This game has no trainer data.'}</div></>}
    </section>
    <section className="panel ngrave">
      <h2>Graveyard <span className="muted small">{run.graves.length ? `${run.graves.length} fallen` : 'empty, for now'}</span></h2>
      <div className="glist">{run.graves.map(g => <button key={g.key} className="gbtn" onClick={() => setTomb(g)}><Tombstone g={g} /></button>)}
        {!run.graves.length && <div className="bempty">Set an encounter to Dead to scribe its tombstone here.</div>}</div>
    </section>

    </div>
    {tomb && <TombModal g={tomb} trainers={trainerNames} onSave={lay} onClose={() => { if (!run.graves.some(g => g.key === tomb.key)) lay(tomb); else setTomb(null); }} />}
  </div>;
}
