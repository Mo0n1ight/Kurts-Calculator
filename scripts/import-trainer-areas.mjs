// Builds src/nuzroutes/trainers-*.json: which trainers stand in which area, for the Nuzlocke page's per-area trainer lists.
// Source: the trainer documents Drayano's hacks ship with ("Trainer Pokemon.txt" for Sacred Gold / Storm Silver and
// Renegade Platinum, "Trainer Rosters.txt" for Blaze Black / Volt White), as kept in the zhenga8533-archive wiki repos.
// Only trainer names and area names are kept. Vanilla HGSS and Platinum share their trainers' names and places.
// Usage: node scripts/import-trainer-areas.mjs <folder holding sgss-wiki, renegade-platinum-wiki and bbvw-wiki clones>
import {readFileSync, writeFileSync} from 'node:fs';
const root = process.argv[2];
if (!root) throw new Error('Pass the folder with the wiki clones');
const DOCS = [
  ['sgss', 'sgss-wiki/data/documentation/Trainer Pokemon.txt'],
  ['rp', 'renegade-platinum-wiki/data/documentation/Trainer Pokemon.txt'],
  ['bbvw', 'bbvw-wiki/src/files/Trainer Rosters.txt'],
];
for (const [key, file] of DOCS) {
  const lines = readFileSync(`${root}/${file}`, 'utf8').replace(/\r/g, '').split('\n');
  const areas = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i + 1].trim() !== '---' || !lines[i].trim() || /^[=-]/.test(lines[i])) continue;
    const area = lines[i].trim();
    const names = [];
    for (let j = i + 2; j < lines.length && lines[j].trim(); j++) {
      const l = lines[j].trim();
      // "Youngster Joey (!)           Rattata Lv. 7", "Youngster Jimmy: Hoothoot L7", "* Rival Bianca – 2"
      let name = l.startsWith('*') ? l.slice(1).replace(/\s+[–-]\s*\d+\s*$/, '') : l.includes(':') ? l.split(':')[0] : l.split(/\s{2,}/)[0];
      name = name.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
      if (name && !/^rematches$/i.test(name)) names.push(name);
    }
    if (names.length) areas.push([area, names]);
  }
  writeFileSync(new URL(`../src/nuzroutes/trainers-${key}.json`, import.meta.url), JSON.stringify(areas));
  console.log(`trainers-${key}: ${areas.length} areas, ${areas.reduce((n, a) => n + a[1].length, 0)} trainers`);
}
