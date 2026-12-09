// Builds src/data/routes.json: each game's areas with wild Pokémon, for the Nuzlocke encounter log,
// and each generation's "met location" numbers, so a loaded save can fill the log in.
// Source: PokeAPI's CSV data (github.com/PokeAPI/pokeapi, data/v2/csv), parsed as plain CSV.
// Pass a folder to read the CSVs from disk instead of downloading them.
import {readFileSync, writeFileSync} from 'node:fs';
const base = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const dir = process.argv[2];
const csv = async f => {
  const text = dir ? readFileSync(`${dir}/${f}`, 'utf8') : await (await fetch(base + f)).text();
  const [head, ...rows] = text.trim().split('\n').map(l => l.replace(/\r$/, '').split(','));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const [enc, slots, methods, versions, groups, areas, names, gameIdx, pokemon, locations, species] = await Promise.all(
  ['encounters.csv', 'encounter_slots.csv', 'encounter_methods.csv', 'versions.csv', 'version_groups.csv', 'location_areas.csv',
    'location_names.csv', 'location_game_indices.csv', 'pokemon.csv', 'locations.csv', 'pokemon_species.csv'].map(csv));

const vgOf = Object.fromEntries(versions.map(v => [v.id, v.version_group_id]));
const vgName = Object.fromEntries(groups.map(g => [g.id, g.identifier]));
const locOf = Object.fromEntries(areas.map(a => [a.id, a.location_id]));
const locName = {};
for (const n of names) if (n.local_language_id === '9') locName[n.location_id] = n.name;
const methodOf = Object.fromEntries(slots.map(s => [s.id, methods.find(m => m.id === s.encounter_method_id)?.identifier]));
const monName = Object.fromEntries(pokemon.map(p => [p.id, p.identifier]));
const regionOf = Object.fromEntries(locations.map(l => [l.id, l.region_id]));
// Encounters found by walking around (grass, caves): these set the area's place in the game.
const WILD = new Set(['walk', 'dark-grass', 'grass-spots', 'cave-spots', 'bridge-spots', 'rough-terrain',
  'yellow-flowers', 'purple-flowers', 'red-flowers', 'overworld', 'sos']);
// Games that start in Johto and visit Kanto later.
const JOHTO_FIRST = new Set(['gold-silver', 'crystal', 'heartgold-soulsilver']);
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : Infinity; };
const SKIP = new Set(['roaming-grass', 'roaming-water']);

const byGroup = {};
for (const e of enc) {
  const vg = vgName[vgOf[e.version_id]], loc = locOf[e.location_area_id], method = methodOf[e.encounter_slot_id];
  if (!vg || !loc || !locName[loc] || SKIP.has(method)) continue;
  const g = (byGroup[vg] ||= {});
  const a = (g[loc] ||= {mons: new Set(), wild: [], any: []});
  a.mons.add(monName[e.pokemon_id]);
  (WILD.has(method) ? a.wild : a.any).push(+e.min_level);
}
const out = {games: {}, met: {}, family: {}};
// Each evolved Pokémon's first stage, for the dupes clause (Pidgeotto counts as a Pidgey).
const from = Object.fromEntries(species.map(x => [x.id, x.evolves_from_species_id]));
const spName = Object.fromEntries(species.map(x => [x.id, x.identifier]));
for (const x of species) { let r = x.id; while (from[r]) r = from[r]; if (r !== x.id) out.family[x.identifier] = spName[r]; }
for (const [vg, locs] of Object.entries(byGroup)) {
  // Areas in rough game order: by the typical level of their wild Pokémon (water-only areas count a little later).
  const late = id => (JOHTO_FIRST.has(vg) && regionOf[id] === '1' ? 1 : 0);
  out.games[vg] = Object.entries(locs)
    .map(([id, a]) => ({id: +id, n: locName[id], lv: a.wild.length ? median(a.wild) : median(a.any) + 5, mons: [...a.mons].filter(Boolean).sort()}))
    .filter(a => !a.n.startsWith('Unknown'))
    .sort((x, y) => late(x.id) - late(y.id) || x.lv - y.lv || x.id - y.id)
    .map(a => [a.id, a.n, a.lv, a.mons]);
}
for (const r of gameIdx) if (locName[r.location_id]) (out.met[r.generation_id] ||= {})[r.game_index] = [+r.location_id, locName[r.location_id]];
if (!out.games['heartgold-soulsilver'] || Object.keys(out.met['4'] || {}).length < 200) throw new Error('Unexpected PokeAPI data');
writeFileSync(new URL('../src/data/routes.json', import.meta.url), JSON.stringify(out));
// PokeAPI's Pokémon ids by name (ids above 10000 are forms), so sprites load straight from PokeAPI's sprite repository.
const ids = {};
for (const p of pokemon) ids[p.identifier.replace(/[^a-z0-9]/g, '')] = +p.id;
writeFileSync(new URL('../src/data/spriteids.json', import.meta.url), JSON.stringify(ids));
console.log(`routes: ${Object.keys(out.games).length} games, ${Object.values(out.games).reduce((n, g) => n + g.length, 0)} areas`);
