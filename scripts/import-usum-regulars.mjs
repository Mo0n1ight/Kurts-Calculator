// Ultra Sun / Ultra Moon regular trainers, placed on their routes. Run after the league import:
//   node scripts/import-usum-regulars.mjs
// From scripts/data/usum-waypoint-trainers.json: the trainers of github.com/MattTheNub/waypoint
// (data/games/ultra-sun.toml and ultra-moon.toml, from Scotts-Thoughts/pokemon-data), with their place, Pokémon,
// abilities, natures, held items and moves. Those have no IVs, so 31 is assumed. They are the trainers along the
// main route, not every trainer in the game. Trainers the pack already has (captains, kahunas...) are left out.
import fs from 'node:fs';
const PACK = new URL('../src/packs/usum.json', import.meta.url);
const DATA = new URL('./data/usum-waypoint-trainers.json', import.meta.url);
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const key = ms => ms.map(m => `${id(m.s).replace(/^alolan(\w+)/, '$1alola')}@${m.l}`).sort().join(',');
// Waypoint's places → the Nuzlocke list's areas: the place before a comma or bracket ("Route 10, bus stop").
const area = loc => {
  const a = loc.replace(/^Outside /, '').replace(/\s*\(.*\)$/, '').split(',')[0].trim();
  return {'Hokulani Observatory': 'Mount Hokulani'}[a] || a;
};
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
pack.trainers = pack.trainers.filter(t => !t.reg); // a rerun replaces what an earlier run added
const have = new Set(pack.trainers.map(t => key(t.mons)));
let added = 0;
for (const [k, t] of JSON.parse(fs.readFileSync(DATA, 'utf8')).entries()) {
  if (/^(Captain|Island Kahuna|Elite Four|Champion|Kahuna)\b/.test(t.trainer) || have.has(key(t.team))) continue;
  // "Alolan Rattata" → Rattata-Alola, "Lycanroc (Midnight)" → Lycanroc-Midnight, "Basculin (Blue Striped)" → Basculin-Blue-Striped.
  const species = s => s.replace(/^Alolan (.+)$/, '$1-Alola').replace(/ \((.+)\)$/, (_, f) => '-' + f.replace(/ /g, '-'));
  pack.trainers.push({id: `w${k}`, name: t.trainer, battle: t.doubles ? 'Doubles' : 'Singles', ar: area(t.location), reg: 1,
    mons: t.team.map(m => ({s: species(m.s), l: m.l, n: m.n || 'Serious', a: m.a, it: m.it, m: m.m, iv: [31, 31, 31, 31, 31, 31], ev: [0, 0, 0, 0, 0, 0]}))});
  added++;
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`usum: ${added} regular trainers placed on their routes (${pack.trainers.length} trainers in all).`);
