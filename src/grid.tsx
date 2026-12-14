import React, {useEffect, useMemo, useState} from 'react';
import type {StatID} from '../vendor/smogon-calc/entry';
import {finalSpeed, fullBulk, Bulk, MonSet, FieldState, getMove, getSpecies, defenderProfiles, MODE, monStat, levelOf, battleSpeed, withItemSpeed, itemSpeedMod, calcMoveVsDefender, MoveVsDef, Hit, koText, statValue, staged, stageOf,
  STATS, STAT_LABEL, SPREADS, NATURES, weaknessLists} from './engine';
import {TypeChip, StatCell} from './components';
import {fetchBuilds, spreadUsage, topColumns, SpreadUsage} from './meta';
import {useSprite} from './pokeapi';

export const TOP_N = 20;

// Cell colors by KO class, strongest to weakest, each with a gentle gradient inside its class (by the chance of
// the KO, or by % of HP for guaranteed ones), so the grid reads as one spectrum:
// black = OHKO even through +2 Def/SpD, deep purple = through +1, purple = guaranteed OHKO, red = chance to OHKO,
// orange = guaranteed 2HKO, gold = chance to 2HKO, yellow = guaranteed 3HKO, pale yellow = chance to 3HKO,
// teal = guaranteed 4HKO, pale teal = chance to 4HKO, white = 5HKO or worse. The 4HKO teals are on the blue side of
// green so that they stay apart from the yellows for red-green colorblind eyes, and lightness climbs steadily.
type RGB = [number, number, number];
export const KO_CLASSES: {key: string; label: string; from: RGB; to: RGB; dark?: boolean}[] = [
  {key: 'b2', label: 'OHKO even through +2 Def/SpD', from: [52, 40, 62], to: [16, 12, 20], dark: true},
  {key: 'b1', label: 'OHKO even through +1 Def/SpD', from: [84, 30, 120], to: [64, 18, 98], dark: true},
  {key: 'o', label: 'Guaranteed OHKO', from: [150, 72, 196], to: [122, 44, 176], dark: true},
  {key: 'oc', label: 'Chance to OHKO', from: [236, 104, 92], to: [200, 36, 44], dark: true},
  {key: 't', label: 'Guaranteed 2HKO', from: [252, 170, 92], to: [244, 120, 48]},
  {key: 'tc', label: 'Chance to 2HKO', from: [252, 206, 96], to: [248, 188, 52]},
  {key: 'h', label: 'Guaranteed 3HKO', from: [255, 228, 96], to: [250, 214, 56]},
  {key: 'hc', label: 'Chance to 3HKO', from: [244, 246, 186], to: [232, 240, 160]},
  {key: 'f', label: 'Guaranteed 4HKO', from: [118, 200, 196], to: [76, 176, 184]},
  {key: 'fc', label: 'Chance to 4HKO', from: [206, 238, 238], to: [182, 226, 230]},
  {key: 'w', label: '5HKO or worse', from: [255, 255, 255], to: [248, 248, 246]},
];
const mix = (a: RGB, b: RGB, t: number) => `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * Math.max(0, Math.min(1, t))))})`;
/** The KO class of a hit, and how far along inside it (0..1). */
export function koClass(h: Hit): {i: number; t: number} {
  const k = h.ko, mid = (h.minPct + h.maxPct) / 2;
  if (!k || k.n > 4) return {i: 10, t: mid / 20};
  const sure = k.p >= 1;
  if (k.n <= 1) return sure ? {i: h.boostKO === 2 ? 0 : h.boostKO === 1 ? 1 : 2, t: (h.minPct - 100) / 100} : {i: 3, t: k.p};
  if (k.n === 2) return sure ? {i: 4, t: (h.minPct - 50) / 50} : {i: 5, t: k.p};
  if (k.n === 3) return sure ? {i: 6, t: (h.minPct - 33.4) / 16.6} : {i: 7, t: k.p};
  return sure ? {i: 8, t: (h.minPct - 25) / 8.4} : {i: 9, t: k.p};
}
const mid = (c: {from: RGB; to: RGB}): RGB => c.from.map((v, k) => (v + c.to[k]) / 2) as RGB;
/** The "chance to" classes (red, yellow, pale green) blend toward their neighbours: a low chance leans toward the
 *  class below (red toward orange), a high chance toward the class above (red toward purple). 50% is the class's own color. */
