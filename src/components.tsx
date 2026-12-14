import React, {useEffect, useMemo, useState} from 'react';
import type {StatID} from '../vendor/smogon-calc/entry';
import {
  MonSet, STATS, STAT_LABEL, MAX_SP_STAT, MAX_SP_TOTAL, NATURES, natureLabel, getSpecies, getMove, statValue, weaknessLists,
  SPECIES_NAMES, ITEM_NAMES, ABILITY_NAMES, MOVE_NAMES, emptySet, emptySP, SPREADS, TYPES, effectiveness, MODE, monStat, levelOf, staged, stageOf, fieldSpeedMod, FieldState,
  MAX_EV_STAT, MAX_EV_TOTAL, SP, isGB, PACK, gen, landedMove, itemStatMod,
} from './engine';
import {usePokemon, useMoveInfo, useAbilityInfo, useSprite} from './pokeapi';
import {BuildsModal} from './builds';
import accuracyData from './data/accuracy.json';

export const TYPE_COLOR: Record<string, string> = {
  Normal: '#9a9a7a', Fire: '#e8642c', Water: '#4f7fe0', Electric: '#d9a900', Grass: '#4fa634', Ice: '#4dbdbd', Fighting: '#b8312a',
  Poison: '#9a3e9a', Ground: '#c29a3f', Flying: '#8f7ee6', Psychic: '#ec4b7c', Bug: '#8a9c17', Rock: '#a98f35', Ghost: '#6a5594',
  Dragon: '#6538f0', Dark: '#6b5647', Steel: '#8e8eab', Fairy: '#e07ea6', Stellar: '#40b5a5',
};
const ABBR: Record<string, string> = {Normal: 'NOR', Fire: 'FIR', Water: 'WAT', Electric: 'ELE', Grass: 'GRA', Ice: 'ICE', Fighting: 'FIG',
  Poison: 'POI', Ground: 'GRO', Flying: 'FLY', Psychic: 'PSY', Bug: 'BUG', Rock: 'ROC', Ghost: 'GHO', Dragon: 'DRA', Dark: 'DAR', Steel: 'STE', Fairy: 'FAI'};
export const TypeChip = ({t, small, abbr}: {t: string; small?: boolean; abbr?: boolean}) => {
  const [base, mod] = (t || '???').split(' ');
  const label = abbr ? (ABBR[base] || base) + (mod === '4x' ? '×4' : mod === '1/4' ? '¼' : '') : t;
  return <span className={'ty' + (small ? ' sm' : '') + (abbr ? ' ab' : '') + (mod ? ' strong' : '')} title={t} style={{background: TYPE_COLOR[base] || '#888'}}>{label}</span>;
};

export function Datalists() {
  return <>
    <datalist id="dl-species">{SPECIES_NAMES.map(n => <option key={n} value={n} />)}</datalist>
    <datalist id="dl-items">{ITEM_NAMES.map(n => <option key={n} value={n} />)}</datalist>
    <datalist id="dl-abilities">{ABILITY_NAMES.map(n => <option key={n} value={n} />)}</datalist>
  </>;
}

