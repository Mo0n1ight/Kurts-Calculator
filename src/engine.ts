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
  boosts?: Partial<SP>; // in-battle stat stages, -6 to +6 (Atk, Def, SpA, SpD, Spe)
  player?: boolean; // set at calc time for Team A, which gets badge boosts in Gen 2-3 games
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
export function setGame(game: Pack | number | null) {
  PACK = typeof game === 'object' ? game : null;
  MODE = game === null ? 'champions' : 'classic';
  gen = game === null ? Generations.get(0 as any) : typeof game === 'number' ? Generations.get(game as any) : packGeneration(game);
  refreshLists();
}

/** Official generations Smogon's engine has data for. A new generation shows up here (and in the Game menu)
 *  as soon as the daily engine update pulls it from Smogon, with no code change. */
export const OFFICIAL_GENS: number[] = (() => {
  const out: number[] = [];
  for (let n = 1; n <= 30; n++) {
    try { if ([...(Generations.get(n as any) as any).species].length) out.push(n); else break; } catch { break; }
  }
  return out;
})();
/** Gen 1-2: no natures or abilities, DVs instead of IVs. */
export const isGB = () => MODE === 'classic' && gen.num <= 2;
export const levelOf = (s: MonSet) => (MODE === 'champions' ? 50 : s.level || 50);

export interface SpeciesData { name: string; types: TypeName[]; baseStats: Record<StatID, number>; abilities?: any; baseSpecies?: string; packAbilities?: string[] }
export interface MoveData { name: string; type: TypeName; category?: string; basePower: number }
export const getSpecies = (name: string): SpeciesData | undefined => (name ? gen.species.get(id(name)) : undefined);
const GB_SPECIAL = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
/** Move data, with the category filled in for Gens 1-3 (where it comes from the move's type). */
export const getMove = (name: string): MoveData | undefined => {
  const m = name ? gen.moves.get(id(name)) : undefined;
  if (!m || m.category) return m;
  return {...m, name: m.name, type: m.type, basePower: m.basePower, category: !m.basePower ? 'Status' : GB_SPECIAL.includes(m.type) ? 'Special' : 'Physical'};
};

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
/** A stat after an in-battle stage (-6..+6): x(2+n)/2 up, x2/(2-n) down. HP has no stage. */
export function staged(v: number, n = 0) {
  n = Math.max(-6, Math.min(6, n || 0));
  return n ? Math.floor(v * (n > 0 ? (2 + n) / 2 : 2 / (2 - n))) : v;
}
/** The stage a set has on one stat (0 for HP). */
export const stageOf = (set: MonSet, k: StatID) => (k === 'hp' ? 0 : Math.max(-6, Math.min(6, set.boosts?.[k] || 0)));
/** A set's actual stat in the active game. */
export function monStat(set: MonSet, stat: StatID) {
  const s = getSpecies(set.species);
  if (!s) return 0;
  if (MODE === 'champions') return statValue(s.baseStats[stat], stat, set.sp[stat], set.nature);
  try { const p = makePokemon(set); return stat === 'hp' ? p.maxHP() : p.rawStats[stat]; } catch { return 0; }
}

