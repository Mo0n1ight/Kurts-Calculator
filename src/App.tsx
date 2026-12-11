import React, {useEffect, useMemo, useRef, useState} from 'react';
import {MonSet, FieldState, defaultField, emptySet, emptySP, setGame, MODE, PACK, SP, badgeRules, gen} from './engine';
import {MAINLINE} from './nuzdata';
import {PACKS, loadPack} from './packload';
import {VERSION_GROUP, PackMon} from './packgen';
import {defaultMoves, useSprite} from './pokeapi';
import {AttackerCard, DefenderCard, Datalists, TypeSummary, DragProps, FieldCtx} from './components';
import {DefenderView, Legend} from './grid';
import {SAMPLE_A, SAMPLE_B} from './samples';
import {fetchMeta, META_SNAPSHOT, META_FORMAT_LABEL, metaToSet} from './meta';
import {BallStrip} from './balls';
import {BoxPage} from './boxpage';
import {NuzlockePage, deadPids} from './nuzlocke';
import {UpdateButton, VERSION} from './update';
import {parseShowdown, toShowdown} from './showdown';

// Light (Espeon) or dark (Umbreon) look, kept between launches.
const THEME_KEY = 'kurt-theme';
const applyTheme = (dark: boolean) => document.documentElement.classList.toggle('dark', dark);
applyTheme(localStorage.getItem(THEME_KEY) === 'dark');
function ThemeToggle() {
  const [dark, setDark] = useState(() => localStorage.getItem(THEME_KEY) === 'dark');
  const espeon = useSprite('Espeon'), umbreon = useSprite('Umbreon');
  const set = (d: boolean) => { setDark(d); applyTheme(d); try { localStorage.setItem(THEME_KEY, d ? 'dark' : 'light'); } catch { /* ignore */ } };
  return <span className="theme" role="group" aria-label="Light or dark mode">
    <button className={dark ? '' : 'on'} title="Light mode (Espeon)" aria-pressed={!dark} onClick={() => set(false)}>{espeon ? <img src={espeon} alt="Espeon" /> : '☀'}</button>
    <button className={dark ? 'on' : ''} title="Dark mode (Umbreon)" aria-pressed={dark} onClick={() => set(true)}>{umbreon ? <img src={umbreon} alt="Umbreon" /> : '☾'}</button>
  </span>;
}

const APRICORNS = ['#c8402e', '#e2a21b', '#3f7bc4', '#4e9a46', '#e07aa0', '#2b2b2b', '#f2efe6'];
function Brand() {
  return <div className="brand">
    <span className="kurt"><img src="./kurt.png" alt="Kurt" /></span>
    <div><div className="bname">Kurt's Calculator <span className="ver">v{VERSION}</span></div>
      <div className="apri">{APRICORNS.map(c => <i key={c} style={{background: c}} />)}<span>Azalea Town workshop · {PACK ? PACK.title : MODE === 'classic' ? `Gen ${gen.num}` : '10v10 Champions'}</span><ThemeToggle /></div></div>
  </div>;
}

interface State { teamA: MonSet[]; teamB: MonSet[]; attackingA: boolean; field: FieldState; trainer?: number }
const storeKey = (game: string) => (game === 'champions' ? 'champcalc-state-v1' : `kurt-state-${game}`);
const blankTeam = () => Array.from({length: 10}, emptySet);
const initial = (game: string) => (): State => {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey(game)) || '');
    if (s?.teamA?.length === 10) return {...s, field: {...defaultField(), ...s.field}};
  } catch { /* first run */ }
  if (game !== 'champions') return {teamA: blankTeam(), teamB: blankTeam(), attackingA: true, field: {...defaultField(), gameType: 'Singles'}};
  return {teamA: SAMPLE_A(), teamB: SAMPLE_B(), attackingA: true, field: defaultField()};
};

const KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
const toSP = (a: number[]) => Object.fromEntries(KEYS.map((k, i) => [k, a[i] ?? 0])) as SP;
const packMonToSet = (m: PackMon): MonSet => ({...emptySet(), species: m.s, nature: m.n || 'Hardy', ability: m.a, item: m.it,
  moves: [...m.m, '', '', '', ''].slice(0, 4), level: m.l, evs: toSP(m.ev), ivs: toSP(m.iv), auto: m.m.length === 0});

/** Searchable list of every trainer in the game, with previous/next buttons. Loads into Team B. */
function TrainerPicker({current, onLoad}: {current?: number; onLoad: (i: number) => void}) {
  const trainers = PACK!.trainers;
  const labels = useMemo(() => trainers.map(t => `${t.name} · Lv ${Math.max(...t.mons.map(m => m.l))}${t.battle === 'Doubles' ? ' · Doubles' : ''} · #${t.id}`), [trainers]);
  const [text, setText] = useState(current != null ? labels[current] : '');
  useEffect(() => setText(current != null ? labels[current] || '' : ''), [current, labels]);
  const pick = (t: string) => { const i = labels.indexOf(t); if (i >= 0) onLoad(i); };
  return <div className="trainer">
    <span>Opponent</span>
    <button className="sm" title="Previous trainer" disabled={!current} onClick={() => onLoad((current ?? 1) - 1)}>◀</button>
    <input list="dl-trainers" value={text} placeholder={`Search ${trainers.length} trainers…`} onFocus={e => e.target.select()}
      onChange={e => { setText(e.target.value); pick(e.target.value); }} onBlur={() => setText(current != null ? labels[current] : '')} />
    <datalist id="dl-trainers">{labels.map(l => <option key={l} value={l} />)}</datalist>
    <button className="sm" title="Next trainer" disabled={current != null && current >= trainers.length - 1} onClick={() => onLoad(current == null ? 0 : current + 1)}>▶</button>
  </div>;
}

/** Picks the game, loads its data pack, then shows the calculator for it. */
export default function App() {
  const [game, setGameId] = useState(() => {
    let g = localStorage.getItem('kurt-game') || 'champions';
    // "Any game of Gen N" is gone from the menu: move to that generation's newest main-series game, with its Nuzlocke run.
    const n = officialGen(g);
    if (n) {
      const to = GEN_GAME[n] && PACKS.some(p => p.id === GEN_GAME[n]) ? GEN_GAME[n] : 'champions';
      try { const run = localStorage.getItem(`kurt-nuz-${g}`); if (run && to !== 'champions' && !localStorage.getItem(`kurt-nuz-${to}`)) localStorage.setItem(`kurt-nuz-${to}`, run); } catch { /* full */ }
      g = to;
    }
    return g === 'champions' || PACKS.some(p => p.id === g) ? g : 'champions';
  });
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    try { localStorage.setItem('kurt-game', game); } catch { /* ignore */ }
    if (game === 'champions') { setGame(null); setReady(game); return; }
    if (officialGen(game)) { setGame(officialGen(game)); setReady(game); return; }
    setReady(null);
    loadPack(game).then(p => { if (live) { setGame(p); setReady(game); } }).catch(() => live && setGameId('champions'));
    return () => { live = false; };
  }, [game]);
  if (ready !== game) return <div className="loading">Loading {PACKS.find(p => p.id === game)?.title || 'game'}…</div>;
  return <Calc key={game} game={game} setGameId={setGameId} />;
}

const officialGen = (id: string) => (/^gen\d+$/.test(id) ? +id.slice(3) : 0);
const GEN_GAME: Record<number, string> = {1: 'yel', 2: 'crys', 3: 'em', 4: 'pt', 5: 'bw2', 6: 'oras', 7: 'usum', 8: 'swsh', 9: 'sv'};