/** Text input that only commits values found in `valid` (case-insensitive). */
function PickInput({value, onChange, list, valid, placeholder, className}: {
  value: string; onChange: (v: string) => void; list: string; valid: string[]; placeholder?: string; className?: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = (t: string) => {
    if (!t.trim()) { onChange(''); return; }
    const hit = valid.find(v => v.toLowerCase() === t.trim().toLowerCase());
    if (hit) onChange(hit); else setText(value);
  };
  return <input className={className} list={list} value={text} placeholder={placeholder}
    onChange={e => { setText(e.target.value); const hit = valid.find(v => v === e.target.value); if (hit) onChange(hit); }}
    onBlur={e => commit(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}

function Sprite({species, onClick}: {species: string; onClick?: () => void}) {
  const src = useSprite(species);
  if (onClick) return <button type="button" className="sprite builds" onClick={onClick} title={`Pikalytics builds for ${species}: item, ability, moves, nature and stat points`}>
    {src ? <img src={src} alt="" /> : <span>{species[0]}</span>}<i>▾</i></button>;
  return <div className="sprite">{src ? <img src={src} alt="" /> : <span>{species ? species[0] : '?'}</span>}</div>;
}

export interface DragProps { handle: React.HTMLAttributes<HTMLSpanElement> & {draggable: boolean}; card: React.HTMLAttributes<HTMLDivElement>; over: boolean; dragging: boolean;
  /** Clear mode: the card is covered by a mask that picks it for clearing. */
  picking?: boolean; picked?: boolean; onPick?: () => void }
function PickMask({drag}: {drag?: DragProps}) {
  if (!drag?.picking) return null;
  return <div className={'pickmask' + (drag.picked ? ' on' : '')} title={drag.picked ? 'Picked to clear: click to unpick' : 'Click to pick this card to clear'}
    onClick={e => { e.stopPropagation(); drag.onPick?.(); }}><span>{drag.picked ? '✓' : ''}</span></div>;
}

function SpeciesHeader({set, onChange, idx, drag, children, onSprite}: {set: MonSet; onChange: (s: MonSet) => void; idx: number; drag?: DragProps; children?: React.ReactNode; onSprite?: () => void}) {
  const sp = getSpecies(set.species);
  const setSpecies = (name: string) => {
    if (name === set.species) return;
    const s = getSpecies(name);
    onChange({...emptySet(), species: name, nature: set.nature, sp: set.sp, item: set.item, level: set.level, evs: set.evs, ivs: set.ivs,
      ability: s ? (s.abilities as any)?.[0] || '' : '', moves: ['', '', '', '']});
  };
  return <div className="mhead">
    <span className="slot" title="Drag to reorder" {...(drag?.handle || {})}>{idx + 1}</span>
    <Sprite species={set.species} onClick={sp ? onSprite : undefined} />
    <PickInput className="species" value={set.species} onChange={setSpecies} list="dl-species" valid={SPECIES_NAMES} placeholder="Choose a Pokémon" />
    <div className="types">{sp?.types.map(t => <TypeChip key={t} t={t} small abbr />)}</div>
    {children}
  </div>;
}

/** Abilities this Pokémon can have: PokeAPI's list, plus Smogon's Champions data, plus whatever is already set. */
function useAbilities(set: MonSet) {
  const info = usePokemon(set.species);
  const sp = getSpecies(set.species);
  const own = sp ? Object.values((sp.abilities || {}) as any) as string[] : [];
  return [...new Set([...(info?.abilities || []), ...own, set.ability].filter(Boolean))];
}

function AbilityItem({set, onChange, burn, nature}: {set: MonSet; onChange: (s: MonSet) => void; burn?: boolean; nature?: boolean}) {
  const abilities = useAbilities(set);
  const abInfo = useAbilityInfo(set.ability);
  return <div className="arow">
    {nature && !isGB() && <select className="sm nature" title="Nature" value={set.nature} onChange={e => onChange({...set, nature: e.target.value})}>
      {NATURES.map(n => <option key={n.name} value={n.name}>{NATURE_SHORT(n.name)}</option>)}
    </select>}
    {!isGB() && <select className="sm" title={set.ability ? `${set.ability}${abInfo?.desc ? `: ${abInfo.desc}` : ''}${abInfo?.effect ? `\n${abInfo.effect}` : ''}` : 'Ability'} value={set.ability} onChange={e => onChange({...set, ability: e.target.value})}>
      <option value="">No ability</option>
      {abilities.map(a => <option key={a}>{a}</option>)}
    </select>}
    <PickInput className="sm item" value={set.item} onChange={v => onChange({...set, item: v})} list="dl-items" valid={ITEM_NAMES} placeholder="No item" />
    {burn && <label className="chk" title="Burned: halves physical damage"><input type="checkbox" checked={set.status === 'brn'} onChange={e => onChange({...set, status: e.target.checked ? 'brn' : ''})} />B</label>}
  </div>;
}

/** In-battle stat stages, -6 to +6, one per stat (HP has none). Set on the Pokémon itself, so each one keeps its own. */
const STAGE_STATS: StatID[] = ['atk', 'def', 'spa', 'spd', 'spe'];
function Stages({set, onChange}: {set: MonSet; onChange: (s: MonSet) => void}) {
  const b = set.boosts || {};
  const put = (k: StatID, v: number) => { const nb = {...b, [k]: v}; if (!v) delete nb[k]; onChange({...set, boosts: Object.keys(nb).length ? nb : undefined}); };
  return <div className="stages" title="Stat stages in battle (Swords Dance +2, Intimidate -1, ...)">
    {STAGE_STATS.map(k => { const v = b[k] || 0;
      return <label key={k} className={v > 0 ? 'up' : v < 0 ? 'down' : ''}>{STAT_LABEL[k]}<select value={v} onChange={e => put(k, +e.target.value)}>
        {[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map(n => <option key={n} value={n}>{n > 0 ? '+' + n : n}</option>)}</select></label>; })}
    {Object.keys(b).length > 0 && <button className="sreset" title="Clear stages" onClick={() => onChange({...set, boosts: undefined})}>×</button>}
  </div>;
}

/** The ± button in a stat table's corner: opens the stages panel over the bottom of the card. */
function StageBtn({set, open, setOpen}: {set: MonSet; open: boolean; setOpen: (o: boolean) => void}) {
  const n = STAGE_STATS.filter(k => set.boosts?.[k]).length;
  return <button className={'stgbtn' + (n ? ' on' : '') + (open ? ' open' : '')} title={n ? `${n} stat stage${n > 1 ? 's' : ''} set. Click to change.` : 'Stat stages (Swords Dance +2, Intimidate -1, ...)'}
    onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); setOpen(!open); }}>±</button>;
}
function StagePop({set, onChange, setOpen}: {set: MonSet; onChange: (s: MonSet) => void; setOpen: (o: boolean) => void}) {
  const ref = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (ref.current?.contains(t)) return;
      if (t.closest?.('.stgbtn') && ref.current?.parentElement?.contains(t)) return; // its own ± button toggles it
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down, true); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key); };
  }, []);
  return <div className="stgpop" ref={ref} onClick={e => e.stopPropagation()}>
    <Stages set={set} onChange={onChange} /><button className="sdone" onClick={() => setOpen(false)}>Done</button></div>;
}



