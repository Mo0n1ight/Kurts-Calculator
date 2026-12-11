// X/Y trainers' real IVs from a dump of Pokémon X's trainer data (scripts/data/x-trainer-dump.txt, from
// pastebin.com/Nm52i6LE: "Surskit (Lv. 10) ... IVs: All 18"). X and Y share their trainers. The league data the X/Y
// pack is built from (scripts/import-nr-leagues.ts) has no IVs, so run this after that import:
//   node scripts/apply-x-ivs.mjs
// Each pack trainer is matched to the dump trainer with the same team (species and levels); a team with no match
// keeps its IVs and is listed.
import fs from 'node:fs';
const DUMP = new URL('./data/x-trainer-dump.txt', import.meta.url), PACK = new URL('../src/packs/xy.json', import.meta.url);
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// "======\n12 - Leader Viola\n======\nPokemon: 2\nSurskit (Lv. 10) ... IVs: All 18": a header line, then its team.
const dump = [];
let name = '';
for (const line of fs.readFileSync(DUMP, 'utf8').replace(/\r/g, '').split('\n')) {
  const h = line.match(/^\d+ - (.+)$/); if (h) { name = h[1].trim(); dump.push({name, mons: []}); continue; }
  const m = line.match(/^(.+?) \(Lv\. (\d+)\).*IVs: All (\d+)$/);
  if (m && dump.length) dump[dump.length - 1].mons.push({s: id(m[1]), l: +m[2], iv: +m[3]});
}
// Forms the dump doesn't spell out ("Meowstic-F", "Aegislash-Shield", "Gourgeist-Large") match the plain species.
const base = s => s.replace(/(meowstic|aegislash|gourgeist|pumpkaboo|floette|flabebe|florges|vivillon|furfrou|pyroar)\w*/, '$1');
const key = ms => ms.map(m => `${base(m.s)}@${m.l}`).sort().join(',');
const byTeam = new Map();
for (const t of dump.filter(d => d.mons.length)) { const k = key(t.mons); byTeam.set(k, [...(byTeam.get(k) || []), t]); }
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
const miss = [];
let set = 0;
for (const t of pack.trainers) {
  // The same team under the same name first (a grunt can have Mable's Houndoom too); a tag battle ("Celosia & Bryony")
  // is two trainers in the dump: each Pokémon from the one of those names that has it.
  const names = t.name.split(' · ')[0].split(/\s+|&/).map(id).filter(x => x.length > 2);
  const named = d => names.includes(id(d.name.split(' ').pop()));
  const found = byTeam.get(key(t.mons.map(m => ({s: id(m.s), l: m.l})))) || [];
  const pick = found.find(named) || (found.length && !dump.some(named) ? found[0] : null);
  const pool = pick ? [...pick.mons] : dump.filter(named).flatMap(d => d.mons);
  const ivs = t.mons.map(m => { const j = pool.findIndex(x => base(x.s) === base(id(m.s)) && x.l === m.l); return j < 0 ? null : pool.splice(j, 1)[0].iv; });
  if (ivs.some(x => x == null)) { miss.push(t.name); continue; }
  t.mons.forEach((m, k) => { m.iv = Array(6).fill(ivs[k]); set++; });
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`X/Y: real IVs on ${set} Pokémon of ${pack.trainers.length - miss.length}/${pack.trainers.length} trainers.`);
if (miss.length) console.log('No match:', miss.join('; '));
