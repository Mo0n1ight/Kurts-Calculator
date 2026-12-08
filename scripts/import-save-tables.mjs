// Builds src/savetables/<pack>.json for ROM hacks whose saves don't use the official species/move/item numbering.
// Sources (read as text and JSON-parsed, never executed):
//  - HG-Engine hacks: the "includes" index tables in Dynamic Calc's backup data (github.com/hzla/Dynamic-Calc, backups/<id>.js)
//  - Inclement Emerald (pokeemerald-expansion): Dynamic Calc's js/save_constants/inclement.js
import {writeFileSync} from 'node:fs';
const DC = 'https://raw.githubusercontent.com/hzla/Dynamic-Calc/master/';
const get = async path => { const r = await fetch(DC + path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.text(); };
/** The JSON literal that starts at the first `open` after `from`, found by bracket matching outside strings. */
function literal(text, from, open = '{') {
  const close = open === '{' ? '}' : ']';
  let i = text.indexOf(open, from), depth = 0, str = false;
  const start = i;
  for (; i < text.length; i++) {
    const c = text[i];
    if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === open) depth++; else if (c === close && --depth === 0) break;
  }
  return JSON.parse(text.slice(start, i + 1).replace(/,(\s*[\]}])/g, '$1'));
}
const out = (id, data) => { writeFileSync(new URL(`../src/savetables/${id}.json`, import.meta.url), JSON.stringify(data)); console.log(`savetables/${id}.json`); };

for (const id of ['garbgold', 'rg']) {
  const inc = literal(await get(`backups/${id}.js`), 0).includes;
  if (!inc?.poks?.length) throw new Error(`${id}: no index tables`);
  out(id, {format: 'tables', poks: inc.poks, moves: inc.moves, abilities: inc.abilities, items: inc.items, growths: inc.growths});
}
const inc = await get('js/save_constants/inclement.js');
const at = name => inc.indexOf(name + ' =');
const growths = literal(inc, at('growths'), '{');
const table = {format: 'expansion', poks: literal(inc, at('emMons'), '['), moves: literal(inc, at('emMoves'), '['),
  growths: Object.fromEntries(Object.entries(growths).map(([k, v]) => [k, v.gr ?? 0])), shift: {above: 899, add: 7}};
for (const id of ['inc', 'inc-noev']) out(id, table);
