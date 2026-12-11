// Sun/Moon or Ultra Sun/Ultra Moon trainers from the game's own data (scripts/data/<game>-trainers.json, written by
// read-gen7-trainers.mjs from the player's RomFS dump): every Pokémon's real IVs, EVs, nature, ability, item and moves.
//   node scripts/import-gen7-trainers.mjs usum
//   node scripts/import-gen7-trainers.mjs sm
// The pack's bosses (from the league data) get their teams from the trainer of the same name and team. Regular
// trainers are added on their routes: Ultra Sun/Moon's by trainer number, from the places of Photonic Sun's trainers
// (an Ultra Sun hack that keeps the game's trainer numbers; scripts/data/usum-trainer-places.json, from
// github.com/fikryjawhari/thor-dex-guides), used only where the name there is the same; Sun/Moon's by the Ultra
// Sun/Moon trainer of the same name (the closest in level when there are several). Others stay off the Nuzlocke page.
import fs from 'node:fs';
const game = process.argv[2];
if (!['sm', 'usum'].includes(game)) { console.error('usage: node scripts/import-gen7-trainers.mjs sm|usum'); process.exit(1); }
const read = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const PACK = new URL(`../src/packs/${game}.json`, import.meta.url);
const dump = read(`./data/${game}-trainers.json`), places = read('./data/usum-trainer-places.json');
// Serebii's location pages: each trainer by name and team (scripts/read-serebii-alola.py).
const serebii = read('./data/serebii-alola-trainers.json').filter(t => t.game === game || t.game === 'both');
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALOLA = new Set('rattata raticate raichu sandshrew sandslash vulpix ninetales diglett dugtrio meowth persian geodude graveler golem grimer muk exeggutor marowak'.split(' '));
const SILVALLY = 'Normal Fighting Flying Poison Ground Rock Bug Ghost Steel Fire Water Grass Electric Psychic Ice Dragon Dark Fairy'.split(' ');
// The game's species and form number → the calc's name.
const calcName = (s, f) => {
  if (!f) return s;
  if (ALOLA.has(id(s))) return `${s}-Alola`;
  const named = {Lycanroc: ['', 'Midnight', 'Dusk'], Oricorio: ['', 'Pom-Pom', "Pa'u", 'Sensu'], Basculin: ['', 'Blue-Striped'], Zygarde: ['', '10%'], Silvally: SILVALLY}[s];
  return named?.[f] ? `${s}-${named[f]}` : s; // cosmetic forms (Flabébé's colors, Minior's cores, Gastrodon East) are the plain species
};
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
// Spelled as the pack spells them: Nidoran♀ is Nidoran-F, and Gen 7's Vice Grip is Vise Grip.
const SPECIES = new Map(Object.keys(pack.species).map(s => [id(s.replace(/♀$/, '-F').replace(/♂$/, '-M')), s]));
const packSpecies = s => SPECIES.get(id(s.replace(/♀$/, '-F').replace(/♂$/, '-M'))) || s;
const MOVES = new Map(Object.keys(pack.moves).map(m => [id(m), m]));
const packMove = m => MOVES.get(id(m)) || MOVES.get(id(m.replace(/^Vice Grip$/, 'Vise Grip'))) || m;
const mons = t => t.team.map(m => ({s: packSpecies(calcName(m.species, m.form)), l: m.level, n: m.nature, a: m.ability, it: m.item || '', m: m.moves.map(packMove), iv: m.ivs, ev: m.evs}));
// Teams match by species (any form: the league data writes Silvally for Silvally-Fire) and level; failing that, by
// the trainer's name and species alone, the closest in levels (the league data has a few levels off by one).
const sp = s => id(s.split('-')[0]);
const key = ms => ms.map(m => `${sp(m.s)}@${m.l}`).sort().join(',');
const kind = ms => ms.map(m => sp(m.s)).sort().join(',');
pack.trainers = pack.trainers.filter(t => !t.reg); // what an earlier run (or the route-list import) added
const byKey = new Map();
for (const t of dump) { const k = key(mons(t)); byKey.set(k, [...(byKey.get(k) || []), t]); }
const used = new Set(), bossMiss = [];
let bosses = 0;
for (const t of pack.trainers) {
  const words = t.name.split(' · ')[0].split(/\s+/).map(id);
  const found = (byKey.get(key(t.mons)) || []).filter(d => !used.has(d.id));
  const lv = ms => ms.reduce((a, m) => a + m.l, 0);
  const d = found.find(d => words.includes(id(d.name))) || found[0]
    || dump.filter(d => !used.has(d.id) && words.includes(id(d.name)) && kind(mons(d)) === kind(t.mons))
      .sort((a, b) => Math.abs(lv(mons(a)) - lv(t.mons)) - Math.abs(lv(mons(b)) - lv(t.mons)))[0];
  if (!d) { bossMiss.push(t.name); continue; }
  used.add(d.id); t.mons = mons(d); bosses++;
}
// Where each trainer stands.
const usum = game === 'usum' ? dump : read('./data/usum-trainers.json');
const placeOf = new Map(places.map(p => [p.id, p]));
const usumAt = new Map(); // "Class Name" → [{loc, ace}]
for (const t of usum) { const p = placeOf.get(t.id), n = `${t.class} ${t.name}`; if (p && p.n === n) (usumAt.get(n) || usumAt.set(n, []).get(n)).push({id: t.id, loc: p.loc, ace: Math.max(...t.team.map(m => m.level))}); }
const area = loc => loc.replace(/ Mysteries$/, '').replace(/^The /, '').replace(/ \(Revisited\)$/, '').replace(/: Round 2$/, '');
const BOSSY = /^(Pokémon Trainer|Island Kahuna|Elite Four|Captain|Team Skull Boss|Aether President|Aether Foundation Branch Chief|Team Skull Admin|Champion|Pokémon Professor|Battle Legend|Team Rainbow Rocket|Ultra Recon Squad|Kantonian Gym Leader|Totem)/;
const SKIP = /^(Battle Tree|Festival Plaza|Eevee Users|Ultra Warp Ride|Battle Agency)/;
let added = 0, unplaced = 0;
for (const t of dump) {
  const n = `${t.class} ${t.name}`.trim();
  if (used.has(t.id) || BOSSY.test(n)) continue;
  const ace = Math.max(...t.team.map(m => m.level));
  const here = game === 'usum' ? (usumAt.get(n) || []).filter(p => p.id === t.id) : (usumAt.get(n) || []).sort((a, b) => Math.abs(a.ace - ace) - Math.abs(b.ace - ace));
  // Ultra Sun/Moon's Kantonian Gym in Malie City isn't among Photonic Sun's places.
  const tk = t.team.map(m => `${sp(m.species)}@${m.level}`).sort().join(',');
  const seen = serebii.filter(x => id(x.trainer) === id(n)), same = seen.filter(x => x.party.map(([s, l]) => `${sp(s)}@${l}`).sort().join(',') === tk);
  const loc = (same[0] || (seen.length === 1 ? seen[0] : null))?.loc || here[0]?.loc || (/^Kantonian Gym /.test(n) ? 'Malie City' : undefined);
  if (!loc || SKIP.test(loc)) { unplaced++; continue; }
  pack.trainers.push({id: `t${t.id}`, name: n, battle: t.battle === 'Singles' ? 'Singles' : 'Doubles', ar: area(loc), reg: 1, mons: mons(t)});
  added++;
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`${game}: game data on ${bosses} of the pack's ${bosses + bossMiss.length} trainers; ${added} regular trainers placed, ${unplaced} not placed.`);
if (bossMiss.length) console.log('No match:', bossMiss.join('; '));
