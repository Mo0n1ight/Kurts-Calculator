import React, {useEffect, useMemo, useState} from 'react';
import type {StatID} from '@smogon/calc/dist/data/interface';
import {
  MonSet, STATS, STAT_LABEL, MAX_SP_STAT, MAX_SP_TOTAL, NATURES, natureLabel, getSpecies, getMove, statValue, weaknessLists,
  SPECIES_NAMES, ITEM_NAMES, ABILITY_NAMES, MOVE_NAMES, emptySet, SPREADS, TYPES, effectiveness,
} from './engine';
import {usePokemon, useMoveInfo} from './pokeapi';

export const TYPE_COLOR: Record<string, string> = {
  Normal: '#9a9a7a', Fire: '#e8642c', Water: '#4f7fe0', Electric: '#d9a900', Grass: '#4fa634', Ice: '#4dbdbd', Fighting: '#b8312a',
  Poison: '#9a3e9a', Ground: '#c29a3f', Flying: '#8f7ee6', Psychic: '#ec4b7c', Bug: '#8a9c17', Rock: '#a98f35', Ghost: '#6a5594',
  Dragon: '#6538f0', Dark: '#6b5647', Steel: '#8e8eab', Fairy: '#e07ea6', Stellar: '#40b5a5',
};
export const TypeChip = ({t, small}: {t: string; small?: boolean}) =>
  <span className={'ty' + (small ? ' sm' : '')} style={{background: TYPE_COLOR[t.split(' ')[0]] || '#888'}}>{t}</span>;