const CHANCE = new Set([3, 5, 7, 9]);
const LEAN = 0.85;
export function koColor(h: Hit) {
  const {i, t} = koClass(h), c = KO_CLASSES[i];
  if (CHANCE.has(i)) {
    // Five steps, one per 20% of chance (0-19, 20-39, 40-59, 60-79, 80-99), each a clearly different shade.
    const own = mid(c), p = (Math.min(4, Math.floor(Math.max(0, Math.min(1, t)) * 5)) + 0.5) / 5;
    // Chance to 3HKO leans less toward the 4HKO teal, so its lowest step stays in its own yellow-green family.
    const down = i === 7 ? 0.4 : LEAN;
    const bg = p < 0.5 ? mix(own, mid(KO_CLASSES[i + 1]), (0.5 - p) * 2 * down) : mix(own, mid(KO_CLASSES[i - 1]), (p - 0.5) * 2 * LEAN);
    // Text: white on the dark end (chance to OHKO, red to purple), dark ink elsewhere.
    const dark = i === 3 && p >= 0.3;
    return {background: bg, color: dark ? '#fff' : '#111'};
  }
  return {background: mix(c.from, c.to, t), color: c.dark ? '#fff' : '#111'};
}

const plusNature = (k: StatID) => NATURES.find(n => n.plus === k && n.minus !== k)!.name;
const r1 = (x: number) => Math.round(x);

// Damage shown in the grid cells as HP numbers or % of the defender's HP. Saved, and shared with the legend.
const PCT_KEY = 'kurt-grid-pct';
export function useGridPct(): [boolean, (v: boolean) => void] {
  const [pct, setPct] = useState(() => localStorage.getItem(PCT_KEY) === '1');
  useEffect(() => { const f = () => setPct(localStorage.getItem(PCT_KEY) === '1'); window.addEventListener('kurt-grid-pct', f); return () => window.removeEventListener('kurt-grid-pct', f); }, []);
  return [pct, v => { localStorage.setItem(PCT_KEY, v ? '1' : '0'); window.dispatchEvent(new Event('kurt-grid-pct')); }];
}
// Purple outlines on the most used spreads' cells (Champions). Saved; the header shares stay either way.
const RING_KEY = 'kurt-grid-rings';
function useRings(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => localStorage.getItem(RING_KEY) !== '0');
  return [on, v => { localStorage.setItem(RING_KEY, v ? '1' : '0'); setOn(v); }];
}
const pctText = (x: number) => (x >= 100 ? Math.round(x) : x.toFixed(1));

function Cell({h, label, stat, pct, common}: {h: Hit; label: string; stat: string; pct?: boolean; common?: number}) {
  const k = h.ko!;
  const n = k.n;
  const tip = `${label} (${h.hp} HP, ${h.statValue} ${stat})\nDamage ${h.min}-${h.max} HP = ${h.minPct.toFixed(1)}-${h.maxPct.toFixed(1)}%` +
    (h.later ? `\nThat's the first hit, halved by the berry. Later hits: ${h.later.min}-${h.later.max} HP = ${h.later.minPct.toFixed(1)}-${h.later.maxPct.toFixed(1)}%` : '') +
    (h.hazard ? `\nAfter ${h.hazard} hazard damage on switch-in` : '') + `\n${koText(k)}`;
  return <td className={'c' + (common != null ? ' common' : '')} style={koColor(h)} title={tip + (h.boostKO ? `\nStill a guaranteed OHKO through +${h.boostKO} ${stat}` : '') +
    (common != null ? `\nOne of the 3 most used spreads against ${stat === 'Def' ? 'physical' : 'special'} hits: about ${common.toFixed(0)}% of players (Pikalytics)` : '')}>
    <b>{n > 12 ? '12+' : n}</b>{k.p < 1 && <sup>{k.p < 0.01 ? '<1' : Math.min(99, Math.round(k.p * 100))}%</sup>}
    <span className="hp">{pct ? `${pctText(h.minPct)}-${pctText(h.maxPct)}%` : `${h.min}-${h.max}`}{h.later && <i className="berry" title="First hit, halved by the resist berry">*</i>}</span>
  </td>;
}