/** Smallest box width (in card px) that fits a label plus these chips in `lines` rows, packing left to right. */
function boxWidth(ts: string[], lines: number) {
  const items = [10, ...ts.map(t => (t.includes(' ') ? 37 : 27))]; // label, then chips (×4 / ¼ chips are wider)
  const fits = (w: number) => { let rows = 1, x = 0; for (const it of items) { if (x && x + 2 + it > w) { rows++; x = it; } else x += (x ? 2 : 0) + it; } return rows <= lines; };
  let w = Math.max(...items);
  while (!fits(w)) w += 2;
  return w + 6;
}
/** Weak / Resist / Immune boxes. Widths are split so all three need as few rows as possible, so nothing spills off the card. */
function WRI({set}: {set: MonSet}) {
  const w = useMemo(() => weaknessLists(set), [set.species, set.ability]);
  const cols = useMemo(() => {
    const lists = [w.weak, w.resist, w.immune];
    for (let lines = 1; lines < 8; lines++) {
      const ws = lists.map(l => boxWidth(l, lines));
      if (ws.reduce((a, b) => a + b, 0) + 6 <= 232 || lines === 7) return ws.map(x => `minmax(0, ${x}fr)`).join(' ');
    }
  }, [w]);
  return <div className="wri" style={{gridTemplateColumns: cols}}>
    <div title="Weak to"><b>W</b>{w.weak.map(t => <TypeChip key={t} t={t} small abbr />)}</div>
    <div title="Resists"><b>R</b>{w.resist.map(t => <TypeChip key={t} t={t} small abbr />)}</div>
    <div title="Immune to"><b>I</b>{w.immune.map(t => <TypeChip key={t} t={t} small abbr />)}</div>
  </div>;
}

const NATURE_SHORT = (n: string) => {
  const nat = NATURES.find(x => x.name === n);
  return !nat || nat.plus === nat.minus ? n : `${n} +${STAT_LABEL[nat.plus as StatID]}-${STAT_LABEL[nat.minus as StatID]}`;
};

