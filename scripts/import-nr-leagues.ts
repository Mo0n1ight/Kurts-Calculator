// Gen 6-9 mainline games' boss battles for the Nuzlocke page and the calc, from the Nuzlocke Tracker's data
// (github.com/domtronn/nuzlocke.data, the data behind Nuzlocke Redux's lists): every gym leader, rival, villain, Elite Four
// and Champion team with levels, moves, abilities and items, and where each fight happens (its route file).
// Sword/Shield also gets every other trainer from a dump of the game's trainer data (github.com/blargg/pokemon,
// data/raw/sword_shield_trainers.txt), with the bosses' abilities and items filled in from the league data.
//   npx tsx scripts/import-nr-leagues.ts <folder holding nuzlocke.data/ and pokemon/>
// Not in the data: natures (left neutral) and IVs (set to 31, the hardest case). X/Y's real IVs: run scripts/apply-x-ivs.mjs after.
import fs from 'node:fs';
import path from 'node:path';
import {Generations} from '../vendor/smogon-calc/entry';

const root = process.argv[2] || '/tmp/ext';
const out = path.join(__dirname, '..', 'src', 'packs');
const toID = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

const GAMES: [id: string, title: string, gen: number, maxNum: number, league: string, routes: string[], vg: string][] = [
  ['xy', 'X/Y', 6, 721, 'xy', ['x'], 'x-y'],
  ['oras', 'Omega Ruby/Alpha Sapphire', 6, 721, 'oras', ['or'], 'omega-ruby-alpha-sapphire'],
  ['sm', 'Sun/Moon', 7, 802, 'sm', ['sun'], 'sun-moon'],
  ['usum', 'Ultra Sun/Ultra Moon', 7, 807, 'usum', ['usun'], 'ultra-sun-ultra-moon'],
  ['swsh', 'Sword/Shield', 8, 898, 'swsh', ['sw', 'sh'], 'sword-shield'],
  ['bdsp', 'Brilliant Diamond/Shining Pearl', 8, 493, 'bdsp', ['bd'], 'brilliant-diamond-shining-pearl'],
  ['sv', 'Scarlet/Violet', 9, 1025, 'sv', ['sc', 'vi'], 'scarlet-violet'],
];

function namers(gen: number) {
  const gens = [gen, 9, 8, 7, 6, 5, 4].map(n => Generations.get(n as any)) as any[];
  const map = (kind: string) => { const m = new Map<string, string>(); for (const g of [...gens].reverse()) for (const x of g[kind]) m.set(x.id, x.name); return m; };
  const S = map('species'), M = map('moves'), I = map('items'), A = map('abilities');
  const missing = new Set<string>();
  const FIX: Record<string, string> = {vicegrip: 'visegrip', meowsticfemale: 'meowsticf', wishiwashisolo: 'wishiwashi', necrozmadusk: 'necrozmaduskmane', necrozmadawn: 'necrozmadawnwings',
    meowth2: 'meowthgalar', pumpkaboo2: 'pumpkaboo', darmanitan2: 'darmanitangalar', aegislash: 'aegislash', rotom5: 'rotommow', rotom2: 'rotomwash', alcremie7: 'alcremie'};
  const look = (m: Map<string, string>, raw: string) => {
    if (!raw) return '';
    raw = raw.replace(/--held$/, '');
    let id = toID(raw); id = FIX[id] || id;
    // Forms the data spells out that Smogon names by the base Pokémon ("lycanroc-midday", "zigzagoon-1" for Galarian).
    const v = m.get(id) ?? (id === 'aegislash' ? m.get('aegislashshield') ?? m.get('aegislash') : undefined) ?? m.get(toID(raw.replace(/-(midday|average|baile|meteor|red|disguised|incarnate|ordinary|aria|altered|land|standard|50|male|amped|full-belly|single-strike|ice|shield|family-of-four|green-plumage|zero|two-segment|curly|chest)$/i, '')))
      ?? m.get(toID(raw.replace(/-1$/, '-galar'))) ?? m.get(toID(raw.replace(/-(galar|alola|hisui|paldea)$/i, '')));
    if (!v) missing.add(raw);
    return v || raw;
  };
  return {sp: (s: string) => look(S, s), mv: (s: string) => look(M, s), it: (s: string) => look(I, s), ab: (s: string) => look(A, s), missing};
}