function MiniSprite({species}: {species: string}) {
  const src = useSprite(species);
  return <span className="msprite">{src ? <img src={src} alt="" /> : species[0]}</span>;
}

function DefenderHeader({d}: {d: MonSet}) {
  const s = getSpecies(d.species)!;
  const w = weaknessLists(d);
  return <div className="dhead">
    <div className="dtitle"><MiniSprite species={d.species} /><div><div className="dname">{d.species}</div>
      <div className="types">{s.types.map(t => <TypeChip key={t} t={t} small />)}</div>
      <div className="muted small">{d.ability}{d.item ? ` @ ${d.item}` : ''}</div></div></div>
    <table className="stats ranges">
      <thead><tr><th></th><th>Base</th>{SPREADS.map(sp => <th key={sp.label}>{sp.label}</th>)}</tr></thead>
      <tbody>{STATS.map(k => <tr key={k} className={['hp', 'def', 'spd', 'spe'].includes(k) ? 'key' : ''}><td>{STAT_LABEL[k]}</td><td className="muted">{s.baseStats[k]}</td>
        {SPREADS.map(sp => k === 'hp' ? <td key={sp.label} className="final">{sp.plus ? '' : statValue(s.baseStats.hp, 'hp', sp.sp, '')}</td>
          : <StatCell key={sp.label} set={d} k={k} v={statValue(s.baseStats[k], k, sp.sp, sp.plus ? plusNature(k) : 'Hardy')} side="def" />)}</tr>)}</tbody>
    </table>
    <div className="wri v">
      <div><b>Weak</b>{w.weak.map(t => <TypeChip key={t} t={t} small />)}</div>
      <div><b>Resist</b>{w.resist.map(t => <TypeChip key={t} t={t} small />)}</div>
      <div><b>Immune</b>{w.immune.map(t => <TypeChip key={t} t={t} small />)}</div>
    </div>
  </div>;
}

function SpeedTag({a, d, field, exact, common}: {a: MonSet; d: MonSet; field: FieldState; exact?: boolean; common?: [number, number]}) {
  // Green = the attacker moves first. Under Trick Room the slower Pokémon moves first, so the colors swap.
  const tr = !!field.trickRoom, flip = (c: string) => (!tr || c === 'tie' ? c : c.replace(/fast|slow/g, m => (m === 'fast' ? 'slow' : 'fast')));
  const trNote = tr ? ' Trick Room: the slower Pokémon moves first.' : '';
  if (MODE === 'classic' || exact) {
    const sa = battleSpeed(a, field, 'atk'), sd = battleSpeed(d, field, 'def');
    const cls = flip(sa > sd ? 'fast' : sa < sd ? 'slow' : 'tie');
    return <span className={'spe ' + cls} title={`${a.species} Speed ${sa} vs ${d.species} Speed ${sd}${sa === sd ? ' (speed tie)' : ''}.${trNote}`}>{sa}</span>;
  }
  const as = getSpecies(a.species)!, ds = getSpecies(d.species)!;
  const spe = finalSpeed(staged(statValue(as.baseStats.spe, 'spe', a.sp.spe, a.nature), a.boosts?.spe), a, field, 'atk');
  const lo = finalSpeed(staged(statValue(ds.baseStats.spe, 'spe', 0, 'Hardy'), d.boosts?.spe), d, field, 'def'),
    hi = finalSpeed(staged(statValue(ds.baseStats.spe, 'spe', 32, 'Timid'), d.boosts?.spe), d, field, 'def');
  const note = [a, d].filter(x => itemSpeedMod(x) !== 1).map(x => ` ${x.species}'s ${x.item} counted.`).join('');
  if (common) {
    // With Pikalytics' Common Speed: yellow inside it, light green/red outside it, strong green/red past every possible spread.
    const [cl, ch] = common, min = Math.min(lo, cl), max = Math.max(hi, ch);
    const cls = flip(spe > max ? 'fast fast2' : spe > ch ? 'fast' : spe < min ? 'slow slow2' : spe < cl ? 'slow' : 'tie');
    const t = spe > max ? 'Outspeeds every spread' : spe > ch ? `Outspeeds its common Speed (${cl === ch ? cl : `${cl}-${ch}`}), but not every spread` : spe < min ? 'Slower than every spread'
      : spe < cl ? `Slower than its common Speed (${cl === ch ? cl : `${cl}-${ch}`}), but not every spread` : `Inside its common Speed (${cl === ch ? cl : `${cl}-${ch}`}): could go either way`;
    return <span className={'spe ' + cls} title={`${a.species} Speed ${spe}. ${d.species} Speed ${min}-${max}. ${t}.${note}${trNote}`}>{spe}</span>;
  }
  const cls = flip(spe > hi ? 'fast' : spe < lo ? 'slow' : 'tie');
  const t = spe > hi ? 'Outspeeds every spread' : spe < lo ? 'Slower than every spread' : `Depends on spread (${lo}-${hi})`;
  return <span className={'spe ' + cls} title={`${a.species} Speed ${spe}. ${d.species} Speed ${lo}-${hi}. ${t}.${note}${trNote}`}>{spe}</span>;
}