// ---------------- Classic games: level, EVs, IVs ----------------
const IV31 = (): SP => ({hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31});
function LevelInput({set, onChange}: {set: MonSet; onChange: (s: MonSet) => void}) {
  return <label className="lvl" title="Level">Lv<input type="number" min={1} max={100} value={levelOf(set)}
    onChange={e => onChange({...set, level: Math.max(1, Math.min(100, Math.round(+e.target.value) || 1))})} /></label>;
}
function NatureSelect({set, onChange}: {set: MonSet; onChange: (s: MonSet) => void}) {
  return <select className="sm nature" title="Nature" value={set.nature} onChange={e => onChange({...set, nature: e.target.value})}>
    {NATURES.map(n => <option key={n.name} value={n.name}>{NATURE_SHORT(n.name)}</option>)}
  </select>;
}
function ClassicStats({set, onChange, corner, side = 'atk'}: {set: MonSet; onChange: (s: MonSet) => void; corner?: React.ReactNode; side?: 'atk' | 'def'}) {
  const sp = getSpecies(set.species)!;
  const evs = set.evs || emptySP(), ivs = set.ivs || IV31();
  const total = STATS.reduce((t, k) => t + evs[k], 0);
  const nat = NATURES.find(n => n.name === set.nature);
  const gb = isGB();
  const setEV = (k: StatID, v: number) => {
    const val = Math.max(0, Math.min(MAX_EV_STAT, MAX_EV_TOTAL - (total - evs[k]), Math.round(v) || 0));
    onChange({...set, evs: {...evs, [k]: val, ...(gb && (k === 'spa' || k === 'spd') ? {spa: val, spd: val} : {})}});
  };
  const setIV = (k: StatID, v: number) => {
    if (!gb) { onChange({...set, ivs: {...ivs, [k]: Math.max(0, Math.min(31, Math.round(v) || 0))}}); return; }
    const iv = Math.max(0, Math.min(15, Math.round(v) || 0)) * 2 + 1; // Gen 2 DV, stored as an IV
    onChange({...set, ivs: {...ivs, [k]: iv, ...(k === 'spa' || k === 'spd' ? {spa: iv, spd: iv} : {})}});
  };
  const dv = (k: StatID) => Math.floor(ivs[k] / 2);
  const hpDV = ((dv('atk') % 2) << 3) | ((dv('def') % 2) << 2) | ((dv('spe') % 2) << 1) | (dv('spa') % 2);
  return <table className="stats astats cstats">
    <thead><tr><th>{corner}</th><th>Base</th><th className={total < MAX_EV_TOTAL ? 'left' : ''} title="EVs used">{total}</th><th title={gb ? 'DVs (0-15). HP DV comes from the others; SpA and SpD share one Special DV.' : 'IVs'}>{gb ? 'DV' : 'IV'}</th><th>Lv{levelOf(set)}</th></tr></thead>
    <tbody>{STATS.map(k => {
      const cls = nat && nat.plus !== nat.minus ? (nat.plus === k ? 'plus' : nat.minus === k ? 'minus' : '') : '';
      return <tr key={k}><td>{STAT_LABEL[k]}</td><td className="muted">{sp.baseStats[k]}</td>
        <td><input type="number" min={0} max={MAX_EV_STAT} step={4} value={evs[k]} onChange={e => setEV(k, +e.target.value)} /></td>
        <td>{gb && k === 'hp' ? <span className="muted">{hpDV}</span>
          : <input className="iv" type="number" min={0} max={gb ? 15 : 31} value={gb ? dv(k) : ivs[k]} onChange={e => setIV(k, +e.target.value)} />}</td>
        <StatCell set={set} k={k} v={monStat(set, k)} cls={cls} side={side} /></tr>;
    })}</tbody>
  </table>;
}

// ---------------- Attacker card ----------------
const ACC = accuracyData as {base: Record<string, number | true>; gen: Record<string, Record<string, number | true>>; champions: Record<string, number | true>};
const idOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
let packAccIds: {pack: unknown; map: Map<string, number | true>} | null = null;
/** A move's accuracy in the current game: the ROM hack's own value when its data has one, otherwise that
 *  generation's value (Showdown's per-generation data), otherwise today's. `true` means it never misses. */
