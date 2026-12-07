import React, {useMemo} from 'react';
import {MonSet, FieldState, calcCell, CellResult, getMove, getSpecies, SPREADS, koText} from './engine';
import {TypeChip} from './components';

export type CellStyle = 'bar' | 'split' | 'hits';

// Smooth heat scale on fraction of HP (0 → 1.6+).
const STOPS: [number, number[]][] = [[0, [232, 240, 226]], [.2, [205, 232, 140]], [.34, [250, 226, 90]], [.5, [250, 165, 60]],
  [.75, [236, 85, 60]], [1, [190, 30, 45]], [1.6, [120, 30, 140]]];
export function heat(f: number) {
  if (f <= 0) return `rgb(${STOPS[0][1]})`;
  for (let i = 1; i < STOPS.length; i++) if (f <= STOPS[i][0]) {
    const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], t = (f - a) / (b - a);
    return `rgb(${ca.map((v, k) => Math.round(v + (cb[k] - v) * t))})`;
  }
  return `rgb(${STOPS[STOPS.length - 1][1]})`;
}
const ink = (f: number) => (f >= .9 ? '#fff' : '#111');
export const HEAT_GRADIENT = `linear-gradient(90deg,${[0, .2, .34, .5, .75, 1, 1.6].map(heat).join(',')})`;
const HIT_COLORS: [string, string][] = [['1 hit', '#7a1fa2'], ['2 hits', '#d93a32'], ['3 hits', '#f08c2c'], ['4-5 hits', '#f2cf3a'], ['6+ hits', '#a9d08e']];
const hitColor = (n: number) => n <= 1 ? HIT_COLORS[0][1] : n === 2 ? HIT_COLORS[1][1] : n === 3 ? HIT_COLORS[2][1] : n <= 5 ? HIT_COLORS[3][1] : HIT_COLORS[4][1];

const pct = (d: number, hp: number) => Math.round(d / hp * 1000) / 10;

function tooltip(c: CellResult, spreadLabel: string) {
  const f = c.frail, b = c.bulky;
  const hz = f.hazard || b.hazard ? `\nHazards on switch-in: ${f.hazard} / ${b.hazard} HP` : '';
  return `${c.desc}\n\nVs ${spreadLabel} SP ${c.stat === 'def' ? 'Def' : 'SpD'} (stat ${c.statValue})\nDamage per hit: ${f.min}-${f.max} HP${hz}\n` +
    `0 HP SP (${f.hp} HP): ${pct(f.min, f.hp)}-${pct(f.max, f.hp)}%, ${koText(f.ko)}\n` +
    `32 HP SP (${b.hp} HP): ${pct(b.min, b.hp)}-${pct(b.max, b.hp)}%, ${koText(b.ko)}`;
}

function Cell({c, spread, style}: {c: CellResult | null; spread: string; style: CellStyle}) {
  if (!c) return <td className="c none" />;
  if (c.frail.max <= 0) return <td className="c none" title={c.desc}>immune</td>;
  const t = tooltip(c, spread);
  const f = c.frail, b = c.bulky;
  if (style === 'split') {
    return <td className="c split" title={t}>{[f, b].map((x, i) => {
      const lo = x.min / (x.hp - x.hazard), hi = x.max / (x.hp - x.hazard), m = (lo + hi) / 2;
      return <div key={i} style={{background: heat(m), color: ink(m)}}>{Math.round(lo * 100)}-{Math.round(hi * 100)}%</div>;
    })}</td>;
  }
  if (style === 'hits') {
    const k = b.ko!;
    return <td className="c" style={{background: hitColor(k.n), color: k.n <= 2 ? '#fff' : '#111'}} title={t}>
      <span className="big">{k.n > 12 ? '12+' : k.n}</span><small>{k.p >= 1 ? 'always' : Math.round(k.p * 100) + '%'}</small></td>;
  }
  const lo = Math.min(1, b.min / (b.hp - b.hazard)), hi = Math.min(1, f.max / (f.hp - f.hazard)), mid = (lo + hi) / 2;
  return <td className="c" style={{background: heat(mid), color: ink(mid)}} title={t}>
    <div className="dmg">{f.min}-{f.max}</div>
    <div className="bar"><i style={{width: lo * 100 + '%', background: 'rgba(0,0,0,.55)'}} />
      <i style={{left: lo * 100 + '%', width: (hi - lo) * 100 + '%', background: 'rgba(0,0,0,.25)'}} />
      <u style={{left: '33.3%'}} /><u style={{left: '50%'}} /></div>
  </td>;
}