function tables(gen: number, maxNum: number) {
  const g: any = Generations.get(gen as any);
  const species: Record<string, any> = {}, moves: Record<string, [string, number, string]> = {};
  for (const s of g.species) species[s.name] = {t: s.types, bs: STATS.map(k => s.baseStats[k]), ...(s.abilities ? {ab: Object.values(s.abilities)} : {})};
  for (const m of g.moves) if (m.name && m.id !== 'nomove') moves[m.name] = [m.type, m.basePower || 0, m.category];
  void maxNum;
  return {species, moves};
}

interface Mon { s: string; l: number; n: string; a: string; it: string; m: string[]; iv: number[]; ev: number[] }
interface T { id: number | string; name: string; battle: string; mons: Mon[]; ar?: string; x?: number }
const IV = [31, 31, 31, 31, 31, 31], ZERO = [0, 0, 0, 0, 0, 0];

function league(file: string, routeFiles: string[], N: ReturnType<typeof namers>) {
  // Where each battle id is fought, and its kind (gym-leader, rival, evil-team, elite-four).
  const where = new Map<string, {at: string; kind: string}>();
  for (const rf of routeFiles) for (const line of read(`nuzlocke.data/routes/${rf}.txt`).split('\n')) {
    const m = line.match(/^--([^|]*)\|([^|]*)\|([^|]*)\|?(.*)$/); if (m && !where.has(m[2].trim())) where.set(m[2].trim(), {at: m[1].trim(), kind: m[3].trim()});
  }
  const battles: {id: string; name: string; dbl: boolean; mons: {raw: string[]}[]}[] = [];
  let cur: any = null;
  for (const line of read(`nuzlocke.data/leagues/${file}.txt`).split('\n')) {
    const h = line.match(/^--([^|]*)\|([^|]*)(?:\||$)/); if (h) { cur = {id: h[1].trim(), name: h[2].trim(), dbl: false, mons: []}; battles.push(cur); continue; }
    if (!cur) continue;
    if (/^==/.test(line)) { if (/double:true/.test(line)) cur.dbl = true; continue; }
    if (/^\s*$|^#/.test(line)) { if (/^#/.test(line)) cur = null; continue; }
    cur.mons.push({raw: line.trim().split('|')});
  }
  const PREFIX: Record<string, string> = {'gym-leader': 'Leader', 'elite-four': 'Elite Four', rival: 'Rival', 'evil-team': 'Boss'};
  const seen = new Map<string, number>(), total = new Map<string, number>();
  for (const b of battles) total.set(b.name, (total.get(b.name) || 0) + 1);
  const trainers: T[] = [];
  for (const b of battles) {
    const w = where.get(b.id); if (!b.mons.length) continue;
    const pre = /^(Champion|Leader|Elite Four|Kahuna|Captain|Boss|Professor|Master)\b/i.test(b.name) ? '' : w ? PREFIX[w.kind] || '' : '';
    const k = (seen.get(b.name) || 0) + 1; seen.set(b.name, k);
    const base = `${pre ? pre + ' ' : ''}${b.name}${(total.get(b.name) || 0) > 1 ? ' ' + k : ''}`;
    const mon = (r: string[]): Mon => {
      const [spr, lvl = '', mv = '', ab = '', item = ''] = r;
      const [lv, evs] = lvl.split('@');
      const ev = evs ? evs.split(',').map(x => +x || 0) : ZERO;
      return {s: N.sp(spr.split('>')[0]), l: +lv || 1, n: 'Serious', a: N.ab(ab), it: N.it(item), m: mv.split(',').filter(Boolean).map(N.mv), iv: IV, ev: ev.length === 6 ? ev : ZERO};
    };
    // A mon tagged with the player's starter type is in that version of the team only.
    const tags = [...new Set(b.mons.map(m => m.raw[5]).filter(Boolean))];
    const versions = tags.length ? tags : [''];
    for (const tag of versions) {
      const mons = b.mons.filter(m => !m.raw[5] || m.raw[5] === tag).map(m => mon(m.raw));
      trainers.push({id: `${b.id}${tag ? '-' + tag : ''}`, name: `${base}${w ? ` · ${w.at}` : ''}`, battle: b.dbl ? 'Doubles' : 'Singles', mons});
    }
  }
  return trainers;
}

// Sword/Shield: the game's own trainer list ("032 - Gym Leader: Milo", "1: Lv19 Gossifleur : Magical Leaf / Round").
function swshDump(N: ReturnType<typeof namers>) {
  const f = 'pokemon/data/raw/sword_shield_trainers.txt';
  if (!fs.existsSync(path.join(root, f))) return [];
  const trainers: T[] = [];
  for (const block of read(f).replace(/\r/g, '').split(/\n=+\n/)) {
    const h = block.match(/(\d+) - ([^:\n]+):\s*([^\n]*)/); if (!h) continue;
    const mode = block.match(/Mode: (\w+)/)?.[1] || 'Singles';
    const mons = [...block.matchAll(/^\d+: Lv(\d+) ([^:\n]+?) : (.*)$/gm)].map(m => ({s: N.sp(m[2].trim().replace(/-1$/, '-Galar')), l: +m[1], n: 'Serious', a: '', it: '',
      m: /Default Level Up/.test(m[3]) ? [] : m[3].split(' / ').map(x => N.mv(x.trim())), iv: IV, ev: ZERO}));
    if (!mons.length || mons.some(m => m.s === 'Egg')) continue;
    const cls = h[2].trim().replace(/^Pokémon Trainer$/, 'PKMN Trainer');
    trainers.push({id: `g${+h[1]}`, name: `${cls} ${h[3].trim()}`.trim(), battle: /Double/.test(mode) ? 'Doubles' : 'Singles', mons, x: 1});
  }
  return trainers;
}

const index = JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8'));
const only = process.argv.slice(3);
for (const [id, title, gen, maxNum, lf, rfs] of GAMES) {
  if (only.length && !only.includes(id)) continue;
  const N = namers(gen);
  let trainers = league(lf, rfs, N);
  if (id === 'swsh') {
    // The game's list, with each boss's league entry (same Pokémon and levels) giving abilities, items and its place.
    const key = (t: T) => t.mons.map(m => toID(m.s) + m.l).join(',');
    const byKey = new Map(trainers.map(t => [key(t), t]));
    const dump = swshDump(N);
    let hit = 0;
    for (const d of dump) { const b = byKey.get(key(d)); if (b) { hit++; d.name = b.name; d.mons = b.mons; d.battle = b.battle; delete d.x; byKey.delete(key(d)); } }
    // Unmatched league bosses (dump spellings differ) stay as they are; the rest of the game's trainers are kept for the
    // calc but off the Nuzlocke page (x), since the dump doesn't say where they stand.
    console.log(`swsh: ${hit} league battles matched to the game list, ${byKey.size} not`);
    trainers = [...dump.filter(d => !d.x), ...byKey.values(), ...dump.filter(d => d.x)];
  }
  trainers.forEach((t, i) => { (t as any).id = i + 1; });
  const {species, moves} = tables(gen, maxNum);
  const pack = {id, title, gen, source: 'Nuzlocke Tracker data (domtronn/nuzlocke.data)' + (id === 'swsh' ? ' and a Sword/Shield trainer dump (blargg/pokemon)' : ''), species, moves, trainers};
  fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify(pack));
  const i = index.findIndex((x: any) => x.id === id), entry = {id, title, gen, species: Object.keys(species).length, moves: Object.keys(moves).length, trainers: trainers.length};
  if (i >= 0) index[i] = entry; else index.push(entry);
  console.log(`${id}: ${trainers.length} trainers (${trainers.filter(t => !t.x).length} on the Nuzlocke page)${N.missing.size ? `; unknown: ${[...N.missing].slice(0, 30).join(' ')}` : ''}`);
}
index.sort((a: any, b: any) => a.gen - b.gen);
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