export function moveAccuracy(move: string): number | true | undefined {
  if (PACK?.acc) {
    if (packAccIds?.pack !== PACK) packAccIds = {pack: PACK, map: new Map(Object.entries(PACK.acc).map(([k, v]) => [idOf(k), v]))};
    const a = packAccIds.map.get(idOf(move));
    if (a !== undefined) return a;
  }
  if (MODE === 'champions') return ACC.champions[move] ?? ACC.base[move];
  return ACC.gen[String(gen.num)]?.[move] ?? ACC.base[move];
}
/** Accuracy as shown on cards: a number, or a dash for moves that never miss. */
export const accLabel = (move: string) => { const a = moveAccuracy(move); return a === true ? '—' : a ?? '-'; };
const catLetter = (c: string) => (c === 'Physical' ? 'P' : c === 'Special' ? 'S' : '-');

let validMoves: {list: string[]; set: Set<string>} | null = null;
const VALID_MOVES = () => { if (validMoves?.list !== MOVE_NAMES) validMoves = {list: MOVE_NAMES, set: new Set(MOVE_NAMES)}; return validMoves.set; };

/** Move input with its own scrolling list. Each option shows type, category, power and accuracy. */
function MovePicker({value, onChange, options}: {value: string; onChange: (v: string) => void; options: string[]}) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{left: number; top: number; up: boolean} | null>(null);
  const ref = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => setText(value), [value]);
  const q = text.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!open) return [];
    const all = options.filter(n => VALID_MOVES().has(n) && getMove(n)?.type);
    if (!q || q === value.toLowerCase()) return all;
    const starts = all.filter(n => n.toLowerCase().startsWith(q));
    return [...starts, ...all.filter(n => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q))];
  }, [open, q, options, value]);
  useEffect(() => { setHi(0); listRef.current?.scrollTo(0, 0); }, [q]);
  useEffect(() => { listRef.current?.querySelector('.hi')?.scrollIntoView({block: 'nearest'}); }, [hi]);
  const place = () => {
    const el = ref.current!, r = el.getBoundingClientRect(), z = r.width / (el.offsetWidth || r.width) || 1; // the page's zoom
    const up = r.bottom / z + 300 > window.innerHeight / z;
    setPos({left: r.left / z, top: up ? r.top / z - 2 : r.bottom / z + 2, up});
  };
  // A pick from the list is the change: the blur that follows must not commit the old text over it (picking without
  // typing left the old move in the box's text, and the card kept it).
  const picked = React.useRef(false);
  const pick = (n: string) => { picked.current = true; setText(n); setOpen(false); if (n !== value) onChange(n); ref.current?.blur(); };
  const commit = () => {
    setOpen(false);
    if (picked.current) { picked.current = false; return; }
    if (!text.trim()) { if (value) onChange(''); return; }
    const hit = MOVE_NAMES.find(v => v.toLowerCase() === q);
    if (hit && hit !== value) onChange(hit); else if (!hit) setText(value);
  };
  return <>
    <input ref={ref} className="move" value={text} placeholder="Move"
      onFocus={e => { picked.current = false; place(); setOpen(true); e.target.select(); }}
      onChange={e => { setText(e.target.value); if (!open) { place(); setOpen(true); } }}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, shown.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
        else if (e.key === 'Enter') { if (open && shown[hi] && q && q !== value.toLowerCase()) pick(shown[hi]); else ref.current?.blur(); }
        else if (e.key === 'Escape') { setText(value); setOpen(false); ref.current?.blur(); }
      }} />
    {open && pos && shown.length > 0 && <div ref={listRef} className={'mpick' + (pos.up ? ' up' : '')} style={{left: pos.left, top: pos.top}}
      onMouseDown={e => e.preventDefault()}>
      <div className="mphead"><span>Move</span><span>Type</span><span>Cat</span><span>Pow</span><span>Acc</span></div>
      {shown.map((n, i) => { const mv = getMove(n)!; const c = mv.category || 'Status';
        return <div key={n} className={'mpopt' + (i === hi ? ' hi' : '') + (n === value ? ' cur' : '')} onMouseEnter={() => setHi(i)} onClick={() => pick(n)}>
          <span className="mpname">{n}</span><TypeChip t={mv.type} small abbr />
          <span className={'cat ' + c.toLowerCase()}>{catLetter(c)}</span>
          <span className="num">{mv.basePower || '-'}</span><span className="num">{accLabel(n)}</span></div>; })}
    </div>}
  </>;
}

