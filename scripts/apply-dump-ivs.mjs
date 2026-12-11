// Real trainer IVs from a pk3DS-style trainer dump ("======\n12 - Leader Viola\n======\nPokemon: 2\nSurskit (Lv. 10)
// ... IVs: All 18"), onto a pack whose league data has none. Run after that pack's import:
//   node scripts/apply-dump-ivs.mjs oras        (scripts/data/oras-trainer-dump.txt → src/packs/oras.json)
// Dumps: oras from github.com/violll/pokemonDataTools (src/ShowdownGenerator/ORAS/ORASTrainers.txt).
// Each pack trainer is matched to the dump trainer with the same team (species and levels); a team with no match
// keeps its IVs and is listed.
import fs from 'node:fs';
const game = process.argv[2];
if (!game) { console.error('usage: node scripts/apply-dump-ivs.mjs <pack id>'); process.exit(1); }
const DUMP = new URL(`./data/${game}-trainer-dump.txt`, import.meta.url), PACK = new URL(`../src/packs/${game}.json`, import.meta.url);
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const dump = [];
for (const line of fs.readFileSync(DUMP, 'utf8').replace(/\r/g, '').split('\n')) {
  const h = line.match(/^\d+ - (.+)$/); if (h) { dump.push({name: h[1].trim(), mons: []}); continue; }
  const m = line.match(/^(.+?) \(Lv\. (\d+)\).*IVs: All (\d+)\s*$/);
  if (m && dump.length) dump[dump.length - 1].mons.push({s: id(m[1]), l: +m[2], iv: +m[3]});
}
// Forms the dump may not spell out ("Meowstic-F", "Aegislash-Shield", "Castform-Rainy") match the plain species.
const base = s => s.replace(/(meowstic|aegislash|gourgeist|pumpkaboo|floette|flabebe|florges|vivillon|furfrou|pyroar|castform|deoxys|wormadam|rotom|groudon|kyogre)\w*/, '$1').replace(/mega\w*$/, '');
const key = ms => ms.map(m => `${base(m.s)}@${m.l}`).sort().join(',');
const byTeam = new Map();
for (const t of dump.filter(d => d.mons.length)) { const k = key(t.mons); byTeam.set(k, [...(byTeam.get(k) || []), t]); }
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
const miss = [];
let set = 0;
for (const t of pack.trainers) {
  // The same team under the same name first; a tag battle ("Tate & Liza") can be two trainers in the dump: each
  // Pokémon from the one of those names that has it.
  const names = t.name.split(' · ')[0].split(/\s+|&/).map(id).filter(x => x.length > 2 && !/^\d+$/.test(x));
  const named = d => names.includes(id(d.name.split(' ').pop()));
  const found = byTeam.get(key(t.mons.map(m => ({s: id(m.s), l: m.l})))) || [];
  const pick = found.find(named) || (found.length && !dump.some(named) ? found[0] : null);
  const pool = pick ? [...pick.mons] : dump.filter(named).flatMap(d => d.mons);
  const ivs = t.mons.map(m => { const j = pool.findIndex(x => base(x.s) === base(id(m.s)) && x.l === m.l); return j < 0 ? null : pool.splice(j, 1)[0].iv; });
  if (ivs.some(x => x == null)) { miss.push(t.name); continue; }
  t.mons.forEach((m, k) => { m.iv = Array(6).fill(ivs[k]); set++; });
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`${game}: real IVs on ${set} Pokémon of ${pack.trainers.length - miss.length}/${pack.trainers.length} trainers.`);
if (miss.length) console.log('No match:', miss.join('; '));
