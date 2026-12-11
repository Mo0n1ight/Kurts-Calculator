// Omega Ruby / Alpha Sapphire regular trainers, placed on their routes. Run after the league import and
// apply-dump-ivs.mjs oras:
//   node scripts/import-oras-regulars.mjs
// Where each trainer stands comes from Bulbapedia's ORAS trainer tables (scripts/data/oras-bulbapedia-trainers.json,
// saved by github.com/LiderMorti00/SuperEmerald, tools/sfr/data/oras_trainers.json); their Pokémon, abilities, items,
// moves and IVs from the game's own trainer data (scripts/data/oras-trainer-dump.txt). A trainer is matched to the dump
// by name and team (species and levels). Rematches (Match Call) are left out, and so are trainers the pack already has.
// Bulbapedia's tables leave out most Team Magma / Aqua Grunts: those come from the grunt list in
// scripts/data/oras-grunts.json (each version's grunts and where they stand, taken from github.com/MattTheNub/waypoint,
// data/games/omega-ruby.toml and alpha-sapphire.toml).
import fs from 'node:fs';
const PACK = new URL('../src/packs/oras.json', import.meta.url);
const WHERE = new URL('./data/oras-bulbapedia-trainers.json', import.meta.url);
const DUMP = new URL('./data/oras-trainer-dump.txt', import.meta.url);
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const base = s => id(s).replace(/(meowstic|castform|wormadam|rotom|pikachu)\w*/, '$1');
// "======\n7 - Youngster Calvin\n======\nPokemon: 1\nZigzagoon (Lv. 4) @Oran Berry (Ability: Pickup) (Moves: A / B) IVs: All 0"
const dump = [];
for (const line of fs.readFileSync(DUMP, 'utf8').replace(/\r/g, '').split('\n')) {
  const h = line.match(/^(\d+) - (.+)$/); if (h) { dump.push({n: +h[1], name: h[2].trim(), mons: []}); continue; }
  const m = line.match(/^(.+?) \(Lv\. (\d+)\)\s*(?:@(.+?)\s*)?(?:\(Ability: (.+?)\)\s*)?(?:\(Moves: (.+?)\)\s*)?IVs: All (\d+)\s*$/);
  if (m && dump.length) dump[dump.length - 1].mons.push({s: m[1].trim(), l: +m[2], it: m[3] || '', a: m[4] || '', m: m[5] ? m[5].split(' / ') : [], iv: +m[6]});
}
const key = ms => ms.map(m => `${base(m.s)}@${m.l}`).sort().join(',');
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
pack.trainers = pack.trainers.filter(t => !t.reg); // a rerun replaces what an earlier run added
const have = new Set(pack.trainers.map(t => key(t.mons)));
// Bulbapedia's page names → the areas the Nuzlocke lists use.
const AREA = {'mt-pyre': 'Mt. Pyre', 'mt-chimney': 'Mt. Chimney', 'ss-tidal': 'S.S. Tidal', 'sea-mauville': 'Sea Mauville'};
const area = (loc, name) => loc.startsWith('grunt:') ? loc.slice(6) : loc === 'team-magma-aqua-hideout' ? (/aqua/i.test(name) ? 'Team Aqua Hideout' : 'Team Magma Hideout')
  : AREA[loc] || loc.split('-').map(w => /^\d+$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)).join(' ');
const GRUNTS = new URL('./data/oras-grunts.json', import.meta.url);
// Waypoint's places → areas: floors and parts of a place are the place; the Weather Institute is on Route 119.
const gruntArea = loc => loc.replace(/\s*\(.*\)$/, '').replace(/ (?:B?\d+F|submarine.*)$/, '')
  .replace(/^(Oceanic Museum|Slateport Harbor)$/, 'Slateport City').replace(/^Weather Institute$/, 'Route 119');
const where = JSON.parse(fs.readFileSync(WHERE, 'utf8'));
for (const g of JSON.parse(fs.readFileSync(GRUNTS, 'utf8'))) (where[`grunt:${gruntArea(g.location)}`] ||= []).push({trainer: g.trainer, party: g.party, notes: '', table: ''});
const taken = new Set(), miss = [];
let added = 0;
for (const [loc, list] of Object.entries(where)) {
  for (const t of list) {
    if (/Rematch/.test(t.table) || !t.trainer.includes(' ') || /Magma\/Aqua/.test(t.trainer)) continue; // the grunt list has both versions' grunts // bosses go by one name ("Brawly") and are in the pack
    const k = key(t.party.map(([s, l]) => ({s, l})));
    if (have.has(k) && /Gym|Elite|Champion/.test(t.table)) continue;
    const nm = id(t.trainer), last = id(t.trainer.split(' ').pop());
    const cands = dump.filter(d => !taken.has(d.n) && key(d.mons) === k);
    const d = cands.find(d => id(d.name) === nm) || cands.find(d => id(d.name.split(' ').pop()) === last) || (cands.length === 1 && !/^(Team|Aqua|Magma)/.test(t.trainer) ? cands[0] : null)
      || cands.find(d => /grunt/i.test(d.name) && /grunt/i.test(t.trainer))
      // Bulbapedia's table can miss a Pokémon (Triathlete Jacob's Magnemite): the one trainer of that name whose team holds it.
      || (named => named.length === 1 ? named[0] : null)(dump.filter(d => !taken.has(d.n) && id(d.name) === nm && t.party.every(([s, l]) => d.mons.some(m => base(m.s) === base(s) && m.l === l))));
    if (!d) { miss.push(`${area(loc, t.trainer)}: ${t.trainer}`); continue; }
    if (have.has(k) && pack.trainers.some(p => !p.reg && key(p.mons) === k && id(p.name.split(' · ')[0]).endsWith(last))) continue;
    taken.add(d.n); added++;
    pack.trainers.push({id: `r${d.n}`, name: t.trainer, battle: /Double Battle/.test(t.notes) ? 'Doubles' : 'Singles', ar: area(loc, t.trainer), reg: 1,
      mons: d.mons.map(m => ({s: m.s, l: m.l, n: 'Serious', a: m.a, it: m.it, m: m.m, iv: Array(6).fill(m.iv), ev: [0, 0, 0, 0, 0, 0]}))});
  }
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`oras: ${added} regular trainers placed on their routes (${pack.trainers.length} trainers in all).`);
if (miss.length) console.log(`No match in the game data (${miss.length}):`, miss.join('; '));
