// Builds src/data/savedata.json: the lookup tables the Box page needs to read Gen 3 and Gen 4 save files.
// Source: PokeAPI's CSV data (github.com/PokeAPI/pokeapi, data/v2/csv), parsed as plain CSV.
import {writeFileSync} from 'node:fs';
const base = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const csv = async f => {
  const text = await (await fetch(base + f)).text();
  const [head, ...rows] = text.trim().split('\n').map(l => l.replace(/\r$/, '').split(','));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const [species, exp, moves, items, itemIdx, monIdx, abilities] = await Promise.all(
  ['pokemon_species.csv', 'experience.csv', 'moves.csv', 'items.csv', 'item_game_indices.csv', 'pokemon_game_indices.csv', 'abilities.csv'].map(csv));
const out = {
  // national dex number -> PokeAPI identifier, growth rate
  species: Object.fromEntries(species.filter(s => +s.id <= 1025).map(s => [s.id, [s.identifier, +s.growth_rate_id]])),
  // growth rate -> experience needed for levels 1..100
  exp: {},
  moves: Object.fromEntries(moves.filter(m => +m.id < 10000).map(m => [m.id, m.identifier])),
  abilities: Object.fromEntries(abilities.filter(a => +a.id < 10000).map(a => [a.id, a.identifier])),
  items2: {}, items3: {}, items4: {}, items5: {}, items7: {},
  // Gen 1 internal species index -> national dex
  g1species: {},
  // Gen 3 internal species index -> national dex
  g3species: {},
};
for (const e of exp) (out.exp[e.growth_rate_id] ||= [])[+e.level - 1] = +e.experience;
const itemName = Object.fromEntries(items.map(i => [i.item_id ?? i.id, i.identifier]));
for (const r of itemIdx) {
  if (r.generation_id === '2') out.items2[r.game_index] = itemName[r.item_id];
  if (r.generation_id === '5') out.items5[r.game_index] = itemName[r.item_id];
  if (r.generation_id === '7') out.items7[r.game_index] = itemName[r.item_id];
  if (r.generation_id === '3') out.items3[r.game_index] = itemName[r.item_id];
  if (r.generation_id === '4') out.items4[r.game_index] = itemName[r.item_id];
}
for (const r of monIdx) if (r.version_id === '1' && +r.pokemon_id <= 151) out.g1species[r.game_index] = +r.pokemon_id;
for (const r of monIdx) if (r.version_id === '9' && +r.pokemon_id <= 386) out.g3species[r.game_index] = +r.pokemon_id;
if (Object.keys(out.g1species).length !== 151 || Object.keys(out.g3species).length !== 386 || Object.keys(out.items4).length < 400) throw new Error('Unexpected PokeAPI data');
writeFileSync(new URL('../src/data/savedata.json', import.meta.url), JSON.stringify(out));
console.log(`savedata: ${Object.keys(out.species).length} species, ${Object.keys(out.moves).length} moves, ${Object.keys(out.items3).length}/${Object.keys(out.items4).length} items`);
