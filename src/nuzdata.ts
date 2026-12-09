// Nuzlocke data helpers (no React): area lists, met locations, evolution families and boss detection.
import ROUTES from './data/routes.json';
import type {Trainer} from './packgen';

export type Area = [number, string, number, string[]]; // location id, name, typical wild level, wild Pokémon (PokeAPI names)
export const R = ROUTES as unknown as {games: Record<string, Area[]>; met: Record<string, Record<string, [number, string]>>; family: Record<string, string>};
const tid = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const FAMILY = new Map(Object.entries(R.family).map(([k, v]) => [tid(k), tid(v)]));
/** The first stage of a Pokémon's evolution line, as an id (regional forms count as their species). */
export const familyOf = (species: string) => {
  const t = tid(species);
  if (FAMILY.has(t)) return FAMILY.get(t)!;
  const base = tid(species.split('-')[0]);
  return FAMILY.get(base) || base;
};

// ---------- Bosses ----------
const TITLES = new Set(['leader', 'elite', 'champion', 'rival', 'boss', 'admin', 'executive', 'kahuna', 'captain', 'totem']);
const NAMES = new Set(('brock misty surge erika koga janine sabrina blaine giovanni falkner bugsy whitney morty chuck jasmine pryce clair ' +
  'roxanne brawly wattson flannery norman winona tate liza juan sidney phoebe glacia drake wallace steven wally brendan may maxie archie tabitha shelly matt courtney ' +
  'roark gardenia maylene wake fantina byron candice volkner aaron bertha flint lucian cynthia cyrus mars jupiter saturn barry ' +
  'cilan chili cress lenora burgh elesa clay skyla brycen drayden iris roxie marlon shauntal marshal grimsley caitlin alder ghetsis colress cheren bianca hugh ' +
  'viola grant korrina ramos clemont valerie olympia wulfric malva siebold wikstrom drasna diantha lysandre ' +
  'hala olivia nanu hapu kahili molayne acerola hau gladion guzma lusamine lorelei bruno agatha lance karen will silver blue red').split(' '));
export const words = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z♀♂]+/).filter(Boolean);
// A title anywhere ("Leader Falkner", "Elite_Four Will"), or a known boss's name first ("Roxanne1", "WallyVR1") or after
// "Pkmn Trainer" ("Pkmn Trainer Lance"). A name alone after another class ("Beauty Valerie") is a regular trainer.
export const isBoss = (t: Trainer) => {
  const w = words(t.name).filter(x => x !== 'lvl');
  if (w[0] === 'boss' && w[1] === 'trainer') return false; // Black 2 / White 2's Pokémon World Tournament class
  return w.some(x => TITLES.has(x)) || NAMES.has(w[0]) || (w[0] === 'pkmn' && w[1] === 'trainer' && NAMES.has(w[2]));
};
const STARTERS = ('bulbasaur charmander squirtle chikorita cyndaquil totodile treecko torchic mudkip turtwig chimchar piplup snivy tepig oshawott ' +
  'chespin fennekin froakie rowlet litten popplio grookey scorbunny sobble sprigatito fuecoco quaxly').split(' ');
export const variantOf = (name: string) => {
  const n = name.match(/starter\s*(\d)/i);
  if (n) return `Starter ${n[1]}`;
  const w = words(name).find(x => STARTERS.includes(x));
  return w ? w[0].toUpperCase() + w.slice(1) : '';
};
export const tKey = (t: Trainer) => `${t.id}|${t.name}`;
export const aceLevel = (t: Trainer) => Math.max(0, ...t.mons.map(m => m.l));
export const trainerLabel = (t: Trainer) => t.name.replace(/^Lvl -?\d+ /, '').replace(/_/g, ' ').trim();


// Calc games and official version groups -> their area list.
export const PACK_SRC: Record<string, string> = {
  hgss: 'nr-hg', sgss: 'nr-stormsilv', ster: 'nr-hg', ster117: 'nr-hg', garbgold: 'nr-hg', rg: 'nr-hg', pt: 'nr-pt', rp: 'nr-renplat', azure: 'nr-pt',
  pk: 'emi-pk', ckplus: 'emi-ckplus', ckplusxp: 'emi-ckplus', em: 'nr-em', ek: 'nr-emkaizo', inc: 'nr-incem', 'inc-noev': 'nr-incem', navy: 'nr-em',
  roysaph: 'nr-saph', fr: 'nr-fr', fro: 'nr-fr', bw: 'nr-bl', bb: 'nr-blaze', vw: 'nr-volt', vwplus: 'nr-volt', bw2: 'nr-bl2n', bb2: 'nr-blazevolt2_n',
  'bb2redux1-4': 'nr-blazevolt2_n', casc: 'nr-bl2n', pitch: 'nr-bl2n', w2k: 'nr-bl2n', ax: 'nr-x', exwy: 'nr-x', rrss: 'nr-rrss', pspm: 'nr-sun', lumi: 'nr-bd',
};
export const VG_SRC: Record<string, string> = {
  'red-blue': 'nr-red', yellow: 'nr-yel', 'gold-silver': 'nr-gold', crystal: 'nr-crys', 'ruby-sapphire': 'nr-ruby', emerald: 'nr-em',
  'firered-leafgreen': 'nr-fr', 'diamond-pearl': 'nr-d', platinum: 'nr-pt', 'heartgold-soulsilver': 'nr-hg', 'black-white': 'nr-bl',
  'black-2-white-2': 'nr-bl2n', 'x-y': 'nr-x', 'omega-ruby-alpha-sapphire': 'nr-or', 'sun-moon': 'nr-sun', 'ultra-sun-ultra-moon': 'nr-usun', 'sword-shield': 'nr-sw',
};

