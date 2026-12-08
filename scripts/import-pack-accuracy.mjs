// Writes src/packacc/<id>.json (move -> accuracy, true = never misses) for Dynamic Calc games whose data lists
// accuracy (101 there means the move never misses). Emi's games get theirs from import-emi.ts.
// Backups are read as text and JSON-parsed, never executed.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
const DC = 'https://raw.githubusercontent.com/hzla/Dynamic-Calc/master/backups/';
const index = JSON.parse(readFileSync(new URL('../src/packs/index.json', import.meta.url), 'utf8'));
mkdirSync(new URL('../src/packacc/', import.meta.url), {recursive: true});
/** The first {...} object in the file, found by brace matching outside strings (backups can hold more than one). */
function firstObject(text) {
  let i = text.indexOf('{'), depth = 0, str = false;
  const start = i;
  for (; i < text.length; i++) {
    const c = text[i];
    if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) break;
  }
  return JSON.parse(text.slice(start, i + 1));
}
for (const {id} of index) {
  const r = await fetch(DC + id + '.js');
  if (!r.ok) continue; // not a Dynamic Calc game
  const text = await r.text();
  if (!text.includes('"accuracy"')) continue;
  const data = firstObject(text);
  const acc = {};
  for (const [name, m] of Object.entries(data.moves || {})) if (typeof m?.accuracy === 'number') acc[name] = m.accuracy > 100 ? true : m.accuracy;
  if (Object.keys(acc).length < 50) continue;
  writeFileSync(new URL(`../src/packacc/${id}.json`, import.meta.url), JSON.stringify(acc));
  console.log(`packacc/${id}.json: ${Object.keys(acc).length} moves`);
}
