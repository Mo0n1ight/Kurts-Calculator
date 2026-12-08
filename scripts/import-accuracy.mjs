// Builds src/data/accuracy.json: move accuracy for today's games plus each older generation's differences,
// from Pokémon Showdown's data/moves.ts and data/mods/gen1-8 and champions/moves.ts.
// Files are read as text and parsed line by line; they are never executed. `true` means the move never misses.
import {writeFileSync} from 'node:fs';
const SD = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/';
const get = async path => { const r = await fetch(SD + path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.text(); };
/** id -> {name?, accuracy?} for each top-level entry of a moves.ts file. */
function parse(text) {
  const out = {};
  let cur = null;
  for (const line of text.split('\n')) {
    let m;
    if ((m = line.match(/^\t"?([a-z0-9]+)"?: \{$/))) { cur = out[m[1]] = {}; continue; }
    if (!cur) continue;
    if ((m = line.match(/^\t\taccuracy: (true|\d+),$/))) cur.accuracy = m[1] === 'true' ? true : +m[1];
    else if ((m = line.match(/^\t\tname: "(.+)",$/))) cur.name = m[1];
    else if (line === '\t},') cur = null;
  }
  return out;
}
const base = parse(await get('moves.ts'));
const name = id => base[id]?.name;
const out = {base: {}, gen: {}};
for (const [id, m] of Object.entries(base)) if (m.name && m.accuracy !== undefined) out.base[m.name] = m.accuracy;
if (Object.keys(out.base).length < 800) throw new Error('Too few moves parsed');
// Showdown's mods inherit downwards: gen 7 uses gen 8's changes unless it overrides them, and so on.
let inherited = {};
for (const g of [8, 7, 6, 5, 4, 3, 2, 1]) {
  const mod = parse(await get(`mods/gen${g}/moves.ts`));
  inherited = {...inherited};
  for (const [id, m] of Object.entries(mod)) if (m.accuracy !== undefined && name(id)) inherited[name(id)] = m.accuracy;
  out.gen[g] = Object.fromEntries(Object.entries(inherited).filter(([n, a]) => out.base[n] !== a));
}
const champ = parse(await get('mods/champions/moves.ts'));
out.champions = Object.fromEntries(Object.entries(champ).filter(([id, m]) => m.accuracy !== undefined && name(id)).map(([id, m]) => [name(id), m.accuracy]));
writeFileSync(new URL('../src/data/accuracy.json', import.meta.url), JSON.stringify(out));
console.log(`accuracy: ${Object.keys(out.base).length} moves; per-gen changes ${[1, 2, 3, 4, 5, 6, 7, 8].map(g => Object.keys(out.gen[g]).length).join('/')}; champions ${Object.keys(out.champions).length}`);
