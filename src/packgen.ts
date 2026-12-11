// Builds a Smogon-calc "Generation" for a ROM hack or older game from a data pack.
// The pack's species stats/types and move type/power/category override the base generation's data;
// everything else (weights, move flags, items, abilities) comes from Smogon's data for that gen,
// falling back to newer gens for Pokémon and moves the base gen doesn't have.
import {Generations} from '../vendor/smogon-calc/entry';
import type {GenerationNum} from '../vendor/smogon-calc/entry';

export interface PackMon { s: string; l: number; n: string; a: string; it: string; m: string[]; iv: number[]; ev: number[] }
export interface Trainer { id: number | string; name: string; battle: string; mons: PackMon[]; x?: number; reg?: number; ar?: string; sar?: string; pl?: string } // x: never battled in the story; reg: a regular trainer added by an import script; sar: its area from Serebii, used when nothing else places it; ar: its area, from the game's scripts or docs; pl: its place as the docs name it
export interface Pack {
  id: string; title: string; gen: number; source: string;
  species: Record<string, {t?: string[]; bs: number[]; ab?: string[]}>;
  moves: Record<string, [string, number, string]>;
  acc?: Record<string, number | true>; // move accuracy, when the game's data lists it
  trainers: Trainer[];
}
export interface PackInfo { id: string; title: string; gen: number; species: number; moves: number; trainers: number }

const toID = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;

export function packGeneration(pack: Pack): any {
  const base: any = Generations.get(pack.gen as GenerationNum);
  const fallbacks: any[] = [base, ...[9, 8, 7, 6].map(n => Generations.get(n as GenerationNum))];
  const find = (kind: 'species' | 'moves', id: string) => { for (const g of fallbacks) { const x = g[kind].get(id); if (x) return x; } return undefined; };

  // Hacks that add Fairy to a pre-Gen 6 game: keep the base chart and add Gen 6's Fairy matchups.
  const usesFairy = Object.values(pack.species).some(s => s.t?.includes('Fairy')) || Object.values(pack.moves).some(m => m[0] === 'Fairy' && m[1] > 0);
  const species = new Map<string, any>();
  for (const [name, p] of Object.entries(pack.species)) {
    const id = toID(name);
    const src = find('species', id);
    const ab: any = p.ab;
    const abList: string[] | undefined = Array.isArray(ab) ? ab : ab && typeof ab === 'object' ? Object.values(ab) : ab ? [ab] : undefined;
    const types = [...new Set((p.t?.length ? p.t : src?.types || ['Normal']).filter((t: string) => t && t !== '???'))];
    species.set(id, {
      ...(src || {kind: 'Species', weightkg: 50}),
      id, name,
      types: types.length ? types : ['Normal'],
      baseStats: Object.fromEntries(KEYS.map((k, i) => [k, p.bs[i] || 1])),
      abilities: abList?.length ? {0: abList[0]} : src?.abilities || {0: ''},
      packAbilities: abList ? [...new Set(abList.filter(a => a && typeof a === 'string'))] : undefined,
    });
  }

  // Pokémon that trainers use but the hack didn't list: take them from Smogon's data.
  for (const t of pack.trainers) for (const m of t.mons) {
    const id = toID(m.s);
    if (species.has(id)) continue;
    // Platinum's "glitched" forms (Rotom-Wash-Glitched etc.): the form's types with the base Pokémon's stats.
    const glitch = m.s.match(/^(.+)-Glitched$/);
    if (glitch) {
      const form = species.get(toID(glitch[1])) || find('species', toID(glitch[1]));
      const baseName = glitch[1].split('-')[0];
      const base = species.get(toID(baseName)) || find('species', toID(baseName));
      // Rotom's appliance types follow Dynamic Calc (Electric plus the appliance's type), as hacks like Renegade Platinum use.
      const ROTOM: Record<string, string> = {Heat: 'Fire', Wash: 'Water', Mow: 'Grass', Frost: 'Ice', Fan: 'Flying'};
      const app = glitch[1].match(/^Rotom-(\w+)$/);
      const types = app && ROTOM[app[1]] ? ['Electric', ROTOM[app[1]]] : form?.types;
      if (form && base) { species.set(id, {...form, id, name: m.s, types, baseStats: base.baseStats, otherFormes: undefined, baseSpecies: base.name}); continue; }
    }
    // Unknown forms (e.g. a hack's custom Mega): fall back to the base Pokémon's data under this name.
    const src = find('species', id) || species.get(toID(m.s.split('-')[0])) || find('species', toID(m.s.split('-')[0]));
    if (src) species.set(id, {...src, id, name: m.s});
  }

  const moves = new Map<string, any>();
  for (const m of base.moves) moves.set(m.id, m);
  for (const [name, [rawType, bp, cat]] of Object.entries(pack.moves)) {
    const id = toID(name);
    const src = find('moves', id);
    const type = rawType || src?.type || 'Normal';
    moves.set(id, {...(src || {kind: 'Move', flags: {}}), id, name, type: type === 'Fairy' && !usesFairy && !base.types.get('fairy') ? '???' : type, basePower: (bp ?? 0) <= 1 && src?.basePower > 1 ? src.basePower : bp || 0, category: cat || 'Status'});
  }

  let types = base.types;
  if (usesFairy && !base.types.get('fairy')) {
    const g6: any = Generations.get(6 as GenerationNum).types;
    const map = new Map<string, any>();
    for (const t of base.types) map.set(t.id, {...t, effectiveness: {...t.effectiveness, Fairy: g6.get(t.id)?.effectiveness.Fairy ?? 1}});
    map.set('fairy', g6.get('fairy'));
    types = {get: (id: string) => map.get(id), [Symbol.iterator]: () => map.values()};
  }

  return {
    num: pack.gen, abilities: base.abilities, items: base.items, natures: base.natures, types,
    species: {get: (id: string) => species.get(id), [Symbol.iterator]: () => species.values()},
    moves: {get: (id: string) => moves.get(id), [Symbol.iterator]: () => moves.values()},
    packMoveIds: new Set(Object.keys(pack.moves).map(toID)),
  };
}

