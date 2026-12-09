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

// Gen 3 base games: the pret decompilations' map scripts name every trainer each map holds (pokeemerald, pokefirered).
// Usage adds: <folder holding sparse clones of pret/pokeemerald and pret/pokefirered (data/maps and src/data/trainers.h)>
import {readdirSync, existsSync} from 'node:fs';
const title = s => s.toLowerCase().split('_').map(w => (/^\d+$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
for (const [key, repo] of [['em', 'pokeemerald'], ['fr', 'pokefirered']]) {
  const base = `${process.argv[3] || root}/${repo}`;
  if (!existsSync(base)) continue;
  const th = readFileSync(`${base}/src/data/trainers.h`, 'utf8');
  const info = new Map();
  for (const m of th.matchAll(/\[(TRAINER_[A-Z0-9_]+)\]\s*=\s*\{([\s\S]*?)\n\s*\},/g)) {
    const cls = m[2].match(/\.trainerClass = TRAINER_CLASS_([A-Z0-9_]+)/)?.[1], nm = m[2].match(/\.trainerName = _\("([^"]*)"\)/)?.[1];
    if (cls && nm != null) info.set(m[1], `${title(cls)} ${nm.charAt(0) + nm.slice(1).toLowerCase()}|${m[1].replace(/^TRAINER_/, '')}`);
  }
  const areas = new Map();
  // pokefirered keeps most trainer scripts in data/scripts/trainers.inc, under labels that start with the map's name.
  const shared = new Map();
  if (existsSync(`${base}/data/scripts/trainers.inc`)) {
    let map = '';
    for (const line of readFileSync(`${base}/data/scripts/trainers.inc`, 'utf8').split('\n')) {
      const l = line.match(/^(\w+?)_EventScript_\w*::/); if (l) map = l[1];
      if (map && /trainerbattle/.test(line)) shared.set(map, (shared.get(map) || '') + line + '\n');
    }
  }
  for (const map of readdirSync(`${base}/data/maps`)) {
    const dir = `${base}/data/maps/${map}`;
    if (!existsSync(`${dir}/scripts.inc`) || !existsSync(`${dir}/map.json`)) continue;
    const sec = JSON.parse(readFileSync(`${dir}/map.json`, 'utf8')).region_map_section?.replace(/^MAPSEC_/, '');
    if (!sec || /^(NONE|DYNAMIC)$/.test(sec)) continue;
    const area = title(sec);
    const text = readFileSync(`${dir}/scripts.inc`, 'utf8') + (shared.get(map) || '');
    for (const m of text.matchAll(/trainerbattle_(?!rematch)\w+\s+(TRAINER_[A-Z0-9_]+)/g)) {
      const n = info.get(m[1]);
      if (!n) continue;
      const list = areas.get(area) || areas.set(area, []).get(area);
      if (!list.includes(n)) list.push(n);
    }
  }
  const out = [...areas];
  writeFileSync(new URL(`../src/nuzroutes/trainers-${key}.json`, import.meta.url), JSON.stringify(out));
  console.log(`trainers-${key}: ${out.length} areas, ${out.reduce((n, a) => n + a[1].length, 0)} trainers`);
}