function MoveRow({move, learnable, onChange, set}: {move: string; learnable: string[] | null; onChange: (m: string) => void; set: MonSet}) {
  const mv = getMove(move);
  const field = React.useContext(FieldCtx);
  const landed = React.useMemo(() => landedMove(set, move, field), [set, move, field]);
  const info = useMoveInfo(mv ? move : '');
  const cat = mv?.category || 'Status';
  const acc = accLabel(move);
  return <div className="moverow" title={mv ? `${move}: ${mv.type}, ${cat}, power ${mv.basePower || '-'}, accuracy ${acc === '—' ? 'never misses' : acc}\n${info?.desc || ''}` : ''}>
    <MovePicker value={move} onChange={onChange} options={learnable || MOVE_NAMES} />
    {mv ? <>
      <span title={landed ? `Lands as ${landed.type}${landed.bp !== mv.basePower ? `, ${landed.bp} power` : ''} here (normally ${mv.type}${mv.basePower ? `, ${mv.basePower} power` : ''})` : undefined}
        className={landed ? 'landed' : undefined}><TypeChip t={landed?.type || mv.type} small abbr /></span>
      <span className={'num pw ' + cat.toLowerCase()} title="Power">{landed?.bp || mv.basePower || '-'}</span>
      <span className="num acc" title="Accuracy">{acc}</span>
    </> : <span />}
  </div>;
}

export function AttackerCard({set, onChange, idx, drag, asDef}: {set: MonSet; onChange: (s: MonSet) => void; idx: number; drag?: DragProps;
  asDef?: {selected?: boolean; onSelect?: () => void}}) {
  const sp = getSpecies(set.species);
  const [stg, setStg] = useState(false);
  const [builds, setBuilds] = useState(false);
  const info = usePokemon(set.species);
  const total = STATS.reduce((s, k) => s + set.sp[k], 0);
  const nat = NATURES.find(n => n.name === set.nature);
  const setSP = (k: StatID, v: number) => {
    const others = total - set.sp[k];
    const val = Math.max(0, Math.min(MAX_SP_STAT, MAX_SP_TOTAL - others, Math.round(v) || 0));
    onChange({...set, sp: {...set.sp, [k]: val}});
  };
  return <div className={'card atk' + (asDef ? ' def exactdef' : '') + (sp ? '' : ' empty') + (asDef?.selected ? ' sel' : '') + (drag?.over ? ' over' : '') + (drag?.dragging ? ' dragging' : '')} {...(drag?.card || {})}
    onClick={asDef ? e => { if (!(e.target as HTMLElement).closest('input,select,button')) asDef.onSelect?.(); } : undefined}>
    <PickMask drag={drag} />
    <SpeciesHeader set={set} onChange={onChange} idx={idx} drag={drag} onSprite={MODE === 'champions' ? () => setBuilds(true) : undefined}>
      {sp && MODE === 'classic' && <LevelInput set={set} onChange={onChange} />}
      {sp && MODE === 'champions' && <NatureSelect set={set} onChange={onChange} />}
    </SpeciesHeader>
    {builds && <BuildsModal set={set} onChange={onChange} onClose={() => setBuilds(false)} />}
    {sp && <>
      <AbilityItem set={set} onChange={onChange} burn={!asDef} nature={MODE === 'classic'} />
      <div className={'abody' + (MODE === 'classic' ? ' classic' : '')}>
        {MODE === 'classic' ? <ClassicStats set={set} onChange={onChange} corner={<StageBtn set={set} open={stg} setOpen={setStg} />} side={asDef ? 'def' : 'atk'} /> : <table className="stats astats">
          <thead><tr><th><StageBtn set={set} open={stg} setOpen={setStg} /></th><th>Base</th><th className={total > MAX_SP_TOTAL ? 'bad' : total < MAX_SP_TOTAL ? 'left' : ''} title="Stat Points used">{total}/{MAX_SP_TOTAL}</th><th>Lv50</th></tr></thead>
          <tbody>{STATS.map(k => {
            const cls = nat && nat.plus !== nat.minus ? (nat.plus === k ? 'plus' : nat.minus === k ? 'minus' : '') : '';
            return <tr key={k}><td>{STAT_LABEL[k]}</td><td className="muted">{sp.baseStats[k]}</td>
              <td><input type="number" min={0} max={MAX_SP_STAT} value={set.sp[k]} onChange={e => setSP(k, +e.target.value)} /></td>
              <StatCell set={set} k={k} v={statValue(sp.baseStats[k], k, set.sp[k], set.nature)} cls={cls} side={asDef ? 'def' : 'atk'} /></tr>;
          })}
          </tbody>
        </table>}
        {<div className={'moves' + (set.auto ? ' auto' : '')} title={set.auto ? 'Moves not listed for this trainer: showing the default level-up moveset' : undefined}>
          {set.moves.map((m, i) => <MoveRow key={i} set={set} move={m} learnable={MODE === 'champions' && info?.moves?.length ? info.moves : null}
            onChange={v => { const moves = [...set.moves]; moves[i] = v; onChange({...set, moves, auto: false}); }} />)}
        </div>}
      </div>
      {stg && <StagePop set={set} onChange={onChange} setOpen={setStg} />}
      <WRI set={set} />
    </>}
  </div>;
}

