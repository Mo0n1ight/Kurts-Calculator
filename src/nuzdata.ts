// Nuzlocke data helpers (no React): area lists, met locations, evolution families and boss detection.
import {VERSION_GROUP} from './packgen';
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
// ---------- Rival teams that depend on the player's starter ----------
// Each generation's trio, grass/fire/water: the starter strong against trio[i] is trio[(i + 1) % 3], the weak one trio[(i + 2) % 3].
export const TRIOS = [['Bulbasaur', 'Charmander', 'Squirtle'], ['Chikorita', 'Cyndaquil', 'Totodile'], ['Treecko', 'Torchic', 'Mudkip'],
  ['Turtwig', 'Chimchar', 'Piplup'], ['Snivy', 'Tepig', 'Oshawott'], ['Chespin', 'Fennekin', 'Froakie'], ['Rowlet', 'Litten', 'Popplio'],
  ['Grookey', 'Scorbunny', 'Sobble'], ['Sprigatito', 'Fuecoco', 'Quaxly']];
// Rivals who take the starter weak to yours (Bianca in Black/White, Shauna, Hau, Hop); every other rival takes the strong one.
const ALL_STARTERS = TRIOS.flat().join('|');
const WEAK_RIVALS = new Set(['bianca', 'shauna', 'hau', 'hop']);
// The trainer without the rematch number, area and variant label: "Rival Silver4 - Starter 3" -> "rival silver".
export const baseName = (t: Trainer) => words(trainerLabel(t).replace(new RegExp(ALL_STARTERS, 'gi'), ' ').replace(/\s(?:·|@)\s.*$/, '').replace(/\|[^|]*\|/g, '').replace(/\s-\s.*$/, '')
  .replace(/[~#]?\d+(?:\.\d+)?/g, ' ')).filter(x => x !== 'starter').join(' ');
export interface StarterPlan { trio: string[]; rival: Map<number, {fam: number; weak: boolean}> }
/** Which of a game's trainers have a team that depends on the player's starter, and which starter each one has.
 *  A trainer counts when others of the same name have a different starter of the trio (Rival1 1 / 2 / 3). The starter
 *  is read from a label in the name ("|Grovyle|"), else from the one trio member in the team. */
export function starterPlan(trainers: Trainer[]): StarterPlan | null {
  let best: StarterPlan | null = null, bestN = 0;
  // Names that label a starter ("|Combusken|") settle the generation: Emerald Kaizo's rivals also carry Kanto and Johto starters.
  const labelled = TRIOS.filter(trio => trainers.some(t => { const lab = (t.name.match(/\|([^|]+)\|/) || [])[1]; return !!lab && trio.map(familyOf).includes(familyOf(lab)); }));
  for (const trio of labelled.length ? labelled : TRIOS) {
    const fams = trio.map(familyOf), labels = trio.map(x => tid(x));
    // The starter a label in the name names ("|Marshtomp|", "BrendanRoute103Torchic"), and the one trio member in the team.
    const labelOf = (t: Trainer) => {
      const lab = (t.name.match(/\|([^|]+)\|/) || [])[1];
      if (lab) { const f = fams.indexOf(familyOf(lab)); if (f >= 0) return f; }
      const w = tid(t.name); return labels.findIndex(l => w.includes(l));
    };
    const teamOf = (t: Trainer) => { const f = [...new Set(t.mons.map(m => fams.indexOf(familyOf(m.s))).filter(f => f >= 0))]; return f.length === 1 ? f[0] : -1; };
    const groups = new Map<string, number[]>();
    const multi = (t: Trainer) => new Set(t.mons.map(m => fams.indexOf(familyOf(m.s))).filter(f => f >= 0)).size > 1;
    trainers.forEach((t, i) => { if (labelOf(t) >= 0 || teamOf(t) >= 0 || multi(t)) { const k = baseName(t); groups.set(k, [...(groups.get(k) || []), i]); } });
    const rival = new Map<number, {fam: number; weak: boolean}>();
    for (const [k, list] of groups) {
      // A label names either the rival's starter (shift 0) or the player's (Inclement Emerald): the shift that agrees with the teams.
      const score = [0, 1, 2].map(d => list.filter(i => { const l = labelOf(trainers[i]), m = teamOf(trainers[i]); return l >= 0 && m >= 0 && (l + d) % 3 === m; }).length);
      const d = score.indexOf(Math.max(...score));
      const famOf = (i: number) => { const l = labelOf(trainers[i]); return l >= 0 ? (l + d) % 3 : teamOf(trainers[i]); };
      if (new Set(list.map(famOf).filter(f => f >= 0)).size < 2) continue;
      // Teams with every starter (CK+'s Victory Road rival) follow the numbering of the others: Rival1 1/2/3, 13/14/15.
      const num = (i: number) => +((trainerLabel(trainers[i]).replace(/\s(?:·|@|-)\s.*$/, '').match(/(\d+)\D*$/) || [])[1] ?? NaN);
      const known = list.filter(i => famOf(i) >= 0 && !isNaN(num(i)));
      const off = [0, 1, 2].find(o => known.length > 0 && known.every(i => (num(i) + o) % 3 === famOf(i)));
      const weak = k.split(' ').some(x => WEAK_RIVALS.has(x));
      for (const i of list) {
        const f = famOf(i) >= 0 ? famOf(i) : off !== undefined && !isNaN(num(i)) ? (num(i) + off) % 3 : -1;
        if (f >= 0) rival.set(i, {fam: f, weak});
      }
    }
    if (rival.size > bestN) { best = {trio, rival}; bestN = rival.size; }
  }
  return best;
}
/** Whether a starter-dependent trainer is the one met after picking trio[pick]. */
export const fitsStarter = (plan: StarterPlan | null, i: number, pick: number) => {
  const r = plan?.rival.get(i);
  return !r || pick < 0 || r.fam === (pick + (r.weak ? 2 : 1)) % 3;
};
// A version's lists leave out the other version's team (Omega Ruby has Team Magma's grunts, Alpha Sapphire Team Aqua's).
const OTHER_TEAM: Record<string, RegExp> = {'nr-or': /\bTeam Aqua\b/, 'nr-as': /\bTeam Magma\b/};
export const otherVersion = (t: Trainer, src: string) => !!OTHER_TEAM[src]?.test(t.name);
export const tKey = (t: Trainer) => `${t.id}|${t.name}`;
export const aceLevel = (t: Trainer) => Math.max(0, ...t.mons.map(m => m.l));
export const trainerLabel = (t: Trainer) => {
  const name = t.name.replace(/^Lvl -?\d+ /, '').replace(/_/g, ' ').trim()
    // Omega Ruby / Alpha Sapphire's league data names the rival "Rival" and Steven an Elite Four member.
    .replace(/^Rival Rival\b/, 'Rival May / Brendan').replace(/^Elite Four Steven · Pokémon Champion$/, 'Champion Steven · Pokémon League');
  // The place as the game's documentation names it, where that's known (Platinum Kaizo's Elite Four are in the Pokémon League).
  return t.pl ? name.replace(/ · .*?(?=\s*\(\(|$)/, ` · ${t.pl}`) : name;
};


// Calc games and official version groups -> their area list.
export const PACK_SRC: Record<string, string> = {
  hgss: 'nr-hg', sgss: 'nr-stormsilv', ster: 'nr-hg', ster117: 'nr-hg', garbgold: 'nr-hg', rg: 'nr-hg', pt: 'nr-pt', rp: 'nr-renplat', azure: 'nr-pt',
  pk: 'emi-pk', ckplus: 'emi-ckplus', ckplusxp: 'emi-ckplus', em: 'nr-em', ek: 'doc-ek', inc: 'nr-incem', 'inc-noev': 'nr-incem', navy: 'nr-em',
  roysaph: 'nr-saph', rs: 'nr-ruby', dp: 'nr-d', rb: 'nr-red', yel: 'nr-yel', gs: 'nr-gold', crys: 'nr-crys', fr: 'nr-fr', fro: 'nr-fr', bw: 'nr-bl', bb: 'nr-blaze', vw: 'nr-volt', vwplus: 'nr-volt', bw2: 'nr-bl2n', bb2: 'nr-blazevolt2_n',
  'bb2redux1-4': 'nr-blazevolt2_n', xy: 'nr-x', oras: 'nr-or', sm: 'nr-sun', usum: 'nr-usun', swsh: 'nr-sw', bdsp: 'nr-bd', sv: 'nr-sc', casc: 'nr-bl2n', pitch: 'nr-bl2n', w2k: 'nr-bl2n', ax: 'nr-x', exwy: 'nr-x', rrss: 'nr-rrss', pspm: 'nr-sun', lumi: 'nr-bd',
};
// The main-series games with trainer data, and which one an area list or PokeAPI version group belongs to.
export const MAINLINE = ['rb', 'yel', 'gs', 'crys', 'rs', 'em', 'fr', 'dp', 'pt', 'hgss', 'bw', 'bw2', 'xy', 'oras', 'sm', 'usum', 'swsh', 'bdsp', 'sv'];
const LIST_GAME: Record<string, string> = {red: 'rb', blue: 'rb', rb: 'rb', yel: 'yel', gold: 'gs', silv: 'gs', gsc: 'crys', crys: 'crys', ruby: 'rs', saph: 'rs', em: 'em',
  fr: 'fr', lg: 'fr', frlg: 'fr', d: 'dp', p: 'dp', dp: 'dp', pt: 'pt', plat: 'pt', hg: 'hgss', ss: 'hgss', bl: 'bw', wh: 'bw', bl2n: 'bw2', bl2c: 'bw2', wh2n: 'bw2', wh2c: 'bw2',
  b2w2: 'bw2', x: 'xy', y: 'xy', xy: 'xy', or: 'oras', as: 'oras', sun: 'sm', moon: 'sm', usun: 'usum', umoon: 'usum', sw: 'swsh', sh: 'swsh', bd: 'bdsp', sp: 'bdsp', bdsp: 'bdsp', sc: 'sv', vi: 'sv'};
export const gameForList = (src: string) => {
  if (src.startsWith('nr-')) return LIST_GAME[src.slice(3)] || '';
  if (src.startsWith('pa:')) { const vg = src.slice(3); return MAINLINE.find(id => VERSION_GROUP[id] === vg) || (vg === 'gold-silver' ? 'gs' : ''); }
  return '';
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
  // Vintage White isn't Drayano's, but it keeps Black/White's maps and trainer names, so his Black/White document places them.
  pt: 'rp', rp: 'rp', azure: 'rp', dp: 'rp', bw: 'bbvw', bb: 'bbvw', vw: 'bbvw', vwplus: 'bbvw',
  // The pret decompilations' map scripts (Emerald, FireRed), shared by hacks built on them.
  em: 'em', ek: 'em', navy: 'em', roysaph: 'em', inc: 'em', 'inc-noev': 'em', fr: 'fr', fro: 'fr',
};
/** The area a trainer's name carries ("Youngster Joey · Route 30", "Ace Trainer Allison - Chargestone Cave", "Grunt @ Slateport City"). */
export const nameArea = (name: string) => {
  const m = name.match(/\s(?:·|-|@)\s+([A-Z][^|]*?)\s*(?:\(.*)?$/);
  // "Rival Silver - Starter 3" names the rival's starter, not a place.
  return m && !/^Starter\b/.test(m[1]) ? m[1].trim() : '';
};
/** Area names as lists write them, reduced for matching: "Violet City ~ Violet City Gym" and "Route 32 (gauntlet)" -> "violetcity", "route32". */
// Accents and a leading "The" don't change a place ("Pokemon Tower" is "Pokémon Tower", "The Lost Tower" is "Lost Tower").
export const areaId = (name: string) => tid(name.split('~')[0].replace(/\([^)]*\)/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*the\s+/i, ''));
/** Trainer indices per area name, in the document's order, then trainers whose names carry their area. */
export function trainerAreas(trainers: Trainer[], doc: [string, string[]][] | null): [string, number[]][] {
  const used = new Set<number>(), out = new Map<string, number[]>();
  const add = (area: string, i: number) => { used.add(i); (out.get(area) || out.set(area, []).get(area)!).push(i); };
  // Emerald and FireRed trainers carry their map, read from the game's own scripts (scripts/import-pret-parties.mjs).
  // Those games' scripts are the whole story: a trainer they don't place (a gym leader's rematch) isn't tied to an area.
  trainers.forEach((t, i) => { if (t.ar) add(t.ar, i); });
  if (used.size) return [...out];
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
    // Hacks number some trainers out of story order (Storm Silver's "Executive Proton" is the late one, "Proton2" the
    // Slowpoke Well one), and documents list places in story order: weaker teams first, then the number.
    for (const m of [exact, loose, byConst]) for (const l of m.values()) l.sort((x, y) => aceLevel(trainers[x]) - aceLevel(trainers[y]) || num(x) - num(y) || x - y);
    const take = (list?: number[]) => { const i = list?.find(x => !used.has(x)); return i; };
    for (const [area, names] of doc) for (const entry of names) {
      // "Youngster Calvin|CALVIN_1": the display name, then the game's own constant (hacks like Inclement name trainers by it).
      const [n, k] = entry.split('|');
      const w = words(n);
      // A bare title ("Rival" in Storm Silver's document) names no one: the list's own rival battles place them.
      if (w.length < 2 && !k) continue;
      const i = take(exact.get(w.join(''))) ?? (k ? take(byConst.get(tid(k))) : undefined) ?? take(loose.get(`${w[0]}|${w[w.length - 1]}`));
      if (i != null) add(area, i);
    }
  }
  // Then the area in the name, then Serebii's location pages (sar: scripts/apply-serebii.mjs) for the rest.
  trainers.forEach((t, i) => { if (!used.has(i)) { const a = nameArea(t.name) || t.sar; if (a) add(a, i); } });
  return [...out];
}
/** Whether area id `a` starts with `b` as a whole name ("route204south" with "route204", but not "route204" with "route2"). */
export const within = (a: string, b: string) => !!b && a.startsWith(b) && !(/\d/.test(b.slice(-1)) && /\d/.test(a.charAt(b.length)));
/** The list's area for a trainer's area name: same name, one name inside the other ("Route 204 South"), or the same
 *  first word for gyms and buildings ("Azalea Gym" -> "Azalea Town"). byId maps areaId -> the list's key. */
// Places whose name doesn't start with their area's (Platinum Kaizo's Veilstone Warehouse is Team Galactic's HQ).
const ALIAS: Record<string, string | string[]> = {veilstonewarehouse: 'galactichq', galacticwarehouse: 'galactichq',
  magmahideout: 'teammagmahideout', aquahideout: 'teamaquahideout',
  // The games' own spellings and buildings, for lists that spell towns differently or leave a building out.
  vermilioncity: 'vermillioncity', fuchsiacity: 'fuschiacity', ssanne: ['vermilioncity', 'vermillioncity'], silphco: 'saffroncity', fightingdojo: 'saffroncity',
  gamecorner: 'celadoncity', rockethideout: 'celadoncity', oakslab: 'pallettown', radiotower: 'goldenrodcity', lighthouse: 'olivinecity',
  fastship: 'olivinecity', ssaqua: 'olivinecity', silvercave: 'mtsilver',
  // Nuzlocke Redux's Unova lists spell Icirrus "Iccirus".
  icirruscity: 'icciruscity', icirrusgym: 'icciruscity',
  // Drayano's Johto documents call Mahogany's hideout "Team Rocket HQ".
  teamrockethq: 'rockethideout',
  // FireRed's Sevii Islands: each island's routes and caves, for lists that list only the islands.
  treasurebeach: 'oneisland', kindleroad: 'oneisland', mtember: 'oneisland', bondbridge: 'threeisland', berryforest: 'threeisland',
  threeislandport: 'threeisland', icefallcave: 'fourisland', rocketwarehouse: 'fiveisland', fiveislandmeadow: 'fiveisland',
  memorialpillar: 'fiveisland', waterlabyrinth: 'fiveisland', resortgorgeous: 'fiveisland', lostcave: 'fiveisland',
  waterpath: 'sixisland', ruinvalley: 'sixisland', patternbush: 'sixisland', greenpath: 'sixisland', outcastisland: 'sixisland',
  alteringcave: 'sixisland', dottedhole: 'sixisland', sevaultcanyon: 'sevenisland', canyonentrance: 'sevenisland',
  tanobyruins: 'sevenisland', trainertower: 'sevenisland',
  // Platinum: the restaurant on Route 212; Nuzlocke Redux writes "Routes 219".
  sevenstarsrestaurant: 'route212', route219: 'routes219',
  // Team Galactic's HQ is in Veilstone City, for lists without the HQ.
  galactichq: 'veilstonecity', kantovictoryroad: 'victoryroad'};
export function findArea(byId: Map<string, string>, name: string): string | undefined {
  // A trainer document's second part of a place ("Route 16 1", "Nimbasa City 1") is that place.
  const part = name.match(/^(.*(?:\d|City|Town)) \d+$/);
  if (part) return findArea(byId, part[1]);
  const id = areaId(name), ids = [...byId.keys()];
  const hit = byId.get(id) ?? ids.find(x => within(x, id) || within(id, x));
  if (hit) return byId.get(hit) ?? hit;
  for (const alias of [ALIAS[id] || []].flat()) if (byId.has(alias)) return byId.get(alias);
  const first = words(name.split('~')[0])[0];
  if (!first || first.length < 4 || first === 'route') return undefined;
  // "Oreburgh Gym" is in Oreburgh City, not Oreburgh Gate or Mine.
  const fs = ids.filter(x => x.startsWith(first));
  const f = fs.find(x => /(city|town)$/.test(x)) ?? fs[0];
  return f ? byId.get(f) : undefined;
}

// ---------- Where each game's data comes from ----------
export interface SourceLink { what: string; label: string; url: string; note?: string }
const DOC_SITE: Record<string, SourceLink> = {
  sgss: {what: 'Trainer locations', label: "Drayano's Sacred Gold/Storm Silver docs (zhenga8533's wiki)", url: 'https://zhenga8533.github.io/sgss-wiki/'},
  rp: {what: 'Trainer locations', label: "Drayano's Renegade Platinum docs (zhenga8533's wiki)", url: 'https://zhenga8533.github.io/renegade-platinum-wiki/'},
  bbvw: {what: 'Trainer locations', label: "Drayano's Blaze Black/Volt White docs (zhenga8533's wiki)", url: 'https://zhenga8533.github.io/bbvw-wiki/'},
  em: {what: 'Trainer locations', label: "Emerald's map scripts (pret/pokeemerald)", url: 'https://github.com/pret/pokeemerald'},
  fr: {what: 'Trainer locations', label: "FireRed's map scripts (pret/pokefirered)", url: 'https://github.com/pret/pokefirered'},
};
// Automated checks of the trainer teams against the game's own data or its documentation (see tests/nuzlocke.test.ts).
const CHECKED: Record<string, string> = {
  em: "All 853 teams match Emerald's own party data (pret/pokeemerald).",
  fr: "622 of 643 teams match FireRed's party data (pret/pokefirered); the rest are leftover trainers the game never uses, left off this page.",
  sgss: "617 of 627 regular teams match Drayano's Sacred Gold trainer document.",
  rp: "768 of 778 regular teams match Drayano's Renegade Platinum trainer document.",
  ek: "Every battle is rebuilt from the Emerald Kaizo documentation (EK Mastersheet, and Rival Teams for all six player and starter choices), in battle order with its place. Dynamic Calc's data had split each team by level; abilities come from it and from EK Learnsets.",
  pk: "All 482 battles match the official Platinum Kaizo Docs sheet (its split tabs), Pokémon, levels, natures, abilities, items and moves, and so do all 505 species' stats, types and abilities (Personal tab). Battles are placed and ordered by the split tabs; areas and their wild Pokémon (grass, surfing, fishing) follow the Encounters tab.",
  bb: "264 of 273 regular teams match Drayano's Blaze Black/Volt White trainer document.",
  xy: "IVs are the game's own for the 54 boss teams and 268 regular trainers (a dump of Pokémon X's trainer data); the regular trainers are placed on their routes from Serebii's location pages. Natures aren't in the dump, so they're neutral.",
  oras: "Boss teams and 370 regular trainers, with the game's own IVs, abilities, items and moves (a pk3DS dump of Omega Ruby/Alpha Sapphire's trainer data, violll/pokemonDataTools). Regular trainers are placed on their routes from Bulbapedia's ORAS trainer tables, and Team Magma / Aqua Grunts from Waypoint's ORAS data, each version showing its own team. Natures aren't in the dump, so they're neutral; Match Call rematches are left out.",
  swsh: "IVs and natures are the game's own for 85 teams (every gym leader, Hop, Bede, Marnie and Leon, and many route trainers), from the trainer data of Spiderc's SwSh routing calc. Trainers its route skips (the Isle of Armor and Crown Tundra, Hop's first battle, Bede at Galar Mine No. 2) are assumed to have 31 IVs and neutral natures.",
  usum: "Every team is the game's own: IVs, EVs, natures, abilities, items and moves, read from a RomFS dumped from the game. 358 regular trainers are placed on their routes from Serebii's Alola location pages, and by trainer number from Photonic Sun's trainer places (an Ultra Sun hack that keeps the game's trainers). Totem battles aren't trainers, so they keep the league data's teams; the post-game Rainbow Rocket grunts aren't placed.",
  sm: "Every team is the game's own: IVs, EVs, natures, abilities, items and moves, read from a RomFS dumped from the game. 283 regular trainers are placed on their routes from Serebii's Alola location pages, or else where the Ultra Sun/Moon trainer of the same name stands. Totem battles aren't trainers, so they keep the league data's teams.",
  bdsp: "Boss teams from the league data; 439 regular trainers from Serebii's location pages, each on its route, with their Pokémon, levels, moves and items. IVs aren't on Serebii, so they're assumed to be 31 and natures neutral.",
  sv: "Boss teams from the league data; 297 regular trainers from Serebii's location pages, each on its route, with their Pokémon, levels, moves and items. IVs aren't on Serebii, so they're assumed to be 31 and natures neutral.",
};
// The hack's own documentation, where it's known.
const HACK_DOCS: Record<string, SourceLink[]> = {
  pk: [{what: 'Documentation', label: 'Platinum Kaizo Docs (official Google Sheet)', url: 'https://docs.google.com/spreadsheets/d/1y95UYKY9HNgZjUlbeZbQ3BWf5IqcFqAkmstC-OSa6vc/edit'},
    {what: 'Documentation', label: 'Platinum Kaizo trainer sheet, battle by battle (Owakeningowl)', url: 'https://github.com/Owakeningowl/platinum-kaizo-trainer-sheet'}],
};
const AREA_SITE: Record<string, SourceLink> = {
  'Nuzlocke Redux': {what: 'Areas and encounters', label: 'Nuzlocke Redux', url: 'https://nuzlocke-redux.vercel.app/'},
  "Emi's Calc": {what: 'Areas and encounters', label: "Emi's Calc", url: 'https://emi.dev/'},
};
/** Links to each source behind a game's Nuzlocke page, plus a search for the hack's documentation and a feedback link. */
export function sourcesFor(pack: {id: string; title: string; source: string} | null | undefined, areaFrom: string | undefined, title: string): SourceLink[] {
  const out: SourceLink[] = [];
  if (pack) {
    const dc = /Dynamic Calc/.test(pack.source), emi = /Emi/.test(pack.source), pret = pack.source.match(/^pret\/(\w+)/)?.[1];
    out.push({what: 'Trainer teams', label: dc ? `Dynamic Calc's ${pack.title} data` : emi ? `Emi's Calc ${pack.title} data` : pret ? `The ${pret} disassembly (the game's own data)` : pack.source,
      url: dc ? 'https://github.com/hzla/Dynamic-Calc' : emi ? 'https://github.com/emilyploszaj/emi.dev' : pret ? `https://github.com/pret/${pret}` : '', note: CHECKED[pack.id]});
    const doc = TRAINER_DOC[pack.id];
    if (doc && DOC_SITE[doc]) out.push(DOC_SITE[doc]);
  }
  if (areaFrom === 'PokeAPI') out.push({what: 'Areas and encounters', label: 'PokeAPI', url: 'https://pokeapi.co/'});
  else if (areaFrom && AREA_SITE[areaFrom]) out.push(AREA_SITE[areaFrom]);
  if (pack && HACK_DOCS[pack.id]) out.push(...HACK_DOCS[pack.id]);
  else if (title) out.push({what: 'Documentation', label: `Search for the ${title} documentation`, url: `https://www.google.com/search?q=${encodeURIComponent(`"${title}" documentation trainers`)}`});
  out.push({what: 'Found a mistake?', label: 'Report it on GitHub', url: `https://github.com/Mo0n1ight/Kurts-Calculator/issues/new?title=${encodeURIComponent(`Nuzlocke data: ${title}`)}`});
  return out.filter(s => s.url);
}
