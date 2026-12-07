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
    <div className="flabel">Weather</div>
    <Seg value={f.weather} options={[['', 'None'], ['Sun', 'Sun'], ['Rain', 'Rain'], ['Sand', 'Sand'], ['Snow', 'Snow']]} set={v => u({weather: v})} />
    <div className="flabel">Terrain</div>
    <Seg value={f.terrain} options={[['', 'None'], ['Electric', 'Elec'], ['Grassy', 'Grass'], ['Psychic', 'Psy'], ['Misty', 'Misty']]} set={v => u({terrain: v})} />
    <div className="flabel">Whole field</div>
    <div className="togs"><Toggle on={f.gravity} set={v => u({gravity: v})}>Gravity</Toggle><Toggle on={f.magicRoom} set={v => u({magicRoom: v})}>Magic Room</Toggle>
      <Toggle on={f.wonderRoom} set={v => u({wonderRoom: v})}>Wonder Room</Toggle></div>
    <div className="flabel">Attacking side</div>
    <div className="togs"><Toggle on={f.crit} set={v => u({crit: v})}>Critical hit</Toggle><Toggle on={f.helpingHand} set={v => u({helpingHand: v})}>Helping Hand</Toggle></div>
    <label className="boost">Atk / SpA stage
      <select value={f.atkBoost} onChange={e => u({atkBoost: +e.target.value})}>{[-2, -1, 0, 1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n > 0 ? '+' + n : n}</option>)}</select></label>
    <div className="flabel">Defending side</div>
    <div className="togs"><Toggle on={f.reflect} set={v => u({reflect: v})}>Reflect</Toggle><Toggle on={f.lightScreen} set={v => u({lightScreen: v})}>Light Screen</Toggle>
      <Toggle on={f.auroraVeil} set={v => u({auroraVeil: v})}>Aurora Veil</Toggle><Toggle on={f.friendGuard} set={v => u({friendGuard: v})}>Friend Guard</Toggle>
      <Toggle on={f.stealthRock} set={v => u({stealthRock: v})}>Stealth Rock</Toggle></div>
    <div className="flabel">Spikes</div>
    <Seg value={f.spikes} options={[[0, '0'], [1, '1'], [2, '2'], [3, '3']]} set={v => u({spikes: v})} />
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
  const withDivider = (cards: React.ReactNode[]) => cards.flatMap((c, i) => i === 6 ? [<div key="div" className="divider"><span>Bench: 4 more below</span></div>, c] : [c]);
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

    <main className="top3">
      <section className="panel">
        <h2>Attackers <span className="tag">Team {atkIsA ? 'A' : 'B'}</span></h2>
        <div className="cards acards">{withDivider(attackers.map((m, i) => <AttackerCard key={(atkIsA ? 'A' : 'B') + i} idx={i} set={m} onChange={v => setTeam(atkIsA, i, v)} drag={dragProps(atkIsA ? 'A' : 'B', i)} />))}</div>
      </section>
      <FieldPanel f={s.field} set={f => setS(p => ({...p, field: f}))} />
      <section className="panel">
        <h2>Defenders <span className="tag">Team {atkIsA ? 'B' : 'A'}</span></h2>
        <div className="cards dcards">{withDivider(defenders.map((m, i) => <DefenderCard key={(atkIsA ? 'B' : 'A') + i} idx={i} set={m} onChange={v => setTeam(!atkIsA, i, v)} drag={dragProps(atkIsA ? 'B' : 'A', i)} />))}</div>
      </section>
    </main>

    <section className="panel wide">
      <h2>Matchups by defender <span className="muted small">Top 20 moves from the whole attacking team, against 8 bulk spreads from frail to bulky</span></h2>
      <Legend />
      <DefenderView attackers={attackers} defenders={defenders} field={s.field} />
    </section>

    <section className="panel wide">
      <h2>Attacking team type summary <span className="tag">Team {atkIsA ? 'A' : 'B'}</span></h2>
      <TypeSummary team={attackers} />
    </section>
    <footer>Kurt's Calculator. Damage math: Smogon damage calc (Champions mode). Sprites, accuracy and descriptions: PokeAPI.</footer>
  </div>;
}
