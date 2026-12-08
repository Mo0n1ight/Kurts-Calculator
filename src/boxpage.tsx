import React, {useMemo, useRef, useState} from 'react';
import {MonSet, emptySet, emptySP, getSpecies, getMove, SPECIES_NAMES, MOVE_NAMES, ITEM_NAMES, ABILITY_NAMES, MODE, PACK, gen,
  monStat, STATS, STAT_LABEL, levelOf} from './engine';
import {TypeChip} from './components';
import {useSprite} from './pokeapi';
import {parseSave, SaveFile, SaveMon, SaveTables} from './saves';

// ROM hacks that number species, moves or items their own way ship index tables (see scripts/import-save-tables.mjs).
const tableLoaders = import.meta.glob('./savetables/*.json');
const loadTables = async (packId?: string): Promise<SaveTables | null> => {
  const l = packId && tableLoaders[`./savetables/${packId}.json`];
  return l ? ((await l()) as any).default as SaveTables : null;
};

// ---------- Saved Pokémon (presets) ----------
export interface Preset { id: string; label: string; source: string; gen: number; set: MonSet }
const PRESET_KEY = 'kurt-presets-v1', SAVE_KEY = 'kurt-save-v1';
const loadPresets = (): Preset[] => { try { return JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); } catch { return []; } };
const storePresets = (p: Preset[]) => { try { localStorage.setItem(PRESET_KEY, JSON.stringify(p)); } catch { /* full */ } };

// ---------- Save file Pokémon -> calculator set ----------
const tid = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const lookup = (names: string[]) => { const m = new Map(names.map(n => [tid(n), n])); return (ident: string) => m.get(tid(ident.replace(/--(held|bag)$/, ''))) || ''; };
const FORMS: Record<string, string[]> = {
  rotom: ['', 'Heat', 'Wash', 'Frost', 'Fan', 'Mow'], oricorio: ['', 'Pom-Pom', "Pa'u", 'Sensu'], lycanroc: ['', 'Midnight', 'Dusk'],
  meowstic: ['', 'F'], hoopa: ['', 'Unbound'], kyurem: ['', 'White', 'Black'], necrozma: ['', 'Dusk-Mane', 'Dawn-Wings'], deoxys: ['', 'Attack', 'Defense', 'Speed'], wormadam: ['', 'Sandy', 'Trash'],
  giratina: ['', 'Origin'], shaymin: ['', 'Sky'],
};
export function saveMonToSet(m: SaveMon): MonSet {
  const sp = lookup(SPECIES_NAMES), mv = lookup(MOVE_NAMES), it = lookup(ITEM_NAMES), ab = lookup(ABILITY_NAMES);
  const form = FORMS[m.species]?.[m.form];
  let species = (form && sp(`${m.species}-${form}`)) || sp(m.species);
  if (!species) species = sp(m.species.replace(/-.*/, ''));
  const s = getSpecies(species);
  const abilities = s ? Object.values(s.abilities || {}) as string[] : [];
  const ability = (m.ability && ab(m.ability)) || abilities[m.abilitySlot] || abilities[0] || '';
  const [hp, atk, def, spa, spd, spe] = m.evs;
  const [ihp, iatk, idef, ispa, ispd, ispe] = m.ivs;
  const moves = m.moves.map(mv).filter(Boolean);
  return {...emptySet(), species, nature: m.nature, ability, item: it(m.item), moves: [...moves, '', '', '', ''].slice(0, 4),
    level: m.level, evs: {hp, atk, def, spa, spd, spe}, ivs: {hp: ihp, atk: iatk, def: idef, spa: ispa, spd: ispd, spe: ispe}};
}
const monLabel = (m: SaveMon, set: MonSet) => {
  const nick = m.nickname && tid(m.nickname) !== tid(set.species) ? `${m.nickname} (${set.species})` : set.species;
  return `${nick} Lv${m.level}`;
};

// ---------- Small pieces ----------
export function BoxSprite({species}: {species: string}) {
  const src = useSprite(species);
  return <span className="bsprite">{src ? <img src={src} alt="" /> : species ? species[0] : ''}</span>;
}
interface Pick { set: MonSet; label: string; source: string; gen: number; presetId?: string }