export function Legend({style}: {style: CellStyle}) {
  if (style === 'hits') return <div className="legend">Hits to KO vs 32 HP SP: {HIT_COLORS.map(([l, c]) =>
    <span key={l}><i className="sw" style={{background: c}} />{l}</span>)}<span className="muted">Small text is the chance to KO in that many hits.</span></div>;
  return <div className="legend"><span className="grad" style={{background: HEAT_GRADIENT}} /><span>0% to 100%+ of HP</span>
    {style === 'bar' && <span className="muted">Text is damage in HP points. Dark bar is guaranteed vs 32 HP SP, light bar reaches the high roll vs 0 HP SP. Ticks at 1/3 and 1/2 HP.</span>}
    {style === 'split' && <span className="muted">Top half is 0 HP SP, bottom half is 32 HP SP.</span>}
    <span className="muted">Hover any cell for the full breakdown.</span></div>;
}

export function MatchupGrid({attackers, defenders, field, style}: {attackers: MonSet[]; defenders: MonSet[]; field: FieldState; style: CellStyle}) {
  const defs = defenders.map((d, i) => ({d, i})).filter(x => getSpecies(x.d.species));
  const rows = useMemo(() => {
    const out: {a: MonSet; ai: number; move: string; cells: (CellResult | null)[][]}[] = [];
    attackers.forEach((a, ai) => {
      if (!getSpecies(a.species)) return;
      a.moves.forEach(m => {
        if (!m || (getMove(m)?.category || 'Status') === 'Status') return;
        out.push({a, ai, move: m, cells: defs.map(({d}) => SPREADS.map((_, si) => calcCell(a, d, m, field, si)))});
      });
    });
    return out;
  }, [attackers, defenders, field]);
  if (!rows.length || !defs.length) return <div className="emptygrid">Add attackers with moves and at least one defender to fill the grid.</div>;
  let lastAi = -1;
  return <div className="scroll gridwrap"><table className="grid">
    <thead>
      <tr><th className="corner" rowSpan={2}>Attacker / move</th>{defs.map(({d, i}) => <th key={i} colSpan={4} className="dn">
        <span className="dslot">{i + 1}</span>{d.species}<div>{getSpecies(d.species)!.types.map(t => <TypeChip key={t} t={t} small />)}</div></th>)}</tr>
      <tr>{defs.map(({i}) => SPREADS.map(s => <th key={i + s.label} className="sp">{s.label}</th>))}</tr>
    </thead>
    <tbody>{rows.map((r, ri) => {
      const first = r.ai !== lastAi; lastAi = r.ai;
      const mv = getMove(r.move)!;
      return <tr key={ri} className={first ? 'first' : ''}>
        <td className="lab"><span className="who">{first ? r.a.species : ''}</span><span className="mvn">{r.move}</span>
          <TypeChip t={mv.type} small /><span className={'cat ' + (mv.category || 'Status').toLowerCase()}>{(mv.category || "Status") === 'Physical' ? 'P' : (mv.category || "Status") === 'Special' ? 'S' : '–'}</span></td>
        {r.cells.map((cs, di) => cs.map((c, si) => <Cell key={di + '-' + si} c={c} spread={SPREADS[si].label} style={style} />))}
      </tr>;
    })}</tbody>
  </table></div>;
}