/** The battle's field, so Speed cells can show weather / terrain abilities and Tailwind. */
export const FieldCtx = React.createContext<FieldState | null>(null);

/** A final stat cell, showing the value after the set's stage on that stat, and for Speed the field's effect too
 *  (Swift Swim in rain, Tailwind, ...). The plain value is in the tooltip. */
export function StatCell({set, k, v, cls = '', side = 'atk'}: {set: MonSet; k: StatID; v: number; cls?: string; side?: 'atk' | 'def'}) {
  const field = React.useContext(FieldCtx);
  const n = stageOf(set, k);
  const m = k === 'spe' && field ? fieldSpeedMod(set, field, side) : 1;
  const it = itemStatMod(set, k);
  const out = Math.floor(Math.floor(staged(v, n) * (it?.[0] ?? 1)) * m);
  if (out === v) return <td className={'final ' + cls}>{v}</td>;
  const why = [n ? `${n > 0 ? '+' : ''}${n} stage` : '', it ? `x${it[0]} from ${it[1]}` : '', m !== 1 ? `x${m} from the field (${speedWhy(set, field!, side)})` : ''].filter(Boolean).join(', ');
  return <td className={`final ${cls} staged ${out > v ? 'up' : 'down'}`} data-arrow={out > v ? '▲' : '▼'} title={`${v} before: ${why}`}>{out}</td>;
}
function speedWhy(set: MonSet, f: FieldState, side: 'atk' | 'def') {
  const tw = side === 'atk' ? f.tailwind : f.tailwindDef;
  const ab = fieldSpeedMod({...set}, {...f, tailwind: false, tailwindDef: false}, side) !== 1 ? set.ability : '';
  return [ab, tw ? 'Tailwind' : ''].filter(Boolean).join(' + ');
}