function Detail({pick, onAdd, onPreset, onDelete, slotLabel}: {pick: Pick; onAdd: () => void; onPreset?: () => void; onDelete?: () => void; slotLabel: string}) {
  const {set} = pick;
  const sp = getSpecies(set.species);
  const classic = MODE === 'classic';
  return <div className="bdetail">
    <div className="bdhead"><BoxSprite species={set.species} /><div>
      <div className="bdname">{pick.label}</div>
      <div className="muted">{pick.source}</div>
      <div>{sp?.types.map(t => <TypeChip key={t} t={t} small />)}</div>
    </div></div>
    {!sp && <div className="bwarn">This Pokémon isn't in the current game's data.</div>}
    <table className="bdtable"><tbody>
      <tr><td>Level</td><td>{set.level ?? '-'}</td></tr>
      <tr><td>Nature</td><td>{set.nature}</td></tr>
      <tr><td>Ability</td><td>{set.ability || '-'}</td></tr>
      <tr><td>Item</td><td>{set.item || '-'}</td></tr>
    </tbody></table>
    <div className="bdmoves">{set.moves.filter(Boolean).map(m => { const mv = getMove(m);
      return <div key={m}>{mv && <TypeChip t={mv.type} small abbr />}<span>{m}</span><span className="muted">{mv?.basePower || ''}</span></div>; })}</div>
    <table className="bdstats"><thead><tr><th></th><th>IV</th><th>EV</th>{classic && sp && <th>Stat</th>}</tr></thead>
      <tbody>{STATS.map(k => <tr key={k}><td>{STAT_LABEL[k]}</td><td>{set.ivs?.[k] ?? '-'}</td><td>{set.evs?.[k] ?? '-'}</td>
        {classic && sp && <td className="final">{monStat(set, k)}</td>}</tr>)}</tbody></table>
    <div className="bdbtns">
      <button className="primary" disabled={!sp} onClick={onAdd}>Add to Team A {slotLabel}</button>
      {onPreset && <button onClick={onPreset}>Save as preset</button>}
      {onDelete && <button onClick={onDelete}>Delete preset</button>}
    </div>
  </div>;
}

