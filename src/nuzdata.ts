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
const words = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);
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