// ---------------- Defender card ----------------
export function DefenderCard({set, onChange, idx, drag, selected, onSelect, exact}: {set: MonSet; onChange: (s: MonSet) => void; idx: number; drag?: DragProps; selected?: boolean; onSelect?: () => void; exact?: boolean}) {
  // Champions "Exact sets": the same layout as an attacker card (nature, SPs, moves), and the grid uses this set.
  if (exact && MODE === 'champions') return <AttackerCard set={set} onChange={onChange} idx={idx} drag={drag} asDef={{selected, onSelect}} />;
  const sp = getSpecies(set.species);
  const [stg, setStg] = useState(false);
  return <div className={'card def' + (sp ? '' : ' empty') + (selected ? ' sel' : '') + (drag?.over ? ' over' : '') + (drag?.dragging ? ' dragging' : '')} {...(drag?.card || {})}
    onClick={e => { if (!(e.target as HTMLElement).closest('input,select,button')) onSelect?.(); }}>
    <PickMask drag={drag} />
    <SpeciesHeader set={set} onChange={onChange} idx={idx} drag={drag}>
      {sp && MODE === 'classic' && <LevelInput set={set} onChange={onChange} />}
    </SpeciesHeader>
    {sp && MODE === 'classic' && <>
      <AbilityItem set={set} onChange={onChange} nature />
      <div className="abody classic dbody">
        <ClassicStats set={set} onChange={onChange} corner={<StageBtn set={set} open={stg} setOpen={setStg} />} side="def" />
        <div className={'dmoves' + (set.auto ? ' auto' : '')} title={set.auto ? 'Default level-up moveset (not listed for this trainer)' : 'Moves (edit them after flipping teams)'}>
          {set.moves.filter(Boolean).map((m, i) => { const mv = getMove(m); return <div key={i}>{mv && <TypeChip t={mv.type} small abbr />}<span>{m}</span></div>; })}
          {set.auto && <i>default moves</i>}
        </div>
      </div>
      {stg && <StagePop set={set} onChange={onChange} setOpen={setStg} />}
      <WRI set={set} />
    </>}
    {sp && MODE === 'champions' && <>
      <AbilityItem set={set} onChange={onChange} />
      <table className="stats dstats">
        <thead><tr><th><StageBtn set={set} open={stg} setOpen={setStg} /></th><th>Base</th><th>0</th><th>0+</th><th>32</th><th>32+</th></tr></thead>
        <tbody>{STATS.map(k => <tr key={k} className={k === 'hp' || k === 'def' || k === 'spd' ? 'key' : ''}>
          <td>{STAT_LABEL[k]}</td><td className="muted">{sp.baseStats[k]}</td>
          {k === 'hp'
            ? <><td className="final">{statValue(sp.baseStats.hp, 'hp', 0, '')}</td><td></td><td className="final">{statValue(sp.baseStats.hp, 'hp', 32, '')}</td><td></td></>
            : SPREADS.map(s => <StatCell key={s.label} set={set} k={k} v={statValue(sp.baseStats[k], k, s.sp, s.plus ? plusNature(k) : 'Hardy')} side="def" />)}
        </tr>)}</tbody>
      </table>
      {stg && <StagePop set={set} onChange={onChange} setOpen={setStg} />}
      <WRI set={set} />
    </>}
  </div>;
}
const plusNature = (k: StatID) => NATURES.find(n => n.plus === k && n.minus !== k)!.name;

// ---------------- Type summary ----------------
export function TypeSummary({team}: {team: MonSet[]}) {
  const cols = [
    {label: '4x', title: '4x weak', test: (e: number) => e >= 4, cls: 'w'},
    {label: '2x', title: '2x weak', test: (e: number) => e === 2, cls: 'w'},
    {label: '½', title: '2x resist', test: (e: number) => e === 0.5, cls: 'r'},
    {label: '¼', title: '4x resist', test: (e: number) => e > 0 && e <= 0.25, cls: 'r'},
    {label: '0', title: 'Immune', test: (e: number) => e === 0, cls: 'r'},
  ];
  const mons = team.filter(s => getSpecies(s.species));
  return <table className="tsum">
    <thead><tr><th>Type</th>{cols.map(c => <th key={c.label} title={c.title}>{c.label}</th>)}<th title="Resists and immunities minus weaknesses">Net</th></tr></thead>
    <tbody>{TYPES.map(t => {
      const es = mons.map(s => effectiveness(t, getSpecies(s.species)!.types, s.ability));
      const net = es.filter(e => e < 1).length - es.filter(e => e > 1).length;
      return <tr key={t}><td><TypeChip t={t} small abbr /></td>
        {cols.map(c => { const n = es.filter(c.test).length; return <td key={c.label} className={n ? c.cls + Math.min(n, 4) : 'z'}>{n || ''}</td>; })}
        <td className={net < 0 ? 'neg' : net > 0 ? 'pos' : 'z'}>{net > 0 ? '+' + net : net || '0'}</td></tr>;
    })}</tbody>
  </table>;
}