export function makePokemon(set: MonSet, overrides?: {sp?: Partial<SP>; nature?: string}, extra?: Partial<SP>) {
  const boosts = set.boosts || extra ? {...(set.boosts || {}), ...(extra || {})} : undefined;
  if (MODE === 'classic') {
    return new Pokemon(gen, set.species, {
      boosts: boosts as any,
      level: levelOf(set), nature: set.nature as any, evs: set.evs || emptySP(), ivs: set.ivs || {hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31},
      ability: (set.ability || undefined) as any, item: (set.item || undefined) as any, status: (set.status || '') as any,
    });
  }
  const sp = {...set.sp, ...(overrides?.sp || {})};
  return new Pokemon(gen, set.species, {
    boosts: boosts as any,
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
  crit: boolean; helpingHand: boolean;
  fainted: number; // the attacker's fainted teammates: Last Respects and Supreme Overlord
  rageHits: number; // times the attacker has been hit: Rage Fist
  battery: boolean; powerSpot: boolean; steelySpirit: boolean; flowerGift: boolean; charge: boolean; // from the attacker's ally, or Charge
  swordRuin: boolean; beadsRuin: boolean; tabletsRuin: boolean; vesselRuin: boolean; // a Ruin ability elsewhere on the field
  reflect: boolean; lightScreen: boolean; auroraVeil: boolean; friendGuard: boolean;
  stealthRock: boolean; spikes: number;
  badges: number; // Gen 2-3 games: badges held by Team A (the player)
  trickRoom?: boolean; // slower Pokémon move first (turn order only)
  tailwind?: boolean; tailwindDef?: boolean; // Tailwind on the attackers' / defenders' side (Speed x2)
}
export const defaultField = (): FieldState => ({
  gameType: 'Doubles', weather: '', terrain: '', gravity: false, magicRoom: false, wonderRoom: false,
  crit: false, helpingHand: false, fainted: 0, rageHits: 0,
  battery: false, powerSpot: false, steelySpirit: false, flowerGift: false, charge: false,
  swordRuin: false, beadsRuin: false, tabletsRuin: false, vesselRuin: false,
  reflect: false, lightScreen: false, auroraVeil: false, friendGuard: false, stealthRock: false, spikes: 0, badges: 0,
  tailwind: false, tailwindDef: false, trickRoom: false,
});

function toField(f: FieldState) {
  return new Field({
    gameType: f.gameType, weather: (f.weather === 'Snow' && (gen.num || 9) >= 3 && (gen.num || 9) <= 8 ? 'Hail' : f.weather || undefined) as any, terrain: (f.terrain || undefined) as any,
    isGravity: f.gravity, isMagicRoom: f.magicRoom, isWonderRoom: f.wonderRoom,
    isSwordOfRuin: !!f.swordRuin, isBeadsOfRuin: !!f.beadsRuin, isTabletsOfRuin: !!f.tabletsRuin, isVesselOfRuin: !!f.vesselRuin,
    attackerSide: {isHelpingHand: f.helpingHand, isBattery: !!f.battery, isPowerSpot: !!f.powerSpot, isSteelySpirit: !!f.steelySpirit,
      isFlowerGift: !!f.flowerGift, isCharge: !!f.charge},
    defenderSide: {isReflect: f.reflect, isLightScreen: f.lightScreen, isAuroraVeil: f.auroraVeil, isFriendGuard: f.friendGuard,
      isSR: f.stealthRock, spikes: f.spikes},
  });
}

// ---------- Type effectiveness ----------
const ABILITY_IMMUNE: Record<string, string> = {
  levitate: 'Ground', eelevate: 'Ground', flashfire: 'Fire', waterabsorb: 'Water', stormdrain: 'Water', dryskin: 'Water', voltabsorb: 'Electric',
  lightningrod: 'Electric', motordrive: 'Electric', sapsipper: 'Grass', eartheater: 'Ground', wellbakedbody: 'Fire',
};
export function effectiveness(atkType: string, defTypes: readonly string[], ability = '') {
  const ab = id(ability);
  if (ABILITY_IMMUNE[ab] === atkType) return 0;
  let m = 1;
  for (const t of defTypes) m *= (gen.types.get(id(atkType) as any)?.effectiveness as any)[t] ?? 1;
  if (ab === 'thickfat' && (atkType === 'Fire' || atkType === 'Ice')) m *= 0.5;
  if ((ab === 'heatproof' || ab === 'waterbubble') && atkType === 'Fire') m *= 0.5;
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

function flattenRolls(d: any): number[] {
  if (typeof d === 'number') return [d];
  if (Array.isArray(d) && Array.isArray(d[0])) return d[0].map((_: number, i: number) => d.reduce((s: number, x: number[]) => s + x[i], 0));
  return d as number[];
}

function hazardDamage(p: Pokemon, f: FieldState) {
  if (id(p.ability || '') === 'magicguard' || id(p.item || '') === 'heavydutyboots') return 0;
  let dmg = 0;
  if (f.stealthRock) dmg += Math.floor(p.maxHP() * effectiveness('Rock', p.types) / 8);
  const grounded = !p.types.includes('Flying' as any) && !['levitate', 'eelevate'].includes(id(p.ability || '')) || f.gravity;
  if (f.spikes && grounded) dmg += Math.floor(p.maxHP() / [0, 8, 6, 4][f.spikes]);
  return dmg;
}

// ---------- Defender items that change how many hits a KO takes ----------
/** Healing and resist items the KO counts account for (damage per hit is unchanged). */
export interface KOItems { eot: number; pinch: {at: number; heal: number} | null; resistType: string | null; label: string;
  /** Weather at the end of each turn, before the item: minus for sand / hail chip, plus for Rain Dish, Ice Body and the like. */
  wx?: number }

/** End-of-turn weather HP change for a Pokémon: sandstorm and hail chip (1/16), Rain Dish / Ice Body (+1/16), Dry Skin (+1/8 rain, -1/8 sun),
 *  Solar Power (-1/8 sun). Snow (Gen 9 and Champions) does no chip. Returns [hp change, label] or null. */
export function weatherEot(set: MonSet, maxHP: number, weather?: FieldState['weather']): [number, string] | null {
  const g = gen.num || 9, sp = getSpecies(set.species);
  if (!weather || !sp || (g === 1)) return null;
  const types = sp.types as string[], ab = id(set.ability || ''), item = id(set.item || '');
  const ab3 = g >= 3 ? ab : '';
  const n16 = Math.max(1, Math.floor(maxHP / 16)), n8 = Math.max(1, Math.floor(maxHP / 8));
  const guard = ab3 === 'magicguard' || (g >= 5 && ab3 === 'overcoat') || (g >= 6 && item === 'safetygoggles');
  const hail = weather === 'Snow' && g >= 3 && g <= 8;
  if (weather === 'Sand') {
    if (guard || types.some(t => t === 'Rock' || t === 'Ground' || t === 'Steel') || ['sandveil', 'sandrush', 'sandforce'].includes(ab3)) return null;
    return [-n16, 'sandstorm chip'];
  }
  if (weather === 'Snow') {
    if (g >= 4 && ab3 === 'icebody') return [n16, 'Ice Body'];
    if (!hail || guard || types.includes('Ice') || ab3 === 'snowcloak' || (g >= 8 && ab3 === 'slushrush')) return null;
    return [-n16, 'hail chip'];
  }
  if (weather === 'Rain') { if (ab3 === 'dryskin') return [n8, 'Dry Skin']; if (ab3 === 'raindish') return [n16, 'Rain Dish']; return null; }
  if (weather === 'Sun' && (ab3 === 'dryskin' || ab3 === 'solarpower') && !guard) return [-n8, ab3 === 'dryskin' ? 'Dry Skin' : 'Solar Power'];
  return null;
}
const RESIST_BERRIES: Record<string, string> = {'Chilan Berry': 'Normal', 'Occa Berry': 'Fire', 'Passho Berry': 'Water', 'Wacan Berry': 'Electric',
  'Rindo Berry': 'Grass', 'Yache Berry': 'Ice', 'Chople Berry': 'Fighting', 'Kebia Berry': 'Poison', 'Shuca Berry': 'Ground', 'Coba Berry': 'Flying',
  'Payapa Berry': 'Psychic', 'Tanga Berry': 'Bug', 'Charti Berry': 'Rock', 'Kasib Berry': 'Ghost', 'Haban Berry': 'Dragon', 'Colbur Berry': 'Dark',
  'Babiri Berry': 'Steel', 'Roseli Berry': 'Fairy'};
const PINCH_BERRIES = ['Figy Berry', 'Wiki Berry', 'Mago Berry', 'Aguav Berry', 'Iapapa Berry'];
/** Grassy Terrain heals grounded Pokémon 1/16 at the end of each turn (Gen 6+). */
export function terrainHeal(set: MonSet, maxHP: number, terrain?: FieldState['terrain'], gravity?: boolean): number {
  const sp = getSpecies(set.species), item = id(set.item || '');
  if (terrain !== 'Grassy' || !sp || ((gen.num || 9) > 0 && (gen.num || 9) < 6)) return 0;
  const grounded = gravity || item === 'ironball' || !((sp.types as string[]).includes('Flying') || ['levitate', 'eelevate'].includes(id(set.ability || '')) || item === 'airballoon');
  return grounded ? Math.max(1, Math.floor(maxHP / 16)) : 0;
}
export function koItems(set: MonSet, maxHP: number, weather?: FieldState['weather'], terrain?: FieldState['terrain'], gravity?: boolean): KOItems | null {
  let it = itemKO(set, maxHP);
  const w = weatherEot(set, maxHP, weather), g = terrainHeal(set, maxHP, terrain, gravity);
  const none = {eot: 0, pinch: null, resistType: null, label: ''};
  if (w) it = it ? {...it, wx: w[0], label: `${it.label} + ${w[1]}`} : {...none, label: w[1], wx: w[0]};
  // Weather chip comes first; the terrain heal then lands with Leftovers-style healing.
  if (g) it = it ? {...it, eot: it.eot + g, label: `${it.label} + Grassy Terrain`} : {...none, eot: g, label: 'Grassy Terrain heal'};
  return it;
}
function itemKO(set: MonSet, maxHP: number): KOItems | null {
  const item = set.item || '', g = gen.num || 9, sp = getSpecies(set.species);
  if (!item || id(set.ability || '') === 'klutz') return null;
  const none = {eot: 0, pinch: null, resistType: null};
  if (item === 'Leftovers') return {...none, eot: Math.max(1, Math.floor(maxHP / 16)), label: 'Leftovers'};
  if (item === 'Black Sludge') return {...none, eot: (sp?.types.includes('Poison') ? 1 : -2) * Math.max(1, Math.floor(maxHP / 16)), label: 'Black Sludge'};
  if (item === 'Sitrus Berry') return {...none, pinch: {at: Math.floor(maxHP / 2), heal: g <= 3 ? 30 : Math.floor(maxHP / 4)}, label: item};
  if (item === 'Oran Berry' || item === 'Berry') return {...none, pinch: {at: Math.floor(maxHP / 2), heal: 10}, label: item};
  if (item === 'Gold Berry') return {...none, pinch: {at: Math.floor(maxHP / 2), heal: 30}, label: item};
  if (item === 'Berry Juice') return {...none, pinch: {at: Math.floor(maxHP / 2), heal: 20}, label: item};
  if (PINCH_BERRIES.includes(item)) return {...none, label: item, pinch: g >= 8 ? {at: Math.floor(maxHP / 4), heal: Math.floor(maxHP / 3)}
    : g === 7 ? {at: Math.floor(maxHP / 4), heal: Math.floor(maxHP / 2)} : {at: Math.floor(maxHP / 2), heal: Math.floor(maxHP / 8)}};
  if (RESIST_BERRIES[item]) return {...none, resistType: RESIST_BERRIES[item], label: item};
  return null;
}

/** Like koInfo, but follows the defender's HP hit by hit: the first hit can use different rolls (a resist berry),
 *  a pinch berry heals once when HP drops to its threshold, and Leftovers-style items heal between hits (one hit per turn). */
function koInfoItems(first: number[], rolls: number[], hp: number, maxHP: number, it: KOItems): {n: number; p: number} | null {
  if (!rolls.length || Math.max(first[first.length - 1], rolls[rolls.length - 1]) <= 0) return null;
  if (hp <= 0) return {n: 0, p: 1};
  // state key: hp * 2 + (pinch berry used ? 1 : 0); KO'd mass is tracked separately
  let dist = new Map<number, number>([[hp * 2, 1]]);
  let ko = 0;
  for (let n = 1; n <= 12; n++) {
    const rs = n === 1 ? first : rolls;
    const next = new Map<number, number>();
    for (const [k, p] of dist) {
      const cur = k >> 1; let used = k & 1;
      for (const r of rs) {
        const q = p / rs.length;
        let h = cur - r;
        if (h <= 0) { ko += q; continue; }
        if (it.pinch && !used && h <= it.pinch.at) { h = Math.min(maxHP, h + it.pinch.heal); used = 1; }
        if (it.wx) { h = Math.min(maxHP, h + it.wx); if (h <= 0) { ko += q; used = k & 1; continue; } }
        if (it.eot) h = Math.min(maxHP, h + it.eot);
        if (h <= 0) { ko += q; used = k & 1; continue; }
        const key = h * 2 + used;
        next.set(key, (next.get(key) || 0) + q);
        used = k & 1;
      }
    }
    dist = next;
    if (ko > 1e-9) return {n, p: Math.min(1, ko)};
    if (!dist.size) break;
  }
  return {n: 13, p: 1};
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

export function koText(k: CaseResult['ko']) {
  if (!k) return 'no damage';
  if (k.n > 12) return 'no KO within 12 hits';
  const name = k.n === 1 ? 'OHKO' : `${k.n}HKO`;
  return k.p >= 1 ? `guaranteed ${name}` : `${(k.p * 100).toFixed(1)}% chance to ${name}`;
}

// ---------- Per-defender bulk profiles ----------
export interface Bulk { hpSP: number; sp: number; plus: boolean; label: string; hp: number; def: number; spd: number; exact?: boolean; crit?: boolean;
  /** A whole spread and nature (a common Pikalytics spread that sits between the grid's columns). */
  full?: {sp: Partial<SP>; nature: string} }
/** Classic games: defenders are exact sets, shown as a normal roll and a crit. */
export function exactProfiles(defSet: MonSet): Bulk[] {
  if (!getSpecies(defSet.species)) return [];
  const b = {hpSP: 0, sp: 0, plus: false, hp: monStat(defSet, 'hp'), def: monStat(defSet, 'def'), spd: monStat(defSet, 'spd'), exact: true};
  return [{...b, label: 'Damage'}, {...b, label: 'Crit', crit: true}];
}
/** Classic games, or Champions with "Exact sets" on: the defender's own set. Otherwise the 8 spread columns. */
export const defenderProfiles = (d: MonSet, exact = false) => (MODE === 'classic' || exact ? exactProfiles(d) : bulkProfiles(d));
/** An extra grid column for one whole spread and nature. */
export function fullBulk(defSet: MonSet, sp: Partial<SP>, nature: string, label: string): Bulk | null {
  const s = getSpecies(defSet.species);
  if (!s) return null;
  return {hpSP: sp.hp || 0, sp: 0, plus: false, label, full: {sp, nature},
    hp: statValue(s.baseStats.hp, 'hp', sp.hp || 0, nature), def: statValue(s.baseStats.def, 'def', sp.def || 0, nature), spd: statValue(s.baseStats.spd, 'spd', sp.spd || 0, nature)};
}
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

export interface Hit { min: number; max: number; hp: number; hazard: number; ko: {n: number; p: number} | null; minPct: number; maxPct: number; statValue: number;
  /** A resist berry (Shuca, Occa ...): the damage of the hits after the first, which the berry no longer halves.
   *  min/max/minPct/maxPct are then the first hit's, with the berry. */
  later?: {min: number; max: number; minPct: number; maxPct: number};
  /** For a guaranteed OHKO: still guaranteed through +1 (1) or +2 (2) Def/SpD (the stat the move hits). */
  boostKO?: 0 | 1 | 2 }
export interface MoveVsDef { stat: 'def' | 'spd'; hits: Hit[]; desc: string; avgPct: number; immune: boolean; itemNote?: string;
  /** The move's type as it lands, when an ability or move changes it (Liquid Voice, Pixilate, Dragonize, Weather Ball...). */
  type?: string }

// ---------- Badge boosts (Gen 2-3 in-game battles, player's side only) ----------
// Gen 3 (pokeemerald/pokefirered ShouldGetStatBadgeBoost): x1.1 to Atk at badge 1, Spe at 3, Def at 5, SpA/SpD at 7,
//   applied to the stat before items and stages, as Dynamic Calc's badge checkboxes do.
// Gen 2 (pokecrystal BadgeStatBoosts/BadgeTypeBoosts, as Emi's Calc models Crystal Kaizo+): x1.125 to stats after
//   stat stages (skipped when a crit ignores stages), and x1.125 damage for each type whose badge is held.
interface BadgeRules { mult: number; stats: Partial<Record<StatID, number>>; types: Record<string, number>; max: number }
const CK_TYPES = ['Flying', 'Bug', 'Normal', 'Ghost', 'Fighting', 'Ice', 'Steel', 'Dragon', 'Electric', 'Psychic', 'Poison', 'Grass',
  'Rock', 'Water', 'Fire', 'Ground'];
export function badgeRules(): BadgeRules | null {
  if (MODE !== 'classic' || !PACK) return null;
  if (gen.num === 3) return {mult: 1.1, stats: {atk: 1, spe: 3, def: 5, spa: 7, spd: 7}, types: {}, max: 8};
  if (gen.num === 2 && PACK.id === 'ckplusxp') return {mult: 1.125, stats: {}, types: {Dragon: 1, Water: 2, Fighting: 3, Ice: 4}, max: 8};
  if (gen.num === 2) return {mult: 1.125, stats: {atk: 1, spe: 3, spa: 6, spd: 6, def: 7}, types: Object.fromEntries(CK_TYPES.map((t, i) => [t, i + 1])), max: 16};
  return null;
}
function applyStatBadges(p: Pokemon, set: MonSet, field: FieldState) {
  const rules = badgeRules();
  if (!rules || !set.player || !field.badges) return;
  for (const [k, need] of Object.entries(rules.stats) as [StatID, number][]) {
    if (field.badges < need) continue;
    if (gen.num === 2) { if (k === 'spe') p.stats.spe = Math.floor(p.stats.spe * rules.mult); } // Gen 2 damage: see gen2BadgeRolls
    else { p.rawStats[k] = Math.floor(p.rawStats[k] * rules.mult); p.stats[k] = Math.floor(p.stats[k] * rules.mult); }
  }
}
/** In-battle Speed, including badge boosts. */
/** Held items that change the Speed stat itself (not move order, like Quick Claw). */
/** Held items that multiply a stat, for the card's stat column: Choice Band / Specs, Assault Vest, Eviolite (not fully evolved),
 *  and the Speed items. Returns [multiplier, item] or null. */
export function itemStatMod(set: MonSet, k: StatID): [number, string] | null {
  const item = set.item || '';
  if (!item || id(set.ability || '') === 'klutz') return null;
  if (k === 'spe') { const m = itemSpeedMod(set); return m !== 1 ? [m, item] : null; }
  if (k === 'atk' && item === 'Choice Band') return [1.5, item];
  if (k === 'spa' && item === 'Choice Specs') return [1.5, item];
  if (k === 'spd' && item === 'Assault Vest') return [1.5, item];
  if ((k === 'def' || k === 'spd') && item === 'Eviolite' && (getSpecies(set.species) as any)?.nfe) return [1.5, item];
  return null;
}
export function itemSpeedMod(set: MonSet) {
  switch (set.item) {
    case 'Choice Scarf': return 1.5;
    case 'Iron Ball': case 'Macho Brace': case 'Power Anklet': case 'Power Band': case 'Power Belt': case 'Power Bracer':
    case 'Power Lens': case 'Power Weight': return 0.5;
    case 'Quick Powder': return set.species === 'Ditto' ? 2 : 1;
    default: return 1;
  }
}
export const withItemSpeed = (spe: number, set: MonSet) => Math.floor(spe * itemSpeedMod(set));
/** Speed from the field: weather / terrain abilities (Swift Swim, Chlorophyll, Sand Rush, Slush Rush, Surge Surfer),
 *  Quick Feet, Protosynthesis / Quark Drive on Speed, and Tailwind on that side. As in Smogon's getFinalSpeed. */
export function fieldSpeedMod(set: MonSet, field: FieldState, side: 'atk' | 'def' = 'atk') {
  const w = field.weather, t = field.terrain, ab = set.ability || '';
  let m = 1;
  if ((ab === 'Swift Swim' && w === 'Rain') || (ab === 'Chlorophyll' && w === 'Sun') || (ab === 'Sand Rush' && w === 'Sand') ||
      (ab === 'Slush Rush' && w === 'Snow') || (ab === 'Surge Surfer' && t === 'Electric')) m *= 2;
  else if (ab === 'Quick Feet' && set.status) m *= 1.5;
  // Unburden: once its item is gone (take it off the card), Speed doubles.
  else if (ab === 'Unburden' && !set.item) m *= 2;
  else if ((ab === 'Protosynthesis' && (w === 'Sun' || set.item === 'Booster Energy')) || (ab === 'Quark Drive' && (t === 'Electric' || set.item === 'Booster Energy'))) {
    const st = (['atk', 'def', 'spa', 'spd', 'spe'] as StatID[]).map(k => staged(monStat(set, k), set.boosts?.[k]));
    if (st[4] > Math.max(...st.slice(0, 4))) m *= 1.5;
  }
  if (side === 'atk' ? field.tailwind : field.tailwindDef) m *= 2;
  return m;
}
/** A Speed stat (after stages) with its item and the field applied. */
export const finalSpeed = (spe: number, set: MonSet, field: FieldState, side: 'atk' | 'def' = 'atk') =>
  Math.floor(spe * itemSpeedMod(set) * fieldSpeedMod(set, field, side));
export function battleSpeed(set: MonSet, field: FieldState, side: 'atk' | 'def' = 'atk') {
  let spe: number;
  try { const p = makePokemon(set); applyStatBadges(p, set, field); spe = p.stats.spe; } catch { spe = monStat(set, 'spe'); }
  // Speed stage: x(2+n)/2 up, x2/(2+n) down (Gen 1-2 round to a table, close enough for turn order).
  return finalSpeed(staged(spe, set.boosts?.spe), set, field, side);
}

const GSC_TYPE_ORDER = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug',
  'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel'];
const GSC_ITEM_TYPE: Record<string, string> = {'Black Belt': 'Fighting', BlackGlasses: 'Dark', 'Black Glasses': 'Dark', Charcoal: 'Fire',
  'Dragon Scale': 'Dragon', 'Hard Stone': 'Rock', Magnet: 'Electric', 'Metal Coat': 'Steel', 'Miracle Seed': 'Grass', 'Mystic Water': 'Water',
  NeverMeltIce: 'Ice', 'Never-Melt Ice': 'Ice', 'Pink Bow': 'Normal', 'Polkadot Bow': 'Normal', 'Poison Barb': 'Poison', 'Sharp Beak': 'Flying',
  SilverPowder: 'Bug', 'Silver Powder': 'Bug', 'Soft Sand': 'Ground', 'Spell Tag': 'Ghost', TwistedSpoon: 'Psychic', 'Twisted Spoon': 'Psychic'};
const GSC_STAGES = [25, 28, 33, 40, 50, 66, 100, 150, 200, 250, 300, 350, 400];
/** Gen 2 damage rolls with badge boosts: Smogon's gen12.ts steps (MIT) with pokecrystal's badge boosts where the game
 *  applies them: stat badges after stat stages, the type badge after weather and before STAB.
 *  Returns null for moves it doesn't model (those fall back to Smogon without badges). */
export function gen2BadgeRolls(attacker: Pokemon, defender: Pokemon, move: Move, field: any,
  badge: {atk?: number; def?: number; type?: number}): number[] | null {
  if (move.hits > 1 || !move.bp || move.named('Flail', 'Reversal', 'Present', 'Pain Split', 'Seismic Toss', 'Night Shade',
    'Dragon Rage', 'Sonic Boom', 'Psywave', 'Super Fang', 'Triple Kick')) return null;
  const types = [...defender.types].sort((a, b) => GSC_TYPE_ORDER.indexOf(a) - GSC_TYPE_ORDER.indexOf(b));
  const chart: any = gen.types.get(id(move.type));
  const eff = types.reduce((m: number, t: string) => m * (chart?.effectiveness[t] ?? 1), 1);
  if (eff === 0) return [0];
  const physical = move.category === 'Physical';
  const as = physical ? 'atk' : 'spa', ds = physical ? 'def' : 'spd';
  const staged = (p: Pokemon, k: StatID) => Math.floor(p.rawStats[k] * GSC_STAGES[(p.boosts[k] || 0) + 6] / 100);
  let at = staged(attacker, as), df = staged(defender, ds);
  const ignoreMods = move.isCrit && attacker.boosts[as]! <= defender.boosts[ds]!;
  if (ignoreMods) { at = attacker.rawStats[as]; df = defender.rawStats[ds]; } else {
    if (badge.atk) at = Math.floor(at * badge.atk);
    if (badge.def) df = Math.floor(df * badge.def);
    if (physical && attacker.hasStatus('brn')) at = Math.floor(at / 2);
  }
  if (move.named('Explosion', 'Self-Destruct')) df = Math.floor(df / 2);
  if (!ignoreMods) {
    if (physical && field.defenderSide.isReflect) df *= 2;
    else if (!physical && field.defenderSide.isLightScreen) df *= 2;
  }
  if ((attacker.named('Pikachu') && attacker.hasItem('Light Ball') && !physical) ||
      (attacker.named('Cubone', 'Marowak') && attacker.hasItem('Thick Club') && physical)) at *= 2;
  if (at > 255 || df > 255) { at = Math.floor(at / 4) % 256; df = Math.floor(df / 4) % 256; }
  if (defender.named('Ditto') && defender.hasItem('Metal Powder')) df = Math.floor(df * 1.5);
  let d = Math.floor(Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * Math.max(1, at) * move.bp) / Math.max(1, df)) / 50);
  if (move.isCrit) d *= 2;
  const itemType = attacker.item === 'Dragon Fang' ? undefined : attacker.item === 'Dragon Scale' ? 'Dragon' : GSC_ITEM_TYPE[attacker.item || ''];
  if (itemType === move.type) d = Math.floor(d * 1.1);
  d = Math.min(997, d) + 2;
  if ((field.hasWeather('Sun') && move.hasType('Fire')) || (field.hasWeather('Rain') && move.hasType('Water'))) d = Math.floor(d * 1.5);
  else if ((field.hasWeather('Sun') && move.hasType('Water')) || (field.hasWeather('Rain') && (move.hasType('Fire') || move.named('Solar Beam')))) d = Math.floor(d / 2);
  if (badge.type) d = Math.floor(d * badge.type);
  if (move.hasType(...attacker.types)) d = Math.floor(d * 1.5);
  d = Math.floor(d * eff);
  const out: number[] = [];
  for (let i = 217; i <= 255; i++) out.push(Math.max(1, Math.floor((d * i) / 255)));
  return out;
}

/** The type and power a move lands with for this attacker on this field (Pixilate, Liquid Voice, Dragonize, Weather Ball,
 *  Mega Sol, Terrain Pulse...), or null when it's the same as listed. Worked out by Smogon's calc against a stand-in target. */
export function landedMove(atkSet: MonSet, moveName: string, field: FieldState | null): {type: string; bp: number} | null {
  const mv = getMove(moveName);
  if (!atkSet.species || !mv || (mv.category || 'Status') === 'Status') return null;
  try {
    const attacker = makePokemon(atkSet), target = makePokemon({...emptySet(), species: atkSet.species});
    const r: any = calculate(gen, attacker, target, new Move(gen, moveName), toField(field || defaultField()));
    // Power only for moves whose power comes from the attacker's side (not the stand-in target's weight, item or status).
    const ownBP = ['weatherball', 'terrainpulse', 'acrobatics'].includes(id(moveName)) || (r.move?.type || mv.type) !== mv.type;
    const type = r.move?.type || mv.type, bp = ownBP ? r.rawDesc?.moveBP ?? r.move?.bp ?? mv.basePower : mv.basePower;
    return type !== mv.type || bp !== mv.basePower ? {type, bp} : null;
  } catch { return null; }
}

export function calcMoveVsDefender(atkSet: MonSet, defSet: MonSet, moveName: string, field: FieldState, bulks: Bulk[]): MoveVsDef | null {
  if (!atkSet.species || !defSet.species || !moveName) return null;
  const mv = getMove(moveName);
  if (!mv || (mv.category || 'Status') === 'Status') return null;
  try {
    const attacker = makePokemon(atkSet);
    applyStatBadges(attacker, atkSet, field);
    const rules = badgeRules();
    const has = (need?: number) => !!rules && need != null && need <= field.badges;
    const gscBadge = (d: MonSet, stat: 'def' | 'spd') => gen.num !== 2 || !rules || !field.badges ? null : {
      atk: atkSet.player && has(rules.stats[mv.category === 'Physical' ? 'atk' : 'spa']) ? rules.mult : 0,
      def: d.player && has(rules.stats[stat]) ? rules.mult : 0,
      type: atkSet.player && has(rules.types[mv.type]) ? rules.mult : 0,
    };
    if (field.fainted) attacker.alliesFainted = Math.min(5, field.fainted); // Supreme Overlord
    // Moves whose power grows over a battle: 50 more for each fainted teammate (Last Respects) or each hit taken (Rage Fist).
    const grow = id(moveName) === 'lastrespects' ? Math.min(5, field.fainted || 0) : id(moveName) === 'ragefist' ? Math.min(6, field.rageHits || 0) : 0;
    const opts = grow ? {overrides: {basePower: 50 + 50 * grow}} : {};
    const move = new Move(gen, moveName, {isCrit: field.crit, ...opts} as any);
    const critMove = new Move(gen, moveName, {isCrit: true, ...opts} as any);
    const stat = ((move as any).overrideDefensiveStat || (move.category === 'Physical' ? 'def' : 'spd')) as 'def' | 'spd';
    const f = toField(field);
    let desc = '', itemNote = '', landed = '';
    const hits = bulks.map((b, i) => {
      const nature = b.plus ? PLUS_NATURE[stat] : 'Hardy';
      const defender = b.exact ? makePokemon(defSet) : b.full ? makePokemon(defSet, {nature: b.full.nature, sp: {...emptySP(), ...b.full.sp}})
        : makePokemon(defSet, {nature, sp: {hp: b.hpSP, def: stat === 'def' ? b.sp : 0, spd: stat === 'spd' ? b.sp : 0}});
      applyStatBadges(defender, defSet, field);
      const mvUsed = b.crit ? critMove : move;
      const r = calculate(gen, attacker, defender, mvUsed, f);
      if (i === 0) landed = (r as any).move?.type || '';
      const gb = gscBadge(defSet, stat);
      if (gb && (gb.atk || gb.def || gb.type)) { const rolls = gen2BadgeRolls(attacker, defender, mvUsed.clone(), f, gb); if (rolls) r.damage = rolls; }
      let rolls = flattenRolls(r.damage).slice().sort((x, y) => x - y);
      const hp = defender.maxHP(), hazard = hazardDamage(defender, field), eff = Math.max(1, hp - hazard);
      const it = koItems(defSet, hp, field.weather, field.terrain, field.gravity);
      let ko: {n: number; p: number} | null;
      let shown = rolls, later: Hit['later'];
      if (!it) ko = koInfo(rolls, eff);
      else {
        let first = rolls;
        if (it.resistType) {
          // Smogon halves every hit for a resist berry; it is eaten on the first hit, so later hits use the plain rolls.
          const plainDef = defender.clone(); plainDef.item = undefined as any;
          const plain = flattenRolls(calculate(gen, attacker, plainDef, mvUsed, f).damage).slice().sort((x, y) => x - y);
          if (plain.join() !== rolls.join()) {
            first = rolls; rolls = plain; itemNote = `${it.label}: first hit only`;
            // Show the first hit as it lands (halved by the berry), and keep the later hits for the tooltip.
            shown = first;
            later = {min: plain[0], max: plain[plain.length - 1], minPct: plain[0] / eff * 100, maxPct: plain[plain.length - 1] / eff * 100};
          }
        } else itemNote = `${it.label} counted`;
        ko = koInfoItems(first, rolls, eff, hp, it);
      }
      // A guaranteed OHKO: is it still guaranteed after the defender's Def / SpD goes up one or two stages?
      let boostKO: 0 | 1 | 2 = 0;
      if (ko && ko.n === 1 && ko.p >= 1) {
        const stillOHKO = (up: number) => {
          const d2 = defender.clone(); d2.boosts[stat] = Math.min(6, (d2.boosts[stat] || 0) + up);
          const r2 = flattenRolls(calculate(gen, attacker, d2, mvUsed, f).damage).slice().sort((x, y) => x - y);
          const k2 = it ? koInfoItems(r2, r2, eff, hp, it) : koInfo(r2, eff);
          return !!k2 && k2.n === 1 && k2.p >= 1;
        };
        if (stillOHKO(1)) boostKO = stillOHKO(2) ? 2 : 1;
      }
      if (i === 0 || !b.exact && !b.full && i === bulks.filter(x => !x.full).length - 1) {
        desc = r.desc();
        if (it && itemNote) desc = desc.split(' -- ')[0] + ' -- ' + koText(ko) + ` (${it.resistType ? it.label + ' eaten on the first hit' : 'after ' + it.label})`;
      }
      return {min: shown[0], max: shown[shown.length - 1], hp, hazard, ko, later,
        minPct: shown[0] / eff * 100, maxPct: shown[shown.length - 1] / eff * 100, statValue: defender.stats[stat], boostKO};
    });
    const immune = hits.every(h => h.max <= 0);
    return {stat, hits, desc, immune, itemNote: itemNote || undefined, type: landed && landed !== mv.type ? landed : undefined, avgPct: hits.reduce((s, h) => s + (h.minPct + h.maxPct) / 2, 0) / hits.length};
  } catch { return null; }
}
