// Emerald and FireRed natures, set from the game's own personality values (see pret-gen3.mjs). Dynamic Calc's data
// loses one of two same-species Pokémon, and the copy put back (import-pret-parties.mjs) carried its twin's nature;
// this gives each Pokémon the nature the game actually builds.
// Usage: node scripts/pret-gen3-natures.mjs <folder holding pokeemerald/ and pokefirered/>
import fs from 'node:fs';
import {readGen3} from './pret-gen3.mjs';
const root = process.argv[2];
const id = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
for (const [pack, repo] of [['em', 'pokeemerald'], ['fr', 'pokefirered']]) {
  if (!fs.existsSync(`${root}/${repo}`)) continue;
  const T = readGen3(`${root}/${repo}`);
  const path = new URL(`../src/packs/${pack}.json`, import.meta.url), P = JSON.parse(fs.readFileSync(path, 'utf8'));
  let same = 0, changed = 0, mons = 0, none = 0;
  for (const t of P.trainers) {
    const k = t.mons.map(m => id(m.s) + m.l).join(','), nm = id(t.name.split(' · ')[0]).replace(/\d+$/, '');
    const gs = T.filter(g => g.mons.map(m => id(m.species) + m.lvl).join(',') === k && g.name && nm.endsWith(id(g.name)));
    // Several game trainers with this name and team (rematches): only when they agree.
    if (!gs.length || gs.some(g => g.mons.some((m, i) => m.nature !== gs[0].mons[i].nature))) { none++; continue; }
    const diff = t.mons.filter((m, i) => m.n !== gs[0].mons[i].nature).length;
    if (!diff) { same++; continue; }
    t.mons.forEach((m, i) => { m.n = gs[0].mons[i].nature; }); changed++; mons += diff;
  }
  fs.writeFileSync(path, JSON.stringify(P));
  console.log(`${pack}: ${same} teams already right, ${changed} teams fixed (${mons} Pokémon), ${none} not matched to one game trainer`);
}
