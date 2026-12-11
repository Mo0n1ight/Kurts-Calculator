// Sword/Shield trainers' real IVs and natures, from the trainer data of Spiderc's SwSh routing calc
// (github.com/Spiderc/SwSh-Routing-Calc, src/trainer-data/swsh/*.ts). Those files are read as text, never run:
//   git clone --depth 1 https://github.com/Spiderc/SwSh-Routing-Calc /tmp/dl/sp
//   node scripts/apply-swsh-ivs.mjs /tmp/dl/sp/src/trainer-data/swsh
// They cover the trainers a speedrun route fights (every gym leader, Hop, Bede, Marnie, Leon and many route
// trainers). A pack trainer takes them from the route trainer of the same name (or else the same team), Pokémon
// by Pokémon (species and level); one the route skips keeps its IVs, and is listed.
import fs from 'node:fs';
const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/apply-swsh-ivs.mjs <SwSh-Routing-Calc>/src/trainer-data/swsh'); process.exit(1); }
const PACK = new URL('../src/packs/swsh.json', import.meta.url);
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const id = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const base = s => id(s).replace(/(galar|gmax|gigantamax|lowkey|amped)$/, '');
// "{ name: 'Hop 3', pokemon: [ new Pokemon(8, 'Wooloo', { level: 11, ivs: {hp: 5, ...}, nature: 'Hasty' }) ..."
const dump = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.ts')).sort()) {
  for (const blk of fs.readFileSync(`${dir}/${f}`, 'utf8').split(/\{\s*name:\s*/).slice(1)) {
    const name = blk.match(/^'([^']*)'/)?.[1];
    if (!name) continue;
    const mons = [...blk.matchAll(/new Pokemon\(8,\s*'([^']+)',\s*\{([\s\S]*?)\}\s*\)/g)].map(([, s, body]) => {
      const ivs = Object.fromEntries([...(body.match(/ivs:\s*\{([^}]*)\}/)?.[1] || '').matchAll(/(\w+):\s*(\d+)/g)].map(([, k, v]) => [k, +v]));
      return {s: base(s), l: +(body.match(/level:\s*(\d+)/)?.[1] || 0), n: body.match(/nature:\s*'(\w+)'/)?.[1], iv: STATS.map(k => ivs[k])};
    }).filter(m => m.l && m.iv.every(v => v >= 0 && v <= 31));
    dump.push({name, words: id(name.replace(/^Gym Leader |^Champion /, '')).length ? name.replace(/^Gym Leader |^Champion /, '').split(/\s+/).map(id) : [], mons});
  }
}
const key = ms => ms.map(m => `${m.s}@${m.l}`).sort().join(',');
const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
const part = [];
let set = 0, full = 0;
for (const t of pack.trainers) {
  const words = t.name.split(' · ')[0].split(/\s+/).map(id);
  const named = dump.filter(d => d.words.length && d.words.every(w => words.includes(w)));
  const tk = key(t.mons.map(m => ({s: base(m.s), l: m.l})));
  const same = dump.filter(d => key(d.mons) === tk);
  const src = named.length ? named : same;
  let n = 0;
  for (const m of t.mons) {
    const hit = src.flatMap(d => d.mons).find(x => x.s === base(m.s) && x.l === m.l);
    if (!hit) continue;
    m.iv = [...hit.iv]; if (hit.n) m.n = hit.n; n++; set++;
  }
  if (n === t.mons.length) full++; else if (n || /^(Leader|Rival|Champion|Elite|Boss|Master)/.test(t.name)) part.push(`${t.name} (${n}/${t.mons.length})`);
}
fs.writeFileSync(PACK, JSON.stringify(pack));
console.log(`swsh: real IVs and natures on ${set} Pokémon; ${full}/${pack.trainers.length} trainers complete.`);
if (part.length) console.log('Partly or not covered:', part.join('; '));
