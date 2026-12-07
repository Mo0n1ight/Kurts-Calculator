import React, {useEffect, useRef, useState} from 'react';
import {MonSet, FieldState, defaultField, emptySet, emptySP} from './engine';
import {AttackerCard, DefenderCard, Datalists, TypeSummary, DragProps} from './components';
import {DefenderView, Legend} from './grid';
import {SAMPLE_A, SAMPLE_B} from './samples';

const APRICORNS = ['#c8402e', '#e2a21b', '#3f7bc4', '#4e9a46', '#e07aa0', '#2b2b2b', '#f2efe6'];
function Brand() {
  return <div className="brand">
    <span className="mascot"><img src="./slowking.png" alt="Slowking" /></span>
    <div><div className="bname">Kurt's Calculator</div>
      <div className="apri">{APRICORNS.map(c => <i key={c} style={{background: c}} />)}<span>Azalea Town workshop · 10v10 Champions</span></div></div>
  </div>;
}

interface State { teamA: MonSet[]; teamB: MonSet[]; attackingA: boolean; field: FieldState }
const STORE = 'champcalc-state-v1';
const blankTeam = () => Array.from({length: 10}, emptySet);
const initial = (): State => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || '');
    if (s?.teamA?.length === 10) return {...s, field: {...defaultField(), ...s.field}};
  } catch { /* first run */ }
  return {teamA: SAMPLE_A(), teamB: SAMPLE_B(), attackingA: true, field: defaultField()};
};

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
      <Toggle on={f.wonderRoom} set={v => u({wonderRoom: v})}>Wonder Rm</Toggle></div>
    <div className="flabel">Attacker</div>
    <div className="togs"><Toggle on={f.crit} set={v => u({crit: v})}>Crit</Toggle><Toggle on={f.helpingHand} set={v => u({helpingHand: v})}>Helping Hand</Toggle></div>
    <label className="fsel">Atk/SpA stage<select value={f.atkBoost} onChange={e => u({atkBoost: +e.target.value})}>{[-2, -1, 0, 1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n > 0 ? '+' + n : n}</option>)}</select></label>
    <div className="flabel">Defender</div>
    <div className="togs"><Toggle on={f.reflect} set={v => u({reflect: v})}>Reflect</Toggle><Toggle on={f.lightScreen} set={v => u({lightScreen: v})}>Light Scr</Toggle>
      <Toggle on={f.auroraVeil} set={v => u({auroraVeil: v})}>Aurora Veil</Toggle><Toggle on={f.friendGuard} set={v => u({friendGuard: v})}>Friend Guard</Toggle>
      <Toggle on={f.stealthRock} set={v => u({stealthRock: v})}>Stealth Rock</Toggle></div>
    <label className="fsel">Spikes<select value={f.spikes} onChange={e => u({spikes: +e.target.value})}>{[0, 1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    <button className="reset" onClick={() => set(defaultField())}>Reset field</button>
  </div>;
}

export default function App() {
  const [s, setS] = useState<State>(initial);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* ignore */ } }, [s]);

  const attackers = s.attackingA ? s.teamA : s.teamB;
  const defenders = s.attackingA ? s.teamB : s.teamA;
  const [drag, setDrag] = useState<{team: 'A' | 'B'; from: number; over: number} | null>(null);
  const [view, setView] = useState<{A: 'top' | 'bench'; B: 'top' | 'bench'}>({A: 'top', B: 'top'});
  const [selDef, setSelDef] = useState(0);
  const [pool, setPool] = useState<'all' | 'top'>('all');
  const moveMon = (team: 'A' | 'B', from: number, to: number) => setS(p => {
    if (from === to) return p;
    const k = team === 'A' ? 'teamA' : 'teamB'; const t = [...p[k]];
    const [m] = t.splice(from, 1); t.splice(to, 0, m);
    return {...p, [k]: t};
  });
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
      onDrop: e => { e.preventDefault(); if (drag?.team === team) moveMon(team, drag.from, i); setDrag(null); },
    },
    over: drag?.team === team && drag.over === i && drag.from !== i,
    dragging: drag?.team === team && drag.from === i,
  });
  const range = (team: 'A' | 'B') => (view[team] === 'top' ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9]);
  const BenchTabs = ({team}: {team: 'A' | 'B'}) => <div className="seg small benchtabs">
    {(['top', 'bench'] as const).map(v => <button key={v} className={view[team] === v ? 'on' : ''} onClick={() => setView(p => ({...p, [team]: v}))}
      onDragOver={e => { if (drag?.team === team) { e.preventDefault(); if (view[team] !== v) setView(p => ({...p, [team]: v})); } }}
      onDrop={e => { e.preventDefault(); if (drag?.team === team) moveMon(team, drag.from, v === 'top' ? 5 : 9); setDrag(null); }}
      title="Drag a card's number onto this to move it here">{v === 'top' ? 'Top 6' : 'Bench 4'}</button>)}
  </div>;
  const setTeam = (isA: boolean, i: number, m: MonSet) => setS(p => {
    const k = isA ? 'teamA' : 'teamB'; const t = [...p[k]]; t[i] = m; return {...p, [k]: t};
  });
  const atkIsA = s.attackingA;

  const exportTeams = () => {
    const blob = new Blob([JSON.stringify({format: 'champions', teamA: s.teamA, teamB: s.teamB, field: s.field}, null, 2)], {type: 'application/json'});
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
  const pooled = pool === 'all' ? attackers : attackers.slice(0, 6);
  return <div className="app">
    <Datalists />
    <header className="top">
      <Brand />
      <label className="fmt">Format<select value="champions" disabled><option value="champions">Pokémon Champions (Lv 50, SP)</option></select></label>
      <button className="flip" onClick={() => setS(p => ({...p, attackingA: !p.attackingA}))}>⇄ Flip teams</button>
      <div className="spacer" />
      <button onClick={exportTeams}>Save teams</button>
      <button onClick={() => fileRef.current?.click()}>Load teams</button>
      <input ref={fileRef} type="file" accept=".json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importTeams(f); e.target.value = ''; }} />
      <button onClick={() => setS(p => ({...p, teamA: SAMPLE_A(), teamB: SAMPLE_B(), attackingA: true}))}>Sample teams</button>
      <button onClick={() => setS(p => ({...p, teamA: blankTeam(), teamB: blankTeam(), attackingA: true}))}>Clear</button>
    </header>

    <section className="panel team atk">
      <h2>Attackers <span className="tag">Team {atkTeam}</span><BenchTabs team={atkTeam} /></h2>
      <div className="cards">{range(atkTeam).map(i => <AttackerCard key={atkTeam + i} idx={i} set={attackers[i]} onChange={v => setTeam(atkIsA, i, v)} drag={dragProps(atkTeam, i)} />)}</div>
    </section>
    <FieldPanel f={s.field} set={f => setS(p => ({...p, field: f}))} />
    <section className="panel team def">
      <h2>Defenders <span className="tag">Team {defTeam}</span><span className="muted small">Click a card to see its matchups</span><BenchTabs team={defTeam} /></h2>
      <div className="cards">{range(defTeam).map(i => <DefenderCard key={defTeam + i} idx={i} set={defenders[i]} onChange={v => setTeam(!atkIsA, i, v)} drag={dragProps(defTeam, i)}
        selected={i === selDef} onSelect={() => setSelDef(i)} />)}</div>
    </section>

    <div className="bottom">
    <section className="panel matchups">
      <DefenderView attackers={pooled} defenders={defenders} field={s.field} sel={selDef} setSel={setSelDef}
        extra={<div className="pool"><span className="muted">Moves from</span><div className="seg small">
          <button className={pool === 'all' ? 'on' : ''} onClick={() => setPool('all')}>All 10</button>
          <button className={pool === 'top' ? 'on' : ''} onClick={() => setPool('top')}>Top 6</button></div><Legend /></div>} />
    </section>
    <section className="panel tpanel">
      <h2>Team {atkTeam} types <span className="muted small">{pool === 'all' ? 'all 10' : 'top 6'}</span></h2>
      <TypeSummary team={pooled} />
    </section>
    </div>
  </div>;
}
