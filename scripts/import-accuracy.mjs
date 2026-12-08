// Builds src/data/accuracy.json (move name -> accuracy, or true for moves that never miss)
// from Pokémon Showdown's data/moves.ts. The file is read as text and parsed line by line; it is never executed.
import {writeFileSync} from 'node:fs';
const url = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/moves.ts';
const text = await (await fetch(url)).text();
const out = {};
let acc = null, name = null;
for (const line of text.split('\n')) {
  if (/^\t\S.*: \{$/.test(line)) { acc = null; name = null; continue; }
  let m;
  if ((m = line.match(/^\t\taccuracy: (true|\d+),$/))) acc = m[1] === 'true' ? true : +m[1];
  else if ((m = line.match(/^\t\tname: "(.+)",$/))) name = m[1];
  else if (line === '\t},' && name && acc !== null) out[name] = acc;
}
if (Object.keys(out).length < 800) throw new Error(`Only ${Object.keys(out).length} moves parsed`);
writeFileSync(new URL('../src/data/accuracy.json', import.meta.url), JSON.stringify(out));
console.log(`Wrote accuracy for ${Object.keys(out).length} moves`);
