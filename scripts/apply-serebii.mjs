// Places trackers' regular trainers from Serebii's location pages (scripts/data/serebii/<game>.json, see
// read-serebii.py), and adds the regular trainers a tracker doesn't have:
//   node scripts/apply-serebii.mjs <game> [--add] [--dump=<pk3DS trainer dump>]
// Place: a regular trainer the tracker can't place gets sar, Serebii's place for the trainer with the same team
// (species and levels), preferring the same name. Add (--add): each Serebii trainer whose team the tracker doesn't
// have, except rematches and bosses, joins with its place, Pokémon, moves and items; with --dump, a trainer of the
// same name and team in a pk3DS dump (X/Y's) gives its IVs, abilities, items and moves instead. Serebii has no IVs or
// natures: without a dump, 31 IVs and neutral natures are assumed.
import fs from 'node:fs';
const [game, ...opts] = process.argv.slice(2);
const add = opts.includes('--add'), dumpFile = opts.find(o => o.startsWith('--dump='))?.slice(7);
const PACK = new URL(`../src/packs/${game}.json`, import.meta.url);
const ser = JSON.parse(fs.readFileSync(new URL(`./data/serebii/${game}.json`, import.meta.url), 'utf8'));
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const sp = s => id(s.replace(/^(Alolan|Galarian|Hisuian|Paldean) /, '').split(/[-(]/)[0]);
const key = ms => ms.map(m => `${sp(m.s)}@${m.l}`).sort().join(',');
const BOSS = /^(Aqua Admin|Magma Admin|Aqua Leader|Magma Leader|Secret Base Expert|Pokémon Trainer|PKMN Trainer|Gym Leader|Leader|Elite Four|Champion|Rival|Team \w+ (Boss|Leader|Admin)|Boss|Admin|Commander|Galactic Boss|Aqua Leader|Magma Leader|Professor|Pokémon Professor|Chairman|Macro Cosmos|Team Star|Director|AI)\b/;
const REMATCH = /Rematch|VS Seeker|Post-?game|Pre-Champion|Max Raid|Battle Partner|Multi-?Battle Partner|Challenge Mode|Beaten$/i;
// Battle facilities aren't part of the story.
const FACILITY = /^(Battle (Resort|Maison|Tree|Tower|Subway|Frontier|Chateau|Institute|Agency)|Pok[ée]mon World Tournament|Gear Station)/;
// Serebii's place names that the Nuzlocke lists spell differently.
const LOC = {'Aqua Hideout': 'Team Aqua Hideout', 'Magma Hideout': 'Team Magma Hideout', 'Shining Lighthouse': 'Olivine Lighthouse', 'Goldenrod Underground': 'Goldenrod Tunnel'};
// Serebii's Pokémon → the pack's: its form from the picture ("078-g" Galarian Rapidash, "678-f" female Meowstic).
const SPECIES = new Map(Object.keys(pack.species).map(s => [id(s), s]));
const FORM = {a: 'Alola', g: 'Galar', h: 'Hisui', p: 'Paldea', f: 'F'};
const packSpecies = m => {
  const f = FORM[(m.img || '').split('-')[1]], b = m.s.replace(/^(Alolan|Galarian|Hisuian|Paldean) /, '').replace(/♀$/, '-F').replace(/♂$/, '-M');
  return (f && SPECIES.get(id(`${b}-${f}`))) || SPECIES.get(id(b)) || b;
};
const MOVES = new Map(Object.keys(pack.moves || {}).map(m => [id(m), m]));
if (MOVES.has('visegrip')) MOVES.set('vicegrip', MOVES.get('visegrip')); // renamed in Gen 8
// A pack whose trainers carry ar (the game's own map data) is placed by ar alone (trainerAreas), so its additions use ar too.
const AREA = pack.trainers.some(t => t.ar) ? 'ar' : 'sar';
const byKey = new Map();
for (const s of ser) { const k = key(s.mons); byKey.set(k, [...(byKey.get(k) || []), s]); }
const lastName = n => id(n.split(' · ')[0].trim().split(' ').pop() || '');
// Place.
const isReg = t => !BOSS.test(t.name) && !/^(Boss|Rival|Leader|Elite Four|Champion)\b/.test(t.name);
const fromLeague = /Nuzlocke Tracker data/.test(pack.source);
let placed = 0;
for (const t of pack.trainers) {
  if (t.ar || !isReg(t) || (t.x && !fromLeague)) continue;
  const hits = byKey.get(key(t.mons)) || [], named = hits.filter(s => lastName(s.trainer) === lastName(t.name));
  const locs = [...new Set((named.length ? named : hits).map(s => s.loc))];
  if (locs.length !== 1) continue;
  t[AREA] = LOC[locs[0]] || locs[0]; if (fromLeague) delete t.x; placed++;
}
// Add.
let added = 0;
if (add) {
  pack.trainers = pack.trainers.filter(t => !t.ser); // what an earlier run added
  const dump = [];
  if (dumpFile) for (const line of fs.readFileSync(dumpFile, 'utf8').replace(/\r/g, '').split('\n')) {
    const h = line.match(/^(\d+) - (.+)$/); if (h) { dump.push({n: +h[1], name: h[2].trim(), mons: []}); continue; }
    const m = line.match(/^(.+?) \(Lv\. (\d+)\)\s*(?:@(.+?)\s*)?(?:\(Ability: (.+?)\)\s*)?(?:\(Moves: (.+?)\)\s*)?IVs: All (\d+)\s*$/);
    if (m && dump.length) dump[dump.length - 1].mons.push({s: m[1].trim(), l: +m[2], it: m[3] || '', a: m[4] || '', m: m[5] ? m[5].split(' / ') : [], iv: +m[6]});
  }
  const have = new Set(pack.trainers.map(t => key(t.mons))), taken = new Set();
  ser.forEach((s, k) => {
    const tk = key(s.mons);
    if (have.has(tk) || BOSS.test(s.trainer) || REMATCH.test(s.note) || FACILITY.test(s.loc)) return;
    have.add(tk);
    const d = dump.find(d => !taken.has(d.n) && key(d.mons) === tk && lastName(d.name) === lastName(s.trainer));
    if (d) taken.add(d.n);
    const mons = d ? d.mons.map((m, j) => ({s: packSpecies({s: m.s, img: s.mons.find(x => sp(x.s) === sp(m.s))?.img}), l: m.l, n: 'Serious', a: m.a, it: m.it,
      m: (m.m.length ? m.m : (s.mons.find(x => sp(x.s) === sp(m.s) && x.l === m.l)?.moves || [])).map(v => MOVES.get(id(v)) || v), iv: Array(6).fill(m.iv), ev: [0, 0, 0, 0, 0, 0]}))
      : s.mons.map(m => ({s: packSpecies(m), l: m.l, n: 'Serious', a: '', it: /^No Item$/.test(m.item) ? '' : m.item, m: m.moves.map(v => MOVES.get(id(v)) || v), iv: [31, 31, 31, 31, 31, 31], ev: [0, 0, 0, 0, 0, 0]}));
    const only = s.note.match(/^(\w[\w ]*?) Only$/)?.[1] || s.note.match(/^(Ruby|Sapphire|Omega Ruby|Alpha Sapphire|Sword|Shield|Scarlet|Violet)$/)?.[1];
    pack.trainers.push({id: `s${k}`, name: s.trainer + (only ? ` (${only})` : ''), battle: /Double|Multi/.test(s.battle) ? 'Doubles' : 'Singles', [AREA]: LOC[s.loc] || s.loc, reg: 1, ser: 1, mons});
    added++;
  });
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`${game}: ${placed} trainers placed from Serebii${add ? `, ${added} regular trainers added` : ''}.`);