export function DefenderView({attackers, defenders, field, sel, setSel, extra, exact = false}: {attackers: MonSet[]; defenders: MonSet[]; field: FieldState;
  sel: number; setSel: (i: number) => void; extra?: React.ReactNode; exact?: boolean}) {
  const defs = defenders.map((d, i) => ({d, i})).filter(x => getSpecies(x.d.species));
  const [pct, setPct] = useGridPct();
  const [rings, setRings] = useRings();
  const k0 = Math.max(0, defs.findIndex(x => x.i === sel));
  const cur = defs[k0];
  const bulks = useMemo(() => (cur ? defenderProfiles(cur.d, exact) : []), [MODE === 'classic' || exact ? cur?.d : cur?.d.species, exact]);
  // Spread ranges (Champions): the 3 columns players use most for this defender, per Pikalytics, for physical (Def)
  // and special (SpD) hits. Loaded once per Pokémon in the desktop app.
  const [usage, setUsage] = useState<{species: string; def: [string, number][]; spd: [string, number][]; u: SpreadUsage} | null>(null);
  const spSpecies = MODE === 'champions' && !exact ? cur?.d.species : undefined;
  useEffect(() => {
    if (!spSpecies) return;
    let live = true;
    fetchBuilds(spSpecies).then(b => {
      const u = b && spreadUsage(b, spSpecies);
      if (live) setUsage(u ? {species: spSpecies, def: topColumns(u.def), spd: topColumns(u.spd), u} : null);
    });
    return () => { live = false; };
  }, [spSpecies]);
  const common = usage && usage.species === spSpecies ? usage : null;
  const commonPct = (stat: 'def' | 'spd', label: string) => common?.[stat].find(e => e[0] === label)?.[1];
  // Common spreads that sit between the columns get an exact column of their own, at the right.
  const cols: Bulk[] = useMemo(() => !common || !cur ? bulks
    : [...bulks, ...common.u.odd.map(o => fullBulk(cur.d, o.sp, o.nature, `#${o.rank}`)).filter((b): b is Bulk => !!b)], [bulks, common, cur?.d.species]);
  const oddPct = (label: string) => common?.u.odd.find(o => `#${o.rank}` === label);
  const {rows, skipped} = useMemo(() => {
    if (!cur) return {rows: [], skipped: 0};
    const all: {a: MonSet; move: string; r: MoveVsDef}[] = [];
    let skipped = 0;
    for (const a of attackers) {
      if (!getSpecies(a.species)) continue;
      for (const m of a.moves) {
        if (!m) continue;
        const r = calcMoveVsDefender(a, cur.d, m, field, cols);
        if (!r || r.immune) { skipped++; continue; }
        all.push({a, move: m, r});
      }
    }
    all.sort((x, y) => y.r.avgPct - x.r.avgPct);
    return {rows: all, skipped};
  }, [attackers, cur?.d, field, cols]);
  // "All": every defender side by side, each with the attackers' moves ranked against it (exact sets only).
  const canAll = MODE === 'classic' || exact;
  const [allView, setAllView] = useState(false);
  const [allTen, setAllTen] = useState(() => localStorage.getItem('kurt-all-ten') === '1');
  const setTen = (v: boolean) => { localStorage.setItem('kurt-all-ten', v ? '1' : '0'); setAllTen(v); };
  const showAll = canAll && allView && defs.length > 1;
  const overview = useMemo(() => !showAll ? [] : defs.filter(x => allTen || x.i < 6).map(({d, i}) => {
    const prof = defenderProfiles(d, true);
    const list: {a: MonSet; move: string; h: Hit; r: MoveVsDef}[] = [];
    for (const a of attackers) {
      if (!getSpecies(a.species)) continue;
      for (const m of a.moves) {
        if (!m) continue;
        const r = calcMoveVsDefender(a, d, m, field, prof);
        if (r && !r.immune) list.push({a, move: m, h: r.hits[0], r});
      }
    }
    list.sort((x, y) => y.h.maxPct + y.h.minPct - x.h.maxPct - x.h.minPct);
    return {d, i, prof, list};
  }), [showAll, allTen, attackers, defenders, field]);
  const itemNote = [...new Set(rows.map(x => x.r.itemNote).filter(Boolean))][0]
    ?.replace(/ counted$/, ' counted in KOs').replace(/: first hit only$/, ' counted on the first hit');

  if (!cur) return <div className="emptygrid">Add at least one defender.</div>;
  const ds = getSpecies(cur.d.species)!;
  const classic = MODE === 'classic' || exact; // one exact set (classic games, or Champions "Exact sets")
  const st = (k: 'def' | 'spd' | 'spe', v: number) => staged(v, stageOf(cur.d, k));
  const sc = (k: 'def' | 'spd' | 'spe') => { const n = stageOf(cur.d, k); return n ? `staged ${n > 0 ? 'up' : 'down'}` : undefined; };
  const sn = (k: 'def' | 'spd' | 'spe') => { const n = stageOf(cur.d, k); return n ? ` (${n > 0 ? '+' : ''}${n})` : ''; };
  const spe = [finalSpeed(st('spe', statValue(ds.baseStats.spe, 'spe', 0, 'Hardy')), cur.d, field, 'def'), finalSpeed(st('spe', statValue(ds.baseStats.spe, 'spe', 32, 'Timid')), cur.d, field, 'def')];
  // Common Speed: Pikalytics' level 50 Speed stats with this defender's item, ability, Speed stage and field (Tailwind, weather, paralysis) applied.
  const speMap = new Map<number, number>();
  for (const [v, p] of common?.u.spe || []) { const f = finalSpeed(st('spe', v), cur.d, field, 'def'); speMap.set(f, (speMap.get(f) || 0) + p); }
  const topSpe = [...speMap].sort((a, b) => b[1] - a[1]).slice(0, 3).filter(e => e[1] >= 1);
  const speLo = Math.min(...topSpe.map(e => e[0])), speHi = Math.max(...topSpe.map(e => e[0]));
  const rng = (k: 'def' | 'spd') => { const v = bulks.map(b => st(k, b[k])); return `${Math.min(...v)}-${Math.max(...v)}`; };
  return <div className="dview">
    <div className="dtabs" role="tablist" onKeyDown={e => {
      if (e.key === 'ArrowRight') setSel(defs[(k0 + 1) % defs.length].i);
      if (e.key === 'ArrowLeft') setSel(defs[(k0 - 1 + defs.length) % defs.length].i);
    }}>
      {canAll && defs.length > 1 && <button role="tab" aria-selected={showAll} className={'alltab' + (showAll ? ' on' : '')} onClick={() => setAllView(true)}
        title="Every defender side by side, with the attackers' moves ranked against each one">All</button>}
      {defs.map(({d, i}) => <button key={i} role="tab" aria-selected={!showAll && i === cur.i} className={!showAll && i === cur.i ? 'on' : ''} onClick={() => { setAllView(false); setSel(i); }} title={d.species}>
        <MiniSprite species={d.species} /><span>{d.species}</span></button>)}
      <div className="unitsw" role="group" title="Show damage in the grid as HP or as % of the defender's HP">
        <button className={pct ? '' : 'on'} onClick={() => setPct(false)}>HP</button><button className={pct ? 'on' : ''} onClick={() => setPct(true)}>%</button></div>
      {common && !showAll && <button className={'ringsw' + (rings ? ' on' : '')} onClick={() => setRings(!rings)}
        title={`Common Spreads ${rings ? 'on' : 'off'}: outline the cells of the 3 most used spreads (Pikalytics). The usage shares in the column headers stay either way.`}>Common Spreads</button>}
    </div>
    {showAll ? <>
      <div className="dline"><b>All defenders</b><div className="seg small defpool" title="Defenders shown: the top 6, or the bench too">
        <button className={allTen ? '' : 'on'} onClick={() => setTen(false)}>Top 6 defenders</button><button className={allTen ? 'on' : ''} onClick={() => setTen(true)}>All 10</button></div>
        <span className="muted">moves ranked by damage against each one · first hit, no crit</span>{extra}</div>
      <div className="gscroll ovscroll"><div className="overview" style={{gridTemplateColumns: `repeat(${overview.length}, minmax(250px, 1fr))`}}>
        {overview.map(({d, i, prof, list}) => <div key={i} className="ovcol">
          <button className="ovhead" onClick={() => { setAllView(false); setSel(i); }} title={`Open ${d.species}'s full grid`}>
            <MiniSprite species={d.species} /><span className="ovname">{d.species}</span>
            <span className="ovstats">{prof[0]?.hp} HP · {staged(prof[0]?.def, stageOf(d, 'def'))}/{staged(prof[0]?.spd, stageOf(d, 'spd'))} · Spe {battleSpeed(d, field, 'def')}</span></button>
          {list.map(({a, move, h, r}, k) => { const n = h.ko?.n ?? 0; const mv = getMove(move)!;
            return <div key={k} className="ovrow" style={koColor(h)} title={`${r.desc}\n${h.min}-${h.max} HP = ${h.minPct.toFixed(1)}-${h.maxPct.toFixed(1)}%`}>
              <span className="rk">{k + 1}</span><MiniSprite species={a.species} />
              <span className="ln"><span className="nm">{a.species}</span><SpeedTag a={a} d={d} field={field} exact />
                <span className="dmg">{pct ? `${pctText(h.minPct)}-${pctText(h.maxPct)}%` : `${h.min}-${h.max}`}</span></span>
              <span className="ln"><TypeChip t={r.type || mv.type} small abbr /><span className={'cat ' + (mv.category || 'Status').toLowerCase()}>{r.stat === 'def' ? 'Def' : 'SpD'}</span><span className="mv">{move}</span>
                <span className="ko"><b>{n > 12 ? '12+' : n}</b>{h.ko && h.ko.p < 1 && <sup>{h.ko.p < 0.01 ? '<1' : Math.min(99, Math.round(h.ko.p * 100))}%</sup>}</span></span></div>; })}
          {!list.length && <div className="muted small">No damaging moves</div>}
        </div>)}
      </div></div>
    </> : <>
    <div className="dline"><b>{cur.d.species}</b>{ds.types.map(t => <TypeChip key={t} t={t} small />)}
      {classic ? <><span>Lv {levelOf(cur.d)}</span><span>HP {bulks[0]?.hp}</span><span className={sc('def')}>Def {st('def', bulks[0]?.def)}{sn('def')}</span><span className={sc('spd')}>SpD {st('spd', bulks[0]?.spd)}{sn('spd')}</span><span className={sc('spe')}>Spe {battleSpeed(cur.d, field, 'def')}{sn('spe')}</span></>
        : <><span>HP {bulks[0]?.hp}-{bulks[bulks.length - 1]?.hp}</span><span className={sc('def')}>Def {rng('def')}{sn('def')}</span>
      <span className={sc('spd')}>SpD {rng('spd')}{sn('spd')}</span><span className={sc('spe')}>Spe {spe[0]}-{spe[1]}{sn('spe')}</span></>}
      {skipped > 0 && <span className="muted" title="Status moves and moves it is immune to">{skipped} status / no-effect hidden</span>}
      {itemNote && <span className="itemnote" title="Hits to KO include this item's healing or first-hit resist, end-of-turn weather (sandstorm or hail chip, Rain Dish, Ice Body, Dry Skin) and the Grassy Terrain heal. Damage per hit is shown without it.">{itemNote}</span>}{extra}</div>
    {rows.length ? <div className="gscroll"><table className={'grid' + (classic ? ' exact' : '')}>
      <thead>
        <tr><th className="corner">{topSpe.length > 0 && <div className="cspe" title={`Most common Speed for ${cur.d.species} on Pikalytics, from its spreads and natures (level 50, with ${cur.d.item || 'no item'}, its ability, Speed stage and the field applied, like the attackers' Speed):\n${topSpe.map(([v, p]) => `${v} Spe: about ${p.toFixed(0)}% of players`).join('\n')}`}>
          Common Speed <b>{speLo === speHi ? speLo : `${speLo}-${speHi}`}</b> {topSpe.length > 1 && <span className="muted">{topSpe.map(([v, p]) => `${v} (${p.toFixed(0)}%)`).join(' · ')}</span>}</div>}
          {rows.length} damaging moves <span className="muted">· {classic ? 'exact stats' : 'frail → bulky'}</span></th>
          {cols.map(b => { const o = oddPct(b.label);
            if (o) return <th key={b.label} className="sp odd" title={`Pikalytics' #${o.rank} spread, about ${o.pct.toFixed(0)}% of players: ${Object.entries(o.sp).filter(e => e[1]).map(([k, v]) => `${v} ${STAT_LABEL[k as StatID]}`).join(' / ')}, with the most used nature (${o.nature}).\nIts bulk (HP x Def or SpD) is more than 5% from every grid column, so it gets its own exact column. In the purple shares it's counted in the closest column.\n${b.hp} HP, ${st('def', b.def)} Def, ${st('spd', b.spd)} SpD`}>
              #{o.rank} · {o.sp.hp || 0}/{o.sp.def || 0}/{o.sp.spd || 0}<div className="hpl">{b.hp} HP <i className="u">{o.pct.toFixed(0)}%</i></div>
              <div className="sl">Def {st('def', b.def)}</div><div className="sl">SpD {st('spd', b.spd)}</div></th>;
            const pd = commonPct('def', b.label), ps = commonPct('spd', b.label);
            const use = pd != null || ps != null ? `\nOn Pikalytics' ladder, spreads whose bulk (HP x Def or SpD, nature included) is closest to this column: about ${[pd != null ? `${pd.toFixed(0)}% for physical hits (HP and Def)` : '', ps != null ? `${ps.toFixed(0)}% for special hits (HP and SpD)` : ''].filter(Boolean).join(', ')} use this spread` : '';
            return <th key={b.label} className="sp" title={`${b.hp} HP, ${st('def', b.def)} Def, ${st('spd', b.spd)} SpD${use}`}>{b.label}<div className="hpl">{b.hp} HP</div>
              <div className="sl">Def {st('def', b.def)}{pd != null && <i className="u" title="Share of players whose physical bulk (HP x Def) is closest to this column">{pd.toFixed(0)}%</i>}</div>
              <div className="sl">SpD {st('spd', b.spd)}{ps != null && <i className="u" title="Share of players whose special bulk (HP x SpD) is closest to this column">{ps.toFixed(0)}%</i>}</div></th>; })}</tr>
      </thead>
      <tbody>{rows.map(({a, move, r}, ri) => {
        const mv = getMove(move)!;
        return <tr key={ri}>
          <td className="lab" title={r.desc}><span className="rank">{ri + 1}</span><MiniSprite species={a.species} />
            <span className="who">{a.species}</span><span className="mvn">{move}</span>
            <span title={r.type ? `${move} is ${r.type}-type here (normally ${mv.type})` : undefined}><TypeChip t={r.type || mv.type} small abbr /></span><span className={'cat ' + (mv.category || 'Status').toLowerCase()}>{r.stat === 'def' ? 'Def' : 'SpD'}</span>
            <SpeedTag a={a} d={cur.d} field={field} exact={exact} common={topSpe.length ? [speLo, speHi] : undefined} /></td>
          {r.hits.map((h, i) => <Cell key={i} h={h} label={cols[i].label} stat={r.stat === 'def' ? 'Def' : 'SpD'} pct={pct} common={rings ? oddPct(cols[i].label)?.pct ?? commonPct(r.stat, cols[i].label) : undefined} />)}
        </tr>;
      })}</tbody>
    </table></div> : <div className="emptygrid">None of the attackers' moves can damage {cur.d.species}.</div>}
    </>}
  </div>;
}

const KO_SHORT: Record<string, string> = {b2: '+2', b1: '+1', o: '1', oc: '1?', t: '2', tc: '2?', h: '3', hc: '3?', f: '4', fc: '4?', w: '5+'};
export function Legend() {
  const [pct] = useGridPct();
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const champ = MODE === 'champions';
  return <div className="guidewrap" ref={ref}>
    <button className={'guidebtn' + (open ? ' on' : '')} onClick={() => setOpen(!open)} title="What the grid's colors and numbers mean">Guide</button>
    {open && <div className="guide" role="dialog" aria-label="Grid guide"><button className="gclose" onClick={() => setOpen(false)} title="Close (Esc)">×</button>
      <section><h4>Hits to KO</h4>
        <div className="gko">{KO_CLASSES.map(c => <div key={c.key}><i style={{background: `linear-gradient(90deg, rgb(${c.from}), rgb(${c.to}))`, color: c.dark ? '#fff' : '#111'}}>{KO_SHORT[c.key]}</i>{c.label}</div>)}</div>
        <p>"Chance to" cells shade in 20% steps toward the next color, so a 90% 2HKO looks almost like a guaranteed one.</p></section>
      <section><h4>In each cell</h4><ul>
        <li><b>Big number:</b> hits to KO. A small % beside it is the chance, when it isn't guaranteed.</li>
        <li><b>Small numbers:</b> {pct ? 'damage per hit as % of HP (hover for HP)' : 'HP damage per hit (hover for %)'}. Switch with HP / % above the grid.</li>
        <li><b>*</b> a resist berry halves the first hit; hover for the later hits.</li>
        <li>Hits to KO count the defender's healing items, resist berries, sand or hail chip, and the Grassy Terrain heal.</li>
        {champ && <li><b>Purple outline</b> (Common Spreads switch): the 3 columns most players' spreads fall in, per Pikalytics. The purple % in each column header is that column's share, beside Def for physical hits and SpD for special.</li>}
      </ul></section>
      <section><h4>Speed badge</h4><div className="gspe">
        {champ && <div><i className="spe fast fast2">140</i>Faster than every possible spread</div>}
        <div><i className="spe fast">120</i>{champ ? 'Faster than its Common Speed' : 'Moves first'}</div>
        <div><i className="spe tie">100</i>{champ ? 'Inside its Common Speed (or, without Pikalytics data, depends on the spread)' : 'Depends on the spread, or a speed tie'}</div>
        <div><i className="spe slow">80</i>{champ ? 'Slower than its Common Speed' : 'Moves second'}</div>
        {champ && <div><i className="spe slow slow2">60</i>Slower than every possible spread</div>}
      </div><p>Trick Room swaps green and red. Items, abilities, stages and Tailwind are counted.</p></section>
    </div>}
  </div>;
}