function GamePicker({game, set}: {game: string; set: (g: string) => void}) {
  // The main series first (each with its trainers), then ROM hacks by the generation whose mechanics they use.
  const main = MAINLINE.map(id => PACKS.find(p => p.id === id)).filter((p): p is (typeof PACKS)[number] => !!p);
  const hacks = PACKS.filter(p => !MAINLINE.includes(p.id));
  const gens = [...new Set(hacks.map(p => p.gen))].sort();
  return <label className="fmt">Game<select value={game} onChange={e => set(e.target.value)}>
    <option value="champions">Pokémon Champions (Lv 50, SP)</option>
    <optgroup label="Main series (with trainers)">
      {main.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>
    {gens.map(g => <optgroup key={g} label={`ROM hacks · Gen ${g} mechanics`}>
      {hacks.filter(p => p.gen === g).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>)}
  </select></label>;
}

function Toggle({on, set, children}: {on: boolean; set: (v: boolean) => void; children: React.ReactNode}) {
  return <button className={'tog' + (on ? ' on' : '')} onClick={() => set(!on)}>{children}</button>;
}
function Seg<T extends string | number>({value, options, set}: {value: T; options: [T, string][]; set: (v: T) => void}) {
  return <div className="seg">{options.map(([v, l]) => <button key={String(v)} className={v === value ? 'on' : ''} onClick={() => set(v)}>{l}</button>)}</div>;
}

function FieldPanel({f, set}: {f: FieldState; set: (f: FieldState) => void}) {
  const u = (p: Partial<FieldState>) => set({...f, ...p});
  return <div className="field">
    <h3>Field</h3>
    <Seg value={f.gameType} options={[['Singles', 'Singles'], ['Doubles', 'Doubles']]} set={v => u({gameType: v})} />
    <label className="fsel">Weather<select value={f.weather} onChange={e => u({weather: e.target.value as any})}>
      {[['', 'None'], ['Sun', 'Sun'], ['Rain', 'Rain'], ['Sand', 'Sand'], ['Snow', 'Snow']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <label className="fsel">Terrain<select value={f.terrain} onChange={e => u({terrain: e.target.value as any})}>
      {[['', 'None'], ['Electric', 'Electric'], ['Grassy', 'Grassy'], ['Psychic', 'Psychic'], ['Misty', 'Misty']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <div className="flabel">Field</div>
    <div className="togs"><Toggle on={f.gravity} set={v => u({gravity: v})}>Gravity</Toggle><Toggle on={f.magicRoom} set={v => u({magicRoom: v})}>Magic Rm</Toggle>
      <Toggle on={f.wonderRoom} set={v => u({wonderRoom: v})}>Wonder Rm</Toggle>{(gen.num || 9) >= 4 && <Toggle on={!!f.trickRoom} set={v => u({trickRoom: v})}>Trick Room</Toggle>}</div>
    {MODE === 'classic' && gen.num >= 9 && <div className="togs" title="A Ruin ability on another Pokémon in the battle (one on the attacker or defender already counts)">
      <Toggle on={!!f.swordRuin} set={v => u({swordRuin: v})}>Sword Ruin</Toggle><Toggle on={!!f.beadsRuin} set={v => u({beadsRuin: v})}>Beads Ruin</Toggle>
      <Toggle on={!!f.tabletsRuin} set={v => u({tabletsRuin: v})}>Tablets Ruin</Toggle><Toggle on={!!f.vesselRuin} set={v => u({vesselRuin: v})}>Vessel Ruin</Toggle></div>}
    <div className="flabel">Attacker</div>
    <div className="togs"><Toggle on={f.crit} set={v => u({crit: v})}>Crit</Toggle><Toggle on={f.helpingHand} set={v => u({helpingHand: v})}>Helping Hand</Toggle>
      {(gen.num || 9) >= 4 && <Toggle on={!!f.tailwind} set={v => u({tailwind: v})}>Tailwind</Toggle>}</div>
    {(gen.num || 9) >= 9 && <>
    <label className="fsel" title="The attacker's teammates that have fainted: Last Respects gains 50 power for each, and Supreme Overlord boosts by 10% each (up to 5)">Fainted allies<select value={f.fainted || 0} onChange={e => u({fainted: +e.target.value})}>{[0, 1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    <label className="fsel" title="Times the attacker has been hit: Rage Fist gains 50 power for each (up to 6)">Times hit<select value={f.rageHits || 0} onChange={e => u({rageHits: +e.target.value})}>{[0, 1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}</select></label></>}
    <div className="togs" title="The attacker used Charge (doubles its next Electric move), or an ally's ability boosts it">
      <Toggle on={!!f.charge} set={v => u({charge: v})}>Charge</Toggle>
      {MODE === 'classic' && gen.num >= 4 && <Toggle on={!!f.flowerGift} set={v => u({flowerGift: v})}>Flower Gift</Toggle>}
      {MODE === 'classic' && gen.num >= 7 && <Toggle on={!!f.battery} set={v => u({battery: v})}>Battery</Toggle>}
      {MODE === 'classic' && gen.num >= 8 && <Toggle on={!!f.powerSpot} set={v => u({powerSpot: v})}>Power Spot</Toggle>}{(MODE === 'champions' || gen.num >= 8) && <Toggle on={!!f.steelySpirit} set={v => u({steelySpirit: v})}>Steely Spirit</Toggle>}</div>
    <div className="flabel">Defender</div>
    <div className="togs"><Toggle on={f.reflect} set={v => u({reflect: v})}>Reflect</Toggle><Toggle on={f.lightScreen} set={v => u({lightScreen: v})}>Light Scr</Toggle>
      <Toggle on={f.auroraVeil} set={v => u({auroraVeil: v})}>Aurora Veil</Toggle><Toggle on={f.friendGuard} set={v => u({friendGuard: v})}>Friend Guard</Toggle>
      <Toggle on={f.stealthRock} set={v => u({stealthRock: v})}>Stealth Rock</Toggle>{(gen.num || 9) >= 4 && <Toggle on={!!f.tailwindDef} set={v => u({tailwindDef: v})}>Tailwind</Toggle>}</div>
    {badgeRules() && <label className="fsel" title="Badges held by Team A (your team). Gen 2-3 games boost your stats, and in Gen 2 your moves' types, as you earn them.">Badges (A)<select value={f.badges} onChange={e => u({badges: +e.target.value})}>
      {Array.from({length: badgeRules()!.max + 1}, (_, n) => <option key={n} value={n}>{n}</option>)}</select></label>}
    <label className="fsel">Spikes<select value={f.spikes} onChange={e => u({spikes: +e.target.value})}>{[0, 1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    <button className="reset" onClick={() => set(defaultField())}>Reset field</button>
  </div>;
}

function Calc({game, setGameId}: {game: string; setGameId: (g: string) => void}) {
  const [s, setS] = useState<State>(initial(game));
  const fileRef = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState(false);
  useEffect(() => { try { localStorage.setItem(storeKey(game), JSON.stringify(s)); } catch { /* ignore */ } }, [s]);
  const classic = MODE === 'classic';
  const loadTrainer = (i: number) => {
    const t = PACK?.trainers[i];
    if (!t) return;
    const mons = t.mons.slice(0, 10).map(packMonToSet);
    setS(p => ({...p, trainer: i, teamB: Array.from({length: 10}, (_, k) => mons[k] || emptySet()),
      field: {...p.field, gameType: t.battle === 'Doubles' ? 'Doubles' : 'Singles'}}));
    setSelDef(0);
    const vg = PACK ? VERSION_GROUP[PACK.id] : undefined;
    if (vg) mons.forEach((m, k) => m.auto && defaultMoves(m.species, m.level || 50, vg).then(mv => setS(p => {
      const cur = p.teamB[k];
      if (p.trainer !== i || cur.species !== m.species || !cur.auto || !mv.length) return p;
      const teamB = [...p.teamB]; teamB[k] = {...cur, moves: [...mv, '', '', '', ''].slice(0, 4)};
      return {...p, teamB};
    })).catch(() => { /* offline */ }));
  };

  const attackers = s.attackingA ? s.teamA : s.teamB;
  const defenders = s.attackingA ? s.teamB : s.teamA;
  // Team A is the player's side for badge boosts.
  const playerA = useMemo(() => s.teamA.map(m => ({...m, player: true})), [s.teamA]);
  const calcAtk = s.attackingA ? playerA : s.teamB, calcDef = s.attackingA ? s.teamB : playerA;
  const [drag, setDrag] = useState<{team: 'A' | 'B'; from: number; over: number} | null>(null);
  const [view, setView] = useState<{A: 'top' | 'bench'; B: 'top' | 'bench'}>({A: 'top', B: 'top'});
  const [selDef, setSelDef] = useState(0);
  const [pool, setPool] = useState<'all' | 'top'>('all');
  // The page survives a change of game (the Nuzlocke page's "switch to this game" keeps you on it).
  const [page, setPageState] = useState<'calc' | 'box' | 'nuz'>(() => (sessionStorage.getItem('kurt-page') as 'box' | 'nuz') || 'calc');
  const setPage = (f: 'calc' | 'box' | 'nuz' | ((p: 'calc' | 'box' | 'nuz') => 'calc' | 'box' | 'nuz')) => setPageState(p => {
    const n = typeof f === 'function' ? f(p) : f; try { sessionStorage.setItem('kurt-page', n); } catch { /* ignore */ } return n; });
  // Dropping a card on another swaps the two: dropping bench #7 on top-6 #2 sends #2 to #7.
  const swapMon = (team: 'A' | 'B', from: number, to: number) => setS(p => {
    if (from === to) return p;
    const k = team === 'A' ? 'teamA' : 'teamB'; const t = [...p[k]];
    [t[from], t[to]] = [t[to], t[from]];
    return {...p, [k]: t};
  });
  // Dropping on the Top 6 / Bench 4 tab itself: into that section's first empty slot, if it has one.
  const dropOnTab = (team: 'A' | 'B', from: number, v: 'top' | 'bench') => {
    const t = team === 'A' ? s.teamA : s.teamB;
    const slots = v === 'top' ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9];
    if (slots.includes(from)) return;
    const to = slots.find(i => !t[i]?.species);
    if (to !== undefined) swapMon(team, from, to);
  };
  // Clear mode: pick cards, then clear just those.
  const [clearing, setClearing] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const endClear = () => { setClearing(false); setPicked(new Set()); };
  const clearPicked = () => {
    setS(p => {
      const a = p.teamA.map((m, i) => (picked.has('A' + i) ? emptySet() : m)), b = p.teamB.map((m, i) => (picked.has('B' + i) ? emptySet() : m));
      const empty = (t: MonSet[]) => t.every(m => !m.species);
      return {...p, teamA: a, teamB: b, trainer: empty(b) ? undefined : p.trainer};
    });
    endClear();
  };
  useEffect(() => {
    if (!clearing) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') endClear(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [clearing]);
  const dragProps = (team: 'A' | 'B', i: number): DragProps => ({
    handle: {
      draggable: true,
      onDragStart: e => {
        e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `${team}${i}`);
        const card = (e.currentTarget as HTMLElement).closest('.card'); if (card) e.dataTransfer.setDragImage(card, 20, 20);
        setDrag({team, from: i, over: i});
      },
      onDragEnd: () => setDrag(null),
    },
    card: {
      onDragOver: e => { if (drag?.team === team) { e.preventDefault(); if (drag.over !== i) setDrag({...drag, over: i}); } },
      onDrop: e => { e.preventDefault(); if (drag?.team === team) swapMon(team, drag.from, i); setDrag(null); },
    },
    over: drag?.team === team && drag.over === i && drag.from !== i,
    dragging: drag?.team === team && drag.from === i,
    picking: clearing, picked: picked.has(team + i),
    onPick: () => setPicked(p => { const n = new Set(p); if (!n.delete(team + i)) n.add(team + i); return n; }),
  });
  const range = (team: 'A' | 'B') => (view[team] === 'top' ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9]);
  const BenchTabs = ({team}: {team: 'A' | 'B'}) => <div className="seg small benchtabs">
    {(['top', 'bench'] as const).map(v => <button key={v} className={view[team] === v ? 'on' : ''} onClick={() => setView(p => ({...p, [team]: v}))}
      onDragOver={e => { if (drag?.team === team) { e.preventDefault(); if (view[team] !== v) setView(p => ({...p, [team]: v})); } }}
      onDrop={e => { e.preventDefault(); if (drag?.team === team) dropOnTab(team, drag.from, v); setDrag(null); }}
      title="Drag a card's number over this to open it, then drop it on a card to swap the two. Dropped here, it goes to the first empty slot.">{v === 'top' ? 'Top 6' : 'Bench 4'}</button>)}
  </div>;
  const setTeam = (isA: boolean, i: number, m: MonSet) => setS(p => {
    const k = isA ? 'teamA' : 'teamB'; const t = [...p[k]]; t[i] = m; return {...p, [k]: t};
  });
  const atkIsA = s.attackingA;
  const [exactDef, setExactDefRaw] = useState(() => localStorage.getItem('kurt-def-exact') === '1');
  const setExactDef = (v: boolean) => { localStorage.setItem('kurt-def-exact', v ? '1' : '0'); setExactDefRaw(v); };
  const [metaBusy, setMetaBusy] = useState(false);
  const [metaNote, setMetaNote] = useState<{text: string; title: string} | null>(null);
  const loadMeta = async () => {
    setMetaBusy(true);
    const live = await fetchMeta();
    const r = live || META_SNAPSHOT;
    const sets = r.mons.map(metaToSet);
    setS(p => ({...p, [p.attackingA ? 'teamB' : 'teamA']: sets}));
    setMetaNote({text: `Pikalytics meta · ${r.updated}${live ? '' : ' (saved copy)'}`,
      title: `${META_FORMAT_LABEL} top 10 by usage, most common build each:\n` + r.mons.map((m, i) => `${i + 1}. ${m.name} ${m.usage.toFixed(1)}%`).join('\n') +
        (live ? '' : '\nPikalytics could not be reached, so this is the copy saved with this version.')});
    setMetaBusy(false);
  };

  const exportTeams = () => {
    const blob = new Blob([JSON.stringify({format: game, teamA: s.teamA, teamB: s.teamB, field: s.field}, null, 2)], {type: 'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kurts-calculator-teams.json'; a.click();
  };
  const importTeams = async (file: File) => {
    try {
      const d = JSON.parse(await file.text());
      const fix = (t: any[]) => Array.from({length: 10}, (_, i) => ({...emptySet(), ...(t?.[i] || {}), sp: {...emptySP(), ...(t?.[i]?.sp || {})}}));
      setS(p => ({...p, teamA: fix(d.teamA), teamB: fix(d.teamB), field: {...defaultField(), ...(d.field || {})}}));
    } catch { /* bad file */ }
  };

  const atkTeam: 'A' | 'B' = atkIsA ? 'A' : 'B', defTeam: 'A' | 'B' = atkIsA ? 'B' : 'A';
  const pooled = pool === 'all' ? calcAtk : calcAtk.slice(0, 6);
  return <FieldCtx.Provider value={s.field}><div className={'app' + (exactDef && !classic && page === 'calc' ? ' exact' : '')}>
    <Datalists />
    <header className="top">
      <Brand />
      <GamePicker game={game} set={setGameId} />
      <button className="flip" onClick={() => setS(p => ({...p, attackingA: !p.attackingA}))}>⇄ Flip teams</button>
      <BallStrip />
      {classic && PACK && <TrainerPicker current={s.trainer} onLoad={loadTrainer} />}
      <div className="spacer" />
      <UpdateButton />
      <button className={'boxbtn' + (page === 'box' ? ' on' : '')} onClick={() => setPage(p => (p === 'box' ? 'calc' : 'box'))}>{page === 'box' ? '← Back to calc' : 'Pokémon Box'}</button>
      <button className={'boxbtn' + (page === 'nuz' ? ' on' : '')} onClick={() => setPage(p => (p === 'nuz' ? 'calc' : 'nuz'))}>{page === 'nuz' ? '← Back to calc' : 'Nuzlocke'}</button>
      <button onClick={() => setPaste(true)} title="Paste a team in from Pokémon Showdown, or copy one out as Showdown text">Import / Export</button>
      <button onClick={exportTeams}>Save teams</button>
      <button onClick={() => fileRef.current?.click()}>Load teams</button>
      <input ref={fileRef} type="file" accept=".json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importTeams(f); e.target.value = ''; }} />
      {!classic && <button onClick={() => setS(p => ({...p, teamA: SAMPLE_A(), teamB: SAMPLE_B(), attackingA: true}))}>Sample teams</button>}
      {clearing ? <span className="clearbar">
        <button className="primary" disabled={!picked.size} onClick={clearPicked}>Clear {picked.size || ''} picked</button>
        <button title="Empty all 10 of Team A's cards" onClick={() => { setS(p => ({...p, teamA: blankTeam()})); endClear(); }}>Clear Team A</button>
        <button title="Empty all 10 of Team B's cards" onClick={() => { setS(p => ({...p, teamB: blankTeam(), trainer: undefined})); endClear(); }}>Clear Team B</button>
        <button onClick={() => { setS(p => ({...p, teamA: blankTeam(), teamB: blankTeam(), attackingA: true, trainer: undefined})); endClear(); }}>Clear all</button>
        <button onClick={endClear}>Cancel</button>
      </span> : <button onClick={() => { setClearing(true); setPicked(new Set()); }} title="Pick the cards to clear">Clear</button>}
    </header>
    {paste && <ShowdownModal teamA={s.teamA} teamB={s.teamB} onClose={() => setPaste(false)}
      onPut={(team, sets) => { setS(p => { const k = team === 'A' ? 'teamA' : 'teamB'; const t = [...p[k]]; sets.slice(0, 10).forEach((m, i) => { t[i] = m; }); for (let i = sets.length; i < 6; i++) t[i] = emptySet(); return {...p, [k]: t}; }); setPage('calc'); }} />}
    {page === 'box' ? <BoxPage teamA={s.teamA} setTeamA={t => setS(p => ({...p, teamA: t}))} gameLabel={PACK ? PACK.title : MODE === 'classic' ? `Gen ${gen.num}` : 'Champions'} dead={deadPids(game)} />
    : page === 'nuz' ? <NuzlockePage game={game} current={s.trainer} onLoadTrainer={i => { loadTrainer(i); setPage('calc'); }} onSwitchGame={setGameId} /> : <>

    <section className="panel team atk">
      <h2>Attackers <span className="tag">Team {atkTeam}</span><BenchTabs team={atkTeam} /></h2>
      <div className="cards">{range(atkTeam).map(i => <AttackerCard key={atkTeam + i} idx={i} set={attackers[i]} onChange={v => setTeam(atkIsA, i, v)} drag={dragProps(atkTeam, i)} />)}</div>
    </section>
    <FieldPanel f={s.field} set={f => setS(p => ({...p, field: f}))} />
    <section className="panel team def">
      <h2>Defenders <span className="tag">Team {defTeam}</span>{metaNote && !classic ? <span className="metanote" title={metaNote.title}>{metaNote.text}</span> : <span className="muted small">Click a card to see its matchups</span>}
        {!classic && <button className="metabtn" disabled={metaBusy} title={`Fill the defenders with the 10 most used Pokémon in ${META_FORMAT_LABEL} on Pikalytics, each with its most common build`}
          onClick={loadMeta}>{metaBusy ? 'Loading…' : 'Meta Top 10'}</button>}
        {!classic && <div className="seg small defmode" title="Spread ranges: damage against 8 common HP / Def / SpD investments. Exact sets: each defender's own nature and SPs, edited like an attacker.">
          <button className={exactDef ? '' : 'on'} onClick={() => setExactDef(false)}>Spread ranges</button><button className={exactDef ? 'on' : ''} onClick={() => setExactDef(true)}>Exact sets</button></div>}
        <BenchTabs team={defTeam} /></h2>
      <div className="cards">{range(defTeam).map(i => <DefenderCard key={defTeam + i} idx={i} set={defenders[i]} onChange={v => setTeam(!atkIsA, i, v)} drag={dragProps(defTeam, i)}
        selected={i === selDef} onSelect={() => setSelDef(i)} exact={exactDef} />)}</div>
    </section>

    <div className="bottom">
    <section className="panel matchups">
      <DefenderView attackers={pooled} defenders={calcDef} field={s.field} sel={selDef} setSel={setSelDef} exact={exactDef && !classic}
        extra={<div className="pool"><span className="muted">Moves from</span><div className="seg small">
          <button className={pool === 'all' ? 'on' : ''} onClick={() => setPool('all')}>All 10</button>
          <button className={pool === 'top' ? 'on' : ''} onClick={() => setPool('top')}>Top 6</button></div><Legend /></div>} />
    </section>
    <section className="panel tpanel">
      <h2>Team {atkTeam} types <span className="muted small">{pool === 'all' ? 'all 10' : 'top 6'}</span></h2>
      <TypeSummary team={pooled} />
    </section>
    </div>
    </>}
  </div></FieldCtx.Provider>;
}

/** Pokémon Showdown's team text in and out: paste a team into Team A or B, or copy one out for Showdown's Teambuilder. */
function ShowdownModal({teamA, teamB, onPut, onClose}: {teamA: MonSet[]; teamB: MonSet[]; onPut: (team: 'A' | 'B', sets: MonSet[]) => void; onClose: () => void}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const parsed = useMemo(() => (text.trim() ? parseShowdown(text) : null), [text]);
  const put = (team: 'A' | 'B') => { if (!parsed?.sets.length) return; onPut(team, parsed.sets); onClose(); };
  const copy = async (team: MonSet[], label: string) => {
    const t = toShowdown(team.slice(0, 6)); setText(t);
    try { await navigator.clipboard.writeText(t); setNote(`${label} copied. Paste it into Showdown's Teambuilder (Import from text).`); } catch { setNote(`${label} is in the box: select it and copy.`); }
  };
  return <div className="tmodal" onClick={onClose}>
    <div className="sdbox" onClick={e => e.stopPropagation()}>
      <h2>Showdown team</h2>
      <p className="muted small">Paste a team from Pokémon Showdown (Teambuilder, then Import/Export). {MODE === 'champions' ? 'In Champions, its EVs are read as stat points.' : 'EVs, IVs and levels come along.'}</p>
      <textarea autoFocus value={text} placeholder={'Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 2 HP / 32 Atk / 32 Spe\nJolly Nature\n- Earthquake\n- Dragon Claw'} onChange={e => { setText(e.target.value); setNote(''); }} />
      {parsed && <div className="small">{parsed.sets.length} Pokémon: {parsed.sets.map(x => x.species).join(', ')}
        {parsed.problems.length > 0 && <ul className="sdwarn">{parsed.problems.map(x => <li key={x}>{x}</li>)}</ul>}</div>}
      {note && <div className="small">{note}</div>}
      <div className="tbtns">
        <button className="primary" disabled={!parsed?.sets.length} onClick={() => put('A')}>Put in Team A</button>
        <button className="primary" disabled={!parsed?.sets.length} onClick={() => put('B')}>Put in Team B</button>
        <span className="spacer" />
        <button onClick={() => copy(teamA, 'Team A')}>Copy Team A</button>
        <button onClick={() => copy(teamB, 'Team B')}>Copy Team B</button>
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  </div>;
}
