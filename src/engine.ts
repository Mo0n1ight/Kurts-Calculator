// Damage engine: wraps Smogon's @smogon/calc in Champions mode (gen 0).
import {calculate, Generations, Pokemon, Move, Field} from '../vendor/smogon-calc/entry';
import type {StatID, TypeName} from '../vendor/smogon-calc/entry';
import {packGeneration, Pack} from './packgen';

/** Active game. Champions (gen 0, Lv 50, Stat Points) or a classic/ROM-hack data pack (levels, EVs, IVs). */
export let gen: any = Generations.get(0 as any);
export let MODE: 'champions' | 'classic' = 'champions';
export let PACK: Pack | null = null;
export const MAX_EV_TOTAL = 510;
export const MAX_EV_STAT = 252;
export const MAX_SP_TOTAL = 66;
export const MAX_SP_STAT = 32;
export const STATS: StatID[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const STAT_LABEL: Record<StatID, string> = {hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe'};

export type SP = Record<StatID, number>;
export interface MonSet {
  species: string;
  nature: string;
  sp: SP;
  ability: string;
  item: string;
  moves: string[]; // 4 slots, '' if empty
  status: '' | 'brn';
  // Classic games only:
  level?: number;
  evs?: SP;
  ivs?: SP;
  auto?: boolean; // moves filled in from the default level-up moveset
}

export const emptySP = (): SP => ({hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0});
export const emptySet = (): MonSet => ({species: '', nature: 'Hardy', sp: emptySP(), ability: '', item: '', moves: ['', '', '', ''], status: ''});

const id = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const ALL_TYPES: TypeName[] = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground',
  'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'] as TypeName[];
export let SPECIES_NAMES: string[] = [];
export let MOVE_NAMES: string[] = [];
export let ITEM_NAMES: string[] = [];
export let ABILITY_NAMES: string[] = [];
export let TYPES: TypeName[] = ALL_TYPES;
export const NATURES = [...gen.natures].map((n: any) => ({name: n.name as string, plus: n.plus as StatID, minus: n.minus as StatID}));

function refreshLists() {
  SPECIES_NAMES = [...gen.species].map((s: any) => s.name).sort();
  MOVE_NAMES = (PACK ? Object.keys(PACK.moves) : [...gen.moves].map((m: any) => m.name)).filter(n => n !== '(No Move)' && n !== '-').sort();
  ITEM_NAMES = [...gen.items].map((i: any) => i.name).sort();
  ABILITY_NAMES = [...gen.abilities].map((a: any) => a.name).sort();
  TYPES = ALL_TYPES.filter(t => gen.types.get(id(t)));
}
refreshLists();

/** Switch the active game: null = Champions. */
export function setGame(pack: Pack | null) {
  PACK = pack;
  MODE = pack ? 'classic' : 'champions';
  gen = pack ? packGeneration(pack) : Generations.get(0 as any);
  refreshLists();
}
/** Gen 1-2: no natures or abilities, DVs instead of IVs. */
export const isGB = () => MODE === 'classic' && gen.num <= 2;
export const levelOf = (s: MonSet) => (MODE === 'champions' ? 50 : s.level || 50);

export interface SpeciesData { name: string; types: TypeName[]; baseStats: Record<StatID, number>; abilities?: any; baseSpecies?: string; packAbilities?: string[] }
export interface MoveData { name: string; type: TypeName; category?: string; basePower: number }
export const getSpecies = (name: string): SpeciesData | undefined => (name ? gen.species.get(id(name)) : undefined);
export const getMove = (name: string): MoveData | undefined => (name ? gen.moves.get(id(name)) : undefined);

export function natureLabel(n: string) {
  const nat = NATURES.find(x => x.name === n);
  if (!nat || nat.plus === nat.minus) return `${n} (neutral)`;
  return `${n} (+${STAT_LABEL[nat.plus as StatID]} -${STAT_LABEL[nat.minus as StatID]})`;
}

/** Final level-50 stat, Champions formula. */
export function statValue(base: number, stat: StatID, sp: number, nature: string) {
  if (stat === 'hp') return base === 1 ? 1 : base + sp + 75;
  const nat = NATURES.find(x => x.name === nature);
  const mult = !nat || nat.plus === nat.minus ? 1 : nat.plus === stat ? 1.1 : nat.minus === stat ? 0.9 : 1;
  return Math.floor(mult * (base + sp + 20));
}

/** Classic (Gen 3+) stat formula. */
export function classicStat(base: number, stat: StatID, level: number, ev: number, iv: number, nature: string) {
  const core = Math.floor((2 * base + iv + Math.floor(ev / 4)) * level / 100);
  if (stat === 'hp') return base === 1 ? 1 : core + level + 10;
  const nat = NATURES.find(x => x.name === nature);
  const mult = !nat || nat.plus === nat.minus ? 1 : nat.plus === stat ? 1.1 : nat.minus === stat ? 0.9 : 1;
  return Math.floor((core + 5) * mult);
}
/** A set's actual stat in the active game. */
export function monStat(set: MonSet, stat: StatID) {
  const s = getSpecies(set.species);
  if (!s) return 0;
  if (MODE === 'champions') return statValue(s.baseStats[stat], stat, set.sp[stat], set.nature);
  try { const p = makePokemon(set); return stat === 'hp' ? p.maxHP() : p.rawStats[stat]; } catch { return 0; }
}

export function makePokemon(set: MonSet, overrides?: {sp?: Partial<SP>; nature?: string}) {
  if (MODE === 'classic') {
    return new Pokemon(gen, set.species, {
      level: levelOf(set), nature: set.nature as any, evs: set.evs || emptySP(), ivs: set.ivs || {hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31},
      ability: (set.ability || undefined) as any, item: (set.item || undefined) as any, status: (set.status || '') as any,
    });
  }
  const sp = {...set.sp, ...(overrides?.sp || {})};
  return new Pokemon(gen, set.species, {
    nature: (overrides?.nature ?? set.nature) as any,
    evs: sp,
    ability: (set.ability || undefined) as any,
    item: (set.item || undefined) as any,
    status: (set.status || '') as any,
  });
}

// ---------- Field ----------
export interface FieldState {
  gameType: 'Singles' | 'Doubles';
  weather: '' | 'Sun' | 'Rain' | 'Sand' | 'Snow';
  terrain: '' | 'Electric' | 'Grassy' | 'Psychic' | 'Misty';
  gravity: boolean; magicRoom: boolean; wonderRoom: boolean;
  crit: boolean; helpingHand: boolean; atkBoost: number;
  reflect: boolean; lightScreen: boolean; auroraVeil: boolean; friendGuard: boolean;
  stealthRock: boolean; spikes: number;
}
export const defaultField = (): FieldState => ({
  gameType: 'Doubles', weather: '', terrain: '', gravity: false, magicRoom: false, wonderRoom: false,
  crit: false, helpingHand: false, atkBoost: 0,
  reflect: false, lightScreen: false, auroraVeil: false, friendGuard: false, stealthRock: false, spikes: 0,
});

function toField(f: FieldState) {
  return new Field({
    gameType: f.gameType, weather: (f.weather || undefined) as any, terrain: (f.terrain || undefined) as any,
    isGravity: f.gravity, isMagicRoom: f.magicRoom, isWonderRoom: f.wonderRoom,
    attackerSide: {isHelpingHand: f.helpingHand},
    defenderSide: {isReflect: f.reflect, isLightScreen: f.lightScreen, isAuroraVeil: f.auroraVeil, isFriendGuard: f.friendGuard,
      isSR: f.stealthRock, spikes: f.spikes},
  });
}

// ---------- Type effectiveness ----------
const ABILITY_IMMUNE: Record<string, string> = {
  levitate: 'Ground', flashfire: 'Fire', waterabsorb: 'Water', stormdrain: 'Water', dryskin: 'Water', voltabsorb: 'Electric',
  lightningrod: 'Electric', motordrive: 'Electric', sapsipper: 'Grass', eartheater: 'Ground', wellbakedbody: 'Fire',
};
export function effectiveness(atkType: string, defTypes: readonly string[], ability = '') {
  const ab = id(ability);
  if (ABILITY_IMMUNE[ab] === atkType) return 0;
  let m = 1;
  for (const t of defTypes) m *= (gen.types.get(id(atkType) as any)?.effectiveness as any)[t] ?? 1;
  if (ab === 'thickfat' && (atkType === 'Fire' || atkType === 'Ice')) m *= 0.5;
  if (ab === 'heatproof' && atkType === 'Fire') m *= 0.5;
  if (ab === 'purifyingsalt' && atkType === 'Ghost') m *= 0.5;
  return m;
}
export function weaknessLists(set: MonSet) {
  const s = getSpecies(set.species);
  const out = {weak: [] as string[], resist: [] as string[], immune: [] as string[]};
  if (!s) return out;
  for (const t of TYPES) {
    const e = effectiveness(t, s.types, set.ability);
    if (e === 0) out.immune.push(t);
    else if (e > 1) out.weak.push(e >= 4 ? `${t} 4x` : t);
    else if (e < 1) out.resist.push(e <= 0.25 ? `${t} 1/4` : t);
  }
  return out;
}

// ---------- Defender spreads ----------
export const SPREADS = [
  {label: '0', sp: 0, plus: false},
  {label: '0+', sp: 0, plus: true},
  {label: '32', sp: 32, plus: false},
  {label: '32+', sp: 32, plus: true},
] as const;
const PLUS_NATURE: Record<'def' | 'spd', string> = {def: 'Bold', spd: 'Calm'};

export interface CaseResult { hp: number; min: number; max: number; rolls: number[]; hazard: number; ko: {n: number; p: number} | null }
export interface CellResult { stat: 'def' | 'spd'; statValue: number; frail: CaseResult; bulky: CaseResult; desc: string }

function flattenRolls(d: any): number[] {
  if (typeof d === 'number') return [d];
  if (Array.isArray(d) && Array.isArray(d[0])) return d[0].map((_: number, i: number) => d.reduce((s: number, x: number[]) => s + x[i], 0));
  return d as number[];
}

function hazardDamage(p: Pokemon, f: FieldState) {
  if (id(p.ability || '') === 'magicguard' || id(p.item || '') === 'heavydutyboots') return 0;
  let dmg = 0;
  if (f.stealthRock) dmg += Math.floor(p.maxHP() * effectiveness('Rock', p.types) / 8);
  const grounded = !p.types.includes('Flying' as any) && id(p.ability || '') !== 'levitate' || f.gravity;
  if (f.spikes && grounded) dmg += Math.floor(p.maxHP() / [0, 8, 6, 4][f.spikes]);
  return dmg;
}

/** Probability that n hits KO, plus the smallest n with any chance. */
function koInfo(rolls: number[], hp: number): {n: number; p: number} | null {
  if (!rolls.length || rolls[rolls.length - 1] <= 0) return null;
  if (hp <= 0) return {n: 0, p: 1};
  let dist = new Map<number, number>([[0, 1]]);
  for (let n = 1; n <= 12; n++) {
    const next = new Map<number, number>();
    for (const [s, p] of dist) for (const r of rolls) {
      const k = Math.min(hp, s + r);
      next.set(k, (next.get(k) || 0) + p / rolls.length);
    }
    dist = next;
    const p = dist.get(hp) || 0;
    if (p > 0) return {n, p};
  }
  return {n: 13, p: 1};
}

export function calcCell(atkSet: MonSet, defSet: MonSet, moveName: string, field: FieldState, spreadIdx: number): CellResult | null {
  if (!atkSet.species || !defSet.species || !moveName) return null;
  const mv = getMove(moveName);
  if (!mv || (mv.category || 'Status') === 'Status') return null;
  const spread = SPREADS[spreadIdx];
  try {
    const attacker = makePokemon(atkSet);
    if (field.atkBoost) { attacker.boosts.atk = field.atkBoost; attacker.boosts.spa = field.atkBoost; }
    const move = new Move(gen, moveName, {isCrit: field.crit});
    const stat = ((move as any).overrideDefensiveStat || (move.category === 'Physical' ? 'def' : 'spd')) as 'def' | 'spd';
    const nature = spread.plus ? PLUS_NATURE[stat] : 'Hardy';
    const f = toField(field);
    const cases = [0, 32].map(hpSP => {
      const defender = makePokemon(defSet, {nature, sp: {hp: hpSP, def: stat === 'def' ? spread.sp : 0, spd: stat === 'spd' ? spread.sp : 0}});
      const r = calculate(gen, attacker, defender, move, f);
      const rolls = flattenRolls(r.damage).slice().sort((a, b) => a - b);
      const hp = defender.maxHP();
      const hazard = hazardDamage(defender, field);
      return {res: r, c: {hp, min: rolls[0], max: rolls[rolls.length - 1], rolls, hazard, ko: koInfo(rolls, hp - hazard)} as CaseResult, sv: defender.stats[stat]};
    });
    return {stat, statValue: cases[0].sv, frail: cases[0].c, bulky: cases[1].c, desc: cases[1].res.desc()};
  } catch (e) {
    return null;
  }
}

export function koText(k: CaseResult['ko']) {
  if (!k) return 'no damage';
  const name = k.n === 1 ? 'OHKO' : `${k.n}HKO`;
  return k.p >= 1 ? `guaranteed ${name}` : `${(k.p * 100).toFixed(1)}% chance to ${name}`;
}

// ---------- Per-defender bulk profiles ----------
export interface Bulk { hpSP: number; sp: number; plus: boolean; label: string; hp: number; def: number; spd: number; exact?: boolean; crit?: boolean }
/** Classic games: defenders are exact sets, shown as a normal roll and a crit. */
export function exactProfiles(defSet: MonSet): Bulk[] {
  if (!getSpecies(defSet.species)) return [];
  const b = {hpSP: 0, sp: 0, plus: false, hp: monStat(defSet, 'hp'), def: monStat(defSet, 'def'), spd: monStat(defSet, 'spd'), exact: true};
  return [{...b, label: 'Damage'}, {...b, label: 'Crit', crit: true}];
}
export const defenderProfiles = (d: MonSet) => (MODE === 'classic' ? exactProfiles(d) : bulkProfiles(d));
/** The 8 HP x Def/SpD investment combos for a defender, ordered frail to bulky. */
export function bulkProfiles(defSet: MonSet): Bulk[] {
  const s = getSpecies(defSet.species);
  if (!s) return [];
  const out: Bulk[] = [];
  for (const hpSP of [0, 32]) for (const sp of SPREADS) {
    out.push({hpSP, sp: sp.sp, plus: sp.plus, label: `${hpSP}/${sp.label}`,
      hp: statValue(s.baseStats.hp, 'hp', hpSP, ''),
      def: statValue(s.baseStats.def, 'def', sp.sp, sp.plus ? 'Bold' : 'Hardy'),
      spd: statValue(s.baseStats.spd, 'spd', sp.sp, sp.plus ? 'Calm' : 'Hardy')});
  }
  const score = (b: Bulk) => b.hp * b.def / (s.baseStats.def + 52) + b.hp * b.spd / (s.baseStats.spd + 52);
  return out.sort((a, b) => score(a) - score(b) || a.hpSP - b.hpSP);
}

export interface Hit { min: number; max: number; hp: number; hazard: number; ko: {n: number; p: number} | null; minPct: number; maxPct: number; statValue: number }
export interface MoveVsDef { stat: 'def' | 'spd'; hits: Hit[]; desc: string; avgPct: number; immune: boolean }

export function calcMoveVsDefender(atkSet: MonSet, defSet: MonSet, moveName: string, field: FieldState, bulks: Bulk[]): MoveVsDef | null {
  if (!atkSet.species || !defSet.species || !moveName) return null;
  const mv = getMove(moveName);
  if (!mv || (mv.category || 'Status') === 'Status') return null;
  try {
    const attacker = makePokemon(atkSet);
    if (field.atkBoost) { attacker.boosts.atk = field.atkBoost; attacker.boosts.spa = field.atkBoost; }
    const move = new Move(gen, moveName, {isCrit: field.crit});
    const critMove = new Move(gen, moveName, {isCrit: true});
    const stat = ((move as any).overrideDefensiveStat || (move.category === 'Physical' ? 'def' : 'spd')) as 'def' | 'spd';
    const f = toField(field);
    let desc = '';
    const hits = bulks.map((b, i) => {
      const nature = b.plus ? PLUS_NATURE[stat] : 'Hardy';
      const defender = b.exact ? makePokemon(defSet) : makePokemon(defSet, {nature, sp: {hp: b.hpSP, def: stat === 'def' ? b.sp : 0, spd: stat === 'spd' ? b.sp : 0}});
      const r = calculate(gen, attacker, defender, b.crit ? critMove : move, f);
      if (i === 0 || !b.exact && i === bulks.length - 1) desc = r.desc();
      const rolls = flattenRolls(r.damage).slice().sort((x, y) => x - y);
      const hp = defender.maxHP(), hazard = hazardDamage(defender, field), eff = Math.max(1, hp - hazard);
      return {min: rolls[0], max: rolls[rolls.length - 1], hp, hazard, ko: koInfo(rolls, eff),
        minPct: rolls[0] / eff * 100, maxPct: rolls[rolls.length - 1] / eff * 100, statValue: defender.stats[stat]};
    });
    const immune = hits.every(h => h.max <= 0);
    return {stat, hits, desc, immune, avgPct: hits.reduce((s, h) => s + (h.minPct + h.maxPct) / 2, 0) / hits.length};
  } catch { return null; }
}