// ---------- The page ----------
export function BoxPage({teamA, setTeamA, gameLabel, dead}: {teamA: MonSet[]; setTeamA: (t: MonSet[]) => void; gameLabel: string; dead?: Set<number>}) {
  const [save, setSave] = useState<SaveFile | null>(() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } });
  const [saveName, setSaveName] = useState(() => localStorage.getItem(SAVE_KEY + '-name') || '');
  const [error, setError] = useState('');
  const [tab, setTab] = useState(-1); // -1 = party, otherwise box index
  const [pick, setPick] = useState<Pick | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [filter, setFilter] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const updatePresets = (p: Preset[]) => { setPresets(p); storePresets(p); };

  const loadFile = async (f: File) => {
    const parsed = parseSave(await f.arrayBuffer(), await loadTables(PACK?.id));
    if (!parsed) { setError(`${f.name} isn't a save this page can read. It reads Gen 1-5 battery saves and Gen 6-7 decrypted main saves. For a ROM hack, pick that hack as the game first.`); return; }
    setError(''); setSave(parsed); setSaveName(f.name); setTab(-1); setPick(null);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(parsed)); localStorage.setItem(SAVE_KEY + '-name', f.name); } catch { /* too big */ }
  };
  const source = save ? `${save.game} · ${save.trainer}` : '';
  const mons = !save ? [] : tab < 0 ? save.party : save.boxes[tab]?.mons || [];
  const sets = useMemo(() => mons.map(m => (m ? saveMonToSet(m) : null)), [mons, gen]);

  const firstEmpty = teamA.findIndex(m => !getSpecies(m.species));
  const slot = target ?? (firstEmpty >= 0 ? firstEmpty : null);
  const slotLabel = slot === null ? '(pick a slot above)' : `slot ${slot + 1}`;
  const addToTeam = (set: MonSet) => {
    if (slot === null) return;
    const t = [...teamA]; t[slot] = {...set, sp: set.sp || emptySP()};
    setTeamA(t); setTarget(null);
  };
  const toPreset = (p: Pick): Preset => ({id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, label: p.label, source: p.source, gen: p.gen, set: p.set});
  const shownPresets = presets.filter(p => !filter || (p.label + ' ' + p.source).toLowerCase().includes(filter.toLowerCase()));

  return <div className="boxpage">
    <section className="panel bteam">
      <h2>Team A <span className="muted small">Click a slot to choose where the next Pokémon goes</span></h2>
      <div className="bslots">{teamA.map((m, i) => <button key={i} className={'bslot' + (slot === i ? ' on' : '') + (i >= 6 ? ' bench' : '')}
        onClick={() => setTarget(i)} title={i >= 6 ? 'Bench' : 'Top 6'}>
        <span className="bnum">{i + 1}</span>{getSpecies(m.species) ? <><BoxSprite species={m.species} /><span>{m.species}{m.level ? ` Lv${m.level}` : ''}</span></> : <span className="muted">empty</span>}
      </button>)}</div>
    </section>

    <section className="panel bsave">
      <h2>Save file
        <button onClick={() => fileRef.current?.click()}>Load .sav</button>
        <input ref={fileRef} type="file" accept=".sav,.dsv,.SAV,main,*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) loadFile(f); e.target.value = ''; }} />
        {save && <span className="muted small">{saveName} · {save.game} · {save.trainer} (ID {save.tid}) · calc game: {gameLabel}</span>}
      </h2>
      {error && <div className="bwarn">{error}</div>}
      {!save && !error && <div className="bempty">Load a save from Gen 1 (Red, Blue, Yellow), Gen 2 (Gold, Silver, Crystal), Gen 3 (Ruby, Sapphire, Emerald, FireRed, LeafGreen), Gen 4 (Diamond, Pearl, Platinum, HeartGold, SoulSilver), Gen 5 (Black, White, Black 2, White 2), Gen 6 (X, Y, Omega Ruby, Alpha Sapphire) or Gen 7 (Sun, Moon, Ultra Sun, Ultra Moon). For 3DS games, use the decrypted main save that Checkpoint or JKSM exports. ROM hacks work too: pick the hack as the game first, so hacks that renumber Pokémon (Garbage Gold, Rose Gold, Inclement Emerald) read correctly.</div>}
      {save && <>
        <div className="btabs">
          <button className={tab < 0 ? 'on' : ''} onClick={() => setTab(-1)}>Party</button>
          {save.boxes.map((b, i) => { const n = b.mons.filter(Boolean).length;
            return <button key={i} className={(tab === i ? 'on' : '') + (n ? '' : ' none')} onClick={() => setTab(i)}>{b.name} <span className="muted">{n}</span></button>; })}
          {tab < 0 && save.party.length > 0 && <button className="primary" onClick={() => {
            const t = [...teamA]; save.party.forEach((m, i) => { t[i] = saveMonToSet(m); }); setTeamA(t);
          }}>Put the whole party in Team A 1-{save.party.length}</button>}
        </div>
        <div className={'bgrid' + (tab < 0 ? ' party' : '')}>{mons.map((m, i) => {
          const set = sets[i];
          if (!m || !set) return <div key={i} className="bcell empty" />;
          const label = monLabel(m, set);
          const rip = !!m.pid && dead?.has(m.pid);
          return <button key={i} className={'bcell' + (pick?.set === set ? ' on' : '') + (rip ? ' rip' : '')} title={rip ? `${label} · fallen in your Nuzlocke run` : label}
            onClick={() => setPick({set, label, source: `${source} · ${tab < 0 ? 'Party' : save.boxes[tab].name}`, gen: save.gen})}
            onDoubleClick={() => addToTeam(set)}>
            <BoxSprite species={set.species || m.species} /><span className="bcname">{m.nickname || set.species}</span><span className="blv">Lv{m.level}</span>
          </button>;
        })}</div>
      </>}
    </section>

    <section className="panel bside">
      {pick ? <Detail pick={pick} slotLabel={slotLabel} onAdd={() => addToTeam(pick.set)}
        onPreset={pick.presetId ? undefined : () => updatePresets([toPreset(pick), ...presets])}
        onDelete={pick.presetId ? () => { updatePresets(presets.filter(p => p.id !== pick.presetId)); setPick(null); } : undefined} />
        : <div className="bempty">Click a Pokémon to see its moves and stats. Double-click to add it straight to Team A.</div>}
    </section>

    <section className="panel bpresets">
      <h2>Saved Pokémon <span className="muted small">{presets.length}</span>
        <input placeholder="Search" value={filter} onChange={e => setFilter(e.target.value)} />
        <button onClick={() => {
          const add = teamA.filter(m => getSpecies(m.species)).map(set => toPreset({set, label: `${set.species}${set.level ? ` Lv${set.level}` : ''}`,
            source: `Team A · ${gameLabel}`, gen: gen.num}));
          updatePresets([...add, ...presets]);
        }}>Save Team A as presets</button>
      </h2>
      <div className="plist">{shownPresets.map(p => <button key={p.id} className={'pitem' + (pick?.presetId === p.id ? ' on' : '')}
        onClick={() => setPick({set: p.set, label: p.label, source: p.source, gen: p.gen, presetId: p.id})} onDoubleClick={() => addToTeam(p.set)}>
        <BoxSprite species={p.set.species} /><span className="pl">{p.label}</span><span className="muted small">{p.source}</span>
      </button>)}
      {!presets.length && <div className="bempty">Saved Pokémon live here, across every game. Save one from a box, or save all of Team A.</div>}</div>
    </section>
  </div>;
}
