// One-time import of Emi's Calc games (emilyploszaj/emi.dev, the Crystal Kaizo+ calc) into data packs.
// Run: npx tsx scripts/import-emi.ts   Data is read with JSON.parse only, never executed.
import fs from 'node:fs';
import path from 'node:path';
import {Generations} from '../vendor/smogon-calc/entry';

const BASE = 'https://raw.githubusercontent.com/emilyploszaj/emi.dev/master/ck%2B/';
const GAMES: [file: string, id: string, title: string, gen: number, maxDV: number][] = [
  ['data.json', 'ckplus', 'Crystal Kaizo+', 2, 15],
  ['ck%2Bxp.json', 'ckplusxp', 'Crystal Kaizo+ (XP)', 2, 15],
  ['pk.json', 'pk', 'Platinum Kaizo', 4, 31],
];
const toID = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const title = (s: string) => s.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const SPECIAL = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
const out = path.join(__dirname, '..', 'src', 'packs');

function namer(kind: 'species' | 'moves' | 'items' | 'abilities', gens: any[]) {
  const map = new Map<string, string>();
  for (const g of [...gens].reverse()) for (const x of g[kind]) map.set(x.id, x.name);
  return (slug: string) => {
    if (!slug) return '';
    const hp = slug.match(/^hp-(\w+)$/);
    if (kind === 'moves' && hp) return `Hidden Power ${title(hp[1])}`;
    return map.get(toID(slug)) || title(slug);
  };
}

(async () => {
const index = JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8')).filter((g: any) => !GAMES.some(x => x[1] === g.id));
for (const [file, id, name, gen, maxDV] of GAMES) {
  const r = await fetch(BASE + file);
  if (!r.ok) { console.warn(`skip ${id}: ${r.status}`); continue; }
  const d = JSON.parse(await r.text());
  const gens = [Generations.get(gen as any), Generations.get(9 as any), Generations.get(8 as any), Generations.get(4 as any)];
  const sp = namer('species', gens), mv = namer('moves', gens), it = namer('items', gens), ab = namer('abilities', gens);
  const type = (t: string) => (t === 'curse' ? '???' : title(t));

  const species: Record<string, any> = {};
  for (const p of d.pokemon) {
    species[sp(p.name)] = {t: p.types.map(type), bs: STATS.map(k => p.stats[k]), ...(p.abilities ? {ab: [...new Set(p.abilities.map(ab))]} : {})};
  }
  const moves: Record<string, [string, number, string]> = {};
  const acc: Record<string, number | true> = {}; // move accuracy, written to src/packacc
  for (const m of d.moves) {
    const t = type(m.type);
    const cat = m.category ? title(m.category) : !m.power ? 'Status' : SPECIAL.includes(t) ? 'Special' : 'Physical';
    moves[mv(m.name)] = [t, m.power || 0, cat];
    acc[mv(m.name)] = (m.extra || []).some((x: string) => /^Always hits/.test(x)) ? true : m.accuracy ?? 100;
  }
  fs.mkdirSync(path.join(out, '..', 'packacc'), {recursive: true});
  const ivOf = (dvs: any, k: string) => {
    const v = dvs?.[k] ?? maxDV;
    return maxDV === 15 ? Math.min(31, v * 2 + 1) : v; // Gen 2 DVs (0-15) stored as IVs
  };
  const trainers = d.trainers.map((t: any, i: number) => ({
    id: i + 1,
    name: `${title(t.name)}${t.area ? ` · ${title(String(t.area).trim().replace(/\s+/g, '-'))}` : ''}${t.meta ? ` (${t.meta})` : ''}`,
    battle: t['player-partners'] ? 'Doubles' : 'Singles',
    mons: t.team.map((m: any) => ({
      s: sp(m.name), l: m.level, n: m.nature ? title(m.nature) : 'Hardy', a: m.ability ? ab(m.ability) : '',
      it: m.item && m.item !== 'no-item' ? it(m.item) : '', m: (m.moves || []).filter(Boolean).map(mv),
      iv: STATS.map(k => ivOf(m.dvs, k)), ev: [0, 0, 0, 0, 0, 0],
    })),
  }));
  const pack = {id, title: name, gen, source: "Emi's Calc (emilyploszaj/emi.dev)", species, moves, trainers};
  fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify(pack));
  fs.writeFileSync(path.join(out, '..', 'packacc', id + '.json'), JSON.stringify(acc));
  index.push({id, title: name, gen, species: Object.keys(species).length, moves: Object.keys(moves).length, trainers: trainers.length});
  console.log(`${id}: ${name} gen ${gen}, ${Object.keys(species).length} species, ${Object.keys(moves).length} moves, ${trainers.length} trainers`);
}
index.sort((a: any, b: any) => a.gen - b.gen);
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
})();