// ---------- Which trainers stand in which area ----------
// Drayano's documents (see scripts/import-trainer-areas.mjs), shared by the base games and hacks that keep their trainers.
export const TRAINER_DOC: Record<string, string> = {
  hgss: 'sgss', sgss: 'sgss', rg: 'sgss', garbgold: 'sgss', ster: 'sgss', ster117: 'sgss',
  pt: 'rp', rp: 'rp', azure: 'rp', bw: 'bbvw', bb: 'bbvw', vw: 'bbvw', vwplus: 'bbvw',
  // The pret decompilations' map scripts (Emerald, FireRed), shared by hacks built on them.
  em: 'em', ek: 'em', navy: 'em', roysaph: 'em', inc: 'em', 'inc-noev': 'em', fr: 'fr', fro: 'fr',
};
/** The area a trainer's name carries ("Youngster Joey · Route 30", "Ace Trainer Allison - Chargestone Cave", "Grunt @ Slateport City"). */
export const nameArea = (name: string) => {
  const m = name.match(/\s(?:·|-|@)\s+([A-Z][^|]*?)\s*(?:\(.*)?$/);
  return m ? m[1].trim() : '';
};
/** Area names as lists write them, reduced for matching: "Violet City ~ Violet City Gym" and "Route 32 (gauntlet)" -> "violetcity", "route32". */
export const areaId = (name: string) => tid(name.split('~')[0].replace(/\([^)]*\)/g, ''));
/** Trainer indices per area name, in the document's order, then trainers whose names carry their area. */
export function trainerAreas(trainers: Trainer[], doc: [string, string[]][] | null): [string, number[]][] {
  const used = new Set<number>(), out = new Map<string, number[]>();
  const add = (area: string, i: number) => { used.add(i); (out.get(area) || out.set(area, []).get(area)!).push(i); };
  if (doc) {
    const exact = new Map<string, number[]>(), loose = new Map<string, number[]>(), byConst = new Map<string, number[]>();
    trainers.forEach((t, i) => {
      const plain = t.name.replace(/^Lvl -?\d+ /, '').replace(/\s(?:·|-|@)\s+[A-Z].*$/, '');
      const w = words(plain);
      const base = w.join('');
      (exact.get(base) || exact.set(base, []).get(base)!).push(i);
      const c = tid(plain); (byConst.get(c) || byConst.set(c, []).get(c)!).push(i);
      const k = `${w[0]}|${w[w.length - 1]}`;
      (loose.get(k) || loose.set(k, []).get(k)!).push(i);
    });
    // Among same-named trainers, first fights before rematches ("Youngster Calvin" or "...1" before "...2").
    const num = (i: number) => +(trainers[i].name.replace(/\s(?:·|-|@)\s+[A-Z].*$/, '').match(/(\d+)\s*$/)?.[1] || 1);
    for (const m of [exact, loose, byConst]) for (const l of m.values()) l.sort((x, y) => num(x) - num(y) || x - y);
    const take = (list?: number[]) => { const i = list?.find(x => !used.has(x)); return i; };
    for (const [area, names] of doc) for (const entry of names) {
      // "Youngster Calvin|CALVIN_1": the display name, then the game's own constant (hacks like Inclement name trainers by it).
      const [n, k] = entry.split('|');
      const w = words(n);
      const i = take(exact.get(w.join(''))) ?? (k ? take(byConst.get(tid(k))) : undefined) ?? take(loose.get(`${w[0]}|${w[w.length - 1]}`));
      if (i != null) add(area, i);
    }
  }
  trainers.forEach((t, i) => { if (!used.has(i)) { const a = nameArea(t.name); if (a) add(a, i); } });
  return [...out];
}
/** Whether area id `a` starts with `b` as a whole name ("route204south" with "route204", but not "route204" with "route2"). */
export const within = (a: string, b: string) => !!b && a.startsWith(b) && !(/\d/.test(b.slice(-1)) && /\d/.test(a.charAt(b.length)));
/** The list's area for a trainer's area name: same name, one name inside the other ("Route 204 South"), or the same
 *  first word for gyms and buildings ("Azalea Gym" -> "Azalea Town"). byId maps areaId -> the list's key. */
export function findArea(byId: Map<string, string>, name: string) {
  const id = areaId(name), ids = [...byId.keys()];
  const hit = byId.get(id) ?? ids.find(x => within(x, id) || within(id, x));
  if (hit) return byId.get(hit) ?? hit;
  const first = words(name.split('~')[0])[0];
  if (!first || first.length < 4 || first === 'route') return undefined;
  const f = ids.find(x => x.startsWith(first));
  return f ? byId.get(f) : undefined;
}