export function Datalists() {
  return <>
    <datalist id="dl-species">{SPECIES_NAMES.map(n => <option key={n} value={n} />)}</datalist>
    <datalist id="dl-items">{ITEM_NAMES.map(n => <option key={n} value={n} />)}</datalist>
    <datalist id="dl-abilities">{ABILITY_NAMES.map(n => <option key={n} value={n} />)}</datalist>
    <datalist id="dl-moves-all">{MOVE_NAMES.map(n => <option key={n} value={n} />)}</datalist>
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

function Sprite({species}: {species: string}) {
  const info = usePokemon(species);
  return <div className="sprite">{info?.sprite ? <img src={info.sprite} alt="" /> : <span>{species ? species[0] : '?'}</span>}</div>;
}

export interface DragProps { handle: React.HTMLAttributes<HTMLSpanElement> & {draggable: boolean}; card: React.HTMLAttributes<HTMLDivElement>; over: boolean; dragging: boolean }

function SpeciesHeader({set, onChange, idx, drag, children}: {set: MonSet; onChange: (s: MonSet) => void; idx: number; drag?: DragProps; children?: React.ReactNode}) {
  const sp = getSpecies(set.species);
  const setSpecies = (name: string) => {
    if (name === set.species) return;
    const s = getSpecies(name);
    onChange({...emptySet(), species: name, nature: set.nature, sp: set.sp, item: set.item,
      ability: s ? (s.abilities as any)[0] || '' : '', moves: name ? set.moves : ['', '', '', '']});
  };
  return <div className="mhead">
    <span className="slot" title="Drag to reorder" {...(drag?.handle || {})}>{idx + 1}</span>
    <Sprite species={set.species} />
    <PickInput className="species" value={set.species} onChange={setSpecies} list="dl-species" valid={SPECIES_NAMES} placeholder="Choose a Pokémon" />
    <div className="types">{sp?.types.map(t => <TypeChip key={t} t={t} small />)}</div>
    {children}
  </div>;
}

/** Abilities this Pokémon can have: PokeAPI's list, plus Smogon's Champions data, plus whatever is already set. */
function useAbilities(set: MonSet) {
  const info = usePokemon(set.species);
  const sp = getSpecies(set.species);
  const own = sp ? Object.values(sp.abilities as any) as string[] : [];
  return [...new Set([...(info?.abilities || []), ...own, set.ability].filter(Boolean))];
}

function AbilityItem({set, onChange, burn}: {set: MonSet; onChange: (s: MonSet) => void; burn?: boolean}) {
  const abilities = useAbilities(set);
  return <div className="arow">
    <select className="sm" title="Ability" value={set.ability} onChange={e => onChange({...set, ability: e.target.value})}>
      <option value="">No ability</option>
      {abilities.map(a => <option key={a}>{a}</option>)}
    </select>
    <PickInput className="sm item" value={set.item} onChange={v => onChange({...set, item: v})} list="dl-items" valid={ITEM_NAMES} placeholder="No item" />
    {burn && <label className="chk" title="Burned: halves physical damage"><input type="checkbox" checked={set.status === 'brn'} onChange={e => onChange({...set, status: e.target.checked ? 'brn' : ''})} />Brn</label>}
  </div>;
}

function WRI({set}: {set: MonSet}) {
  const w = useMemo(() => weaknessLists(set), [set.species, set.ability]);
  return <div className="wri">
    <div><b>Weak</b>{w.weak.map(t => <TypeChip key={t} t={t} small />)}</div>
    <div><b>Resist</b>{w.resist.map(t => <TypeChip key={t} t={t} small />)}</div>
    <div><b>Immune</b>{w.immune.map(t => <TypeChip key={t} t={t} small />)}</div>
  </div>;
}

const NATURE_SHORT = (n: string) => {
  const nat = NATURES.find(x => x.name === n);
  return !nat || nat.plus === nat.minus ? n : `${n} +${STAT_LABEL[nat.plus as StatID]}-${STAT_LABEL[nat.minus as StatID]}`;
};

// ---------------- Attacker card ----------------
function MoveRow({move, learnable, onChange}: {move: string; learnable: string[] | null; onChange: (m: string) => void}) {
  const mv = getMove(move);
  const info = useMoveInfo(mv ? move : '');
  const uid = React.useId();
  const listId = learnable ? `dl-l${uid.replace(/:/g, '')}` : 'dl-moves-all';
  const cat = mv?.category || 'Status';
  return <div className="moverow" title={mv ? `${move}: ${mv.type}, ${cat}, power ${mv.basePower || '-'}, accuracy ${info?.accuracy ?? '-'}\n${info?.desc || ''}` : ''}>
    {learnable && <datalist id={listId}>{learnable.map(n => <option key={n} value={n} />)}</datalist>}
    <PickInput className="move" value={move} onChange={onChange} list={listId} valid={MOVE_NAMES} placeholder="Move" />
    {mv ? <>
      <TypeChip t={mv.type} small />
      <span className={'cat ' + cat.toLowerCase()}>{cat === 'Physical' ? 'P' : cat === 'Special' ? 'S' : '-'}</span>
      <span className="num" title="Power">{mv.basePower || '-'}</span>
      <span className="num muted" title="Accuracy">{info ? (info.accuracy ?? '-') : ''}</span>
    </> : <span />}
  </div>;
}

export function AttackerCard({set, onChange, idx, drag}: {set: MonSet; onChange: (s: MonSet) => void; idx: number; drag?: DragProps}) {
  const sp = getSpecies(set.species);
  const info = usePokemon(set.species);
  const total = STATS.reduce((s, k) => s + set.sp[k], 0);
  const nat = NATURES.find(n => n.name === set.nature);
  const setSP = (k: StatID, v: number) => {
    const others = total - set.sp[k];
    const val = Math.max(0, Math.min(MAX_SP_STAT, MAX_SP_TOTAL - others, Math.round(v) || 0));
    onChange({...set, sp: {...set.sp, [k]: val}});
  };
  return <div className={'card atk' + (sp ? '' : ' empty') + (drag?.over ? ' over' : '') + (drag?.dragging ? ' dragging' : '')} {...(drag?.card || {})}>
    <SpeciesHeader set={set} onChange={onChange} idx={idx} drag={drag}>
      {sp && <select className="sm nature" title="Nature" value={set.nature} onChange={e => onChange({...set, nature: e.target.value})}>
        {NATURES.map(n => <option key={n.name} value={n.name}>{NATURE_SHORT(n.name)}</option>)}
      </select>}
    </SpeciesHeader>
    {sp && <>
      <AbilityItem set={set} onChange={onChange} burn />
      <div className="abody">
        <table className="stats astats">
          <thead><tr><th></th><th>Base</th><th className={total > MAX_SP_TOTAL ? 'bad' : total < MAX_SP_TOTAL ? 'left' : ''} title="Stat Points used">{total}/{MAX_SP_TOTAL}</th><th>Lv50</th></tr></thead>
          <tbody>{STATS.map(k => {
            const cls = nat && nat.plus !== nat.minus ? (nat.plus === k ? 'plus' : nat.minus === k ? 'minus' : '') : '';
            return <tr key={k}><td>{STAT_LABEL[k]}</td><td className="muted">{sp.baseStats[k]}</td>
              <td><input type="number" min={0} max={MAX_SP_STAT} value={set.sp[k]} onChange={e => setSP(k, +e.target.value)} /></td>
              <td className={'final ' + cls}>{statValue(sp.baseStats[k], k, set.sp[k], set.nature)}</td></tr>;
          })}
          </tbody>
        </table>
        <div className="moves">
          {set.moves.map((m, i) => <MoveRow key={i} move={m} learnable={info?.moves?.length ? info.moves : null}
            onChange={v => { const moves = [...set.moves]; moves[i] = v; onChange({...set, moves}); }} />)}
        </div>
      </div>
      <WRI set={set} />
    </>}
  </div>;
}

// ---------------- Defender card ----------------
export function DefenderCard({set, onChange, idx, drag}: {set: MonSet; onChange: (s: MonSet) => void; idx: number; drag?: DragProps}) {
  const sp = getSpecies(set.species);
  return <div className={'card def' + (sp ? '' : ' empty') + (drag?.over ? ' over' : '') + (drag?.dragging ? ' dragging' : '')} {...(drag?.card || {})}>
    <SpeciesHeader set={set} onChange={onChange} idx={idx} drag={drag} />
    {sp && <>
      <AbilityItem set={set} onChange={onChange} />
      <table className="stats dstats">
        <thead><tr><th></th><th>Base</th><th>0</th><th>0+</th><th>32</th><th>32+</th></tr></thead>
        <tbody>{STATS.map(k => <tr key={k} className={k === 'hp' || k === 'def' || k === 'spd' ? 'key' : ''}>
          <td>{STAT_LABEL[k]}</td><td className="muted">{sp.baseStats[k]}</td>
          {k === 'hp'
            ? <><td className="final">{statValue(sp.baseStats.hp, 'hp', 0, '')}</td><td></td><td className="final">{statValue(sp.baseStats.hp, 'hp', 32, '')}</td><td></td></>
            : SPREADS.map(s => <td key={s.label} className="final">{statValue(sp.baseStats[k], k, s.sp, s.plus ? plusNature(k) : 'Hardy')}</td>)}
        </tr>)}</tbody>
      </table>
      <WRI set={set} />
    </>}
  </div>;
}
const plusNature = (k: StatID) => NATURES.find(n => n.plus === k && n.minus !== k)!.name;

// ---------------- Type summary ----------------
export function TypeSummary({team}: {team: MonSet[]}) {
  const rows = [
    {label: '4x weak', test: (e: number) => e >= 4, cls: 'w4'},
    {label: '2x weak', test: (e: number) => e === 2, cls: 'w2'},
    {label: '2x resist', test: (e: number) => e === 0.5, cls: 'r2'},
    {label: '4x resist', test: (e: number) => e > 0 && e <= 0.25, cls: 'r4'},
    {label: 'Immune', test: (e: number) => e === 0, cls: 'im'},
  ];
  const mons = team.filter(s => getSpecies(s.species));
  const counts = TYPES.map(t => mons.map(s => effectiveness(t, getSpecies(s.species)!.types, s.ability)));
  return <div className="scroll"><table className="tsum">
    <thead><tr><th></th>{TYPES.map(t => <th key={t}><TypeChip t={t} small /></th>)}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.label} className={r.cls}><td className="lab">{r.label}</td>
      {counts.map((es, i) => { const n = es.filter(r.test).length; return <td key={i} className={n ? 'n' + Math.min(n, 4) : 'z'}>{n || ''}</td>; })}</tr>)}
      <tr className="net"><td className="lab">Net</td>{counts.map((es, i) => {
        const n = es.filter(e => e < 1).length - es.filter(e => e > 1).length;
        return <td key={i} className={n < 0 ? 'neg' : n > 0 ? 'pos' : 'z'}>{n > 0 ? '+' + n : n || ''}</td>;
      })}</tr>
    </tbody>
  </table></div>;
}
