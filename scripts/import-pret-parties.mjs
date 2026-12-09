// Emerald and FireRed teams, checked against the pret decompilations' trainer_parties.h (pret/pokeemerald, pret/pokefirered).
// Dynamic Calc's backups list each trainer's Pokémon by species, so a team with two of a species (Black Belt Koji's
// two Machoke) loses one. This puts them back, in the game's party order, and reports teams that still don't match.
// Usage: node scripts/import-pret-parties.mjs <folder holding pokeemerald/ and pokefirered/ with src/data/trainer_parties.h>
import fs from 'node:fs';
const root = process.argv[2];
const id = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
for (const [pack, repo] of [['em', 'pokeemerald'], ['fr', 'pokefirered']]) {
  const file = `${root}/${repo}/src/data/trainer_parties.h`;
  if (!fs.existsSync(file)) continue;
  const byParty = new Map(fs.readFileSync(file, 'utf8').split('static const struct').slice(1)
    .map(b => [b.match(/(sParty_\w+)/)?.[1], [...b.matchAll(/\.lvl = (\d+),\s*\.species = SPECIES_(\w+)/g)].map(x => ({s: id(x[2]), l: +x[1]}))]));
  const parties = [...byParty.values()];
  // Trainers the story never battles: in trainers.h but in no map script (Emerald's Red and Leaf, FireRed's leftover
  // Hoenn trainers). Numbered ones are rematches, started from code rather than map scripts, so they stay.
  const used = new Set();
  const walk = d => { for (const f of fs.readdirSync(d, {withFileTypes: true})) { const p = `${d}/${f.name}`;
    if (f.isDirectory()) walk(p); else if (f.name.endsWith('.inc')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/TRAINER_[A-Z0-9_]+/g)) used.add(m[0]); } };
  for (const d of ['data/maps', 'data/scripts']) if (fs.existsSync(`${root}/${repo}/${d}`)) walk(`${root}/${repo}/${d}`);
  // Each trainer's map (its region map section, as Nuzlocke lists name areas), from the map scripts that battle it.
  const title = x => x.toLowerCase().split('_').map(w => (/^\d+$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
  const areaOf = new Map();
  const shared = new Map();
  if (fs.existsSync(`${root}/${repo}/data/scripts/trainers.inc`)) {
    let map = '';
    for (const line of fs.readFileSync(`${root}/${repo}/data/scripts/trainers.inc`, 'utf8').split('\n')) {
      const l = line.match(/^(\w+?)_EventScript_\w*::/); if (l) map = l[1];
      if (map && /trainerbattle/.test(line)) shared.set(map, (shared.get(map) || '') + line + '\n');
    }
  }
  for (const map of fs.readdirSync(`${root}/${repo}/data/maps`)) {
    const dir = `${root}/${repo}/data/maps/${map}`;
    if (!fs.existsSync(`${dir}/map.json`)) continue;
    const sec = JSON.parse(fs.readFileSync(`${dir}/map.json`, 'utf8')).region_map_section?.replace(/^MAPSEC_/, '');
    if (!sec || /^(NONE|DYNAMIC)$/.test(sec)) continue;
    const text = (fs.existsSync(`${dir}/scripts.inc`) ? fs.readFileSync(`${dir}/scripts.inc`, 'utf8') : '') + (shared.get(map) || '');
    for (const m of text.matchAll(/trainerbattle_(?!rematch)\w+\s+(TRAINER_[A-Z0-9_]+)/g)) if (!areaOf.has(m[1])) areaOf.set(m[1], title(sec));
  }
  const areaByParty = new Map();
  const story = new Set();
  for (const m of fs.readFileSync(`${root}/${repo}/src/data/trainers.h`, 'utf8').matchAll(/\[(TRAINER_[A-Z0-9_]+)\]\s*=\s*\{[^\[]*?\.party = \w+\((sParty_\w+)\)/g)) {
    if (areaOf.has(m[1]) && byParty.get(m[2])) { const k = byParty.get(m[2]).map(x => x.s + x.l).sort().join(','); if (!areaByParty.has(k)) areaByParty.set(k, areaOf.get(m[1])); }
    if (used.has(m[1]) || /_\d+$/.test(m[1])) story.add(byParty.get(m[2]) && byParty.get(m[2]).map(x => x.s + x.l).sort().join(','));
  }
  const setKey = ms => [...new Set(ms.map(m => m.s + m.l))].sort().join(',');
  const fullKey = ms => ms.map(m => m.s + m.l).sort().join(',');
  const bySet = new Map();
  for (const p of parties) bySet.set(setKey(p), [...(bySet.get(setKey(p)) || []), p]);
  const full = new Set(parties.map(fullKey));
  const path = new URL(`../src/packs/${pack}.json`, import.meta.url);
  const P = JSON.parse(fs.readFileSync(path, 'utf8'));
  let fixed = 0, odd = [];
  for (const t of P.trainers) {
    const mine = t.mons.map(m => ({s: id(m.s), l: m.l}));
    if (full.has(fullKey(mine))) continue;
    // Same Pokémon and levels; when two teams share them (Triathletes Jacob and Jasmine), the one that starts and ends alike.
    let cands = bySet.get(setKey(mine)) || [];
    const ends = cands.filter(c => c[0].s + c[0].l === mine[0].s + mine[0].l && c.at(-1).s + c.at(-1).l === mine.at(-1).s + mine.at(-1).l);
    if (ends.length) cands = ends;
    // Every game party with these Pokémon has the same line-up: take it.
    if (cands.length && cands.every(c => fullKey(c) === fullKey(cands[0]))) {
      t.mons = cands[0].map(c => ({...t.mons.find(m => id(m.s) === c.s && m.l === c.l)}));
      fixed++;
    } else odd.push(`${t.name}: ${fullKey(mine)}`);
  }
  let gone = 0;
  let placed = 0;
  for (const t of P.trainers) { delete t.ar; const a = areaByParty.get(fullKey(t.mons.map(m => ({s: id(m.s), l: m.l})))); if (a) { t.ar = a; placed++; } }
  console.log(`${pack}: ${placed} trainers placed on their map from the game's scripts`);
  for (const t of P.trainers) { delete t.x; if (!story.has(fullKey(t.mons.map(m => ({s: id(m.s), l: m.l}))))) { t.x = 1; gone++; } }
  fs.writeFileSync(path, JSON.stringify(P));
  console.log(`${pack}: ${gone} trainers aren't battled in the story (marked x, left off the Nuzlocke page)`);
  console.log(`${pack}: ${fixed} teams given back their repeated Pokémon; ${odd.length} don't match a game party${odd.length ? ':\n  ' + odd.slice(0, 20).join('\n  ') : ''}`);
}