// PokeAPI version group to read default (level-up) movesets from, for trainers whose moves aren't listed.
export const VERSION_GROUP: Record<string, string> = {
  xy: 'x-y', oras: 'omega-ruby-alpha-sapphire', sm: 'sun-moon', usum: 'ultra-sun-ultra-moon', swsh: 'sword-shield', bdsp: 'brilliant-diamond-shining-pearl', sv: 'scarlet-violet',
  rb: 'red-blue', yel: 'yellow', gs: 'gold-silver', crys: 'crystal', rs: 'ruby-sapphire', dp: 'diamond-pearl',
  em: 'emerald', ek: 'emerald', roysaph: 'emerald', navy: 'emerald', fr: 'firered-leafgreen', fro: 'firered-leafgreen',
  pt: 'platinum', rp: 'platinum', azure: 'platinum', hgss: 'heartgold-soulsilver', sgss: 'heartgold-soulsilver',
  ster: 'heartgold-soulsilver', ster117: 'heartgold-soulsilver', garbgold: 'heartgold-soulsilver', rg: 'heartgold-soulsilver',
  bw: 'black-white', bb: 'black-white', vw: 'black-white', vwplus: 'black-white',
  bw2: 'black-2-white-2', bb2: 'black-2-white-2', 'bb2redux1-4': 'black-2-white-2', casc: 'black-2-white-2', pitch: 'black-2-white-2', w2k: 'black-2-white-2',
  ax: 'x-y', exwy: 'x-y', rrss: 'omega-ruby-alpha-sapphire', pspm: 'sun-moon', inc: 'emerald', 'inc-noev': 'emerald', lumi: 'brilliant-diamond-shining-pearl',
};
