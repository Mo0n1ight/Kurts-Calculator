// Builds src/nuzroutes/*.json: each game's areas in play order with their wild Pokémon, and where its boss battles fall,
// for the Nuzlocke page. Two sources, both parsed only as JSON:
//  - Nuzlocke Redux (github.com/Bassel-T/nuzlocke.app, BSD 3-Clause, © 2021 Diego Ballesteros): area order, encounters and
//    boss placement for official games and many ROM hacks (Storm Silver, Renegade Platinum, Inclement Emerald, ...).
//  - Emi's Calc (github.com/emilyploszaj/emi.dev): Crystal Kaizo+ and Platinum Kaizo encounters with levels and rates.
// Pass a folder holding routes.json, games.json, data.json (CK+) and pk.json to read from disk instead of downloading.
import {readFileSync, writeFileSync, mkdirSync, rmSync} from 'node:fs';
const dir = process.argv[2];
const get = async (url, file) => JSON.parse(dir ? readFileSync(`${dir}/${file}`, 'utf8') : await (await fetch(url)).text());
const NR = 'https://raw.githubusercontent.com/Bassel-T/nuzlocke.app/main/src/lib/data/';
const EMI = 'https://raw.githubusercontent.com/emilyploszaj/emi.dev/master/ck%2B/';
const [routes, games, ck, pk] = await Promise.all([get(NR + 'routes.json', 'nroutes.json'), get(NR + 'games.json', 'games.json'),
  get(EMI + 'data.json', 'ck.json'), get(EMI + 'pk.json', 'pk.json')]);

const out = new URL('../src/nuzroutes/', import.meta.url);
rmSync(out, {recursive: true, force: true});
mkdirSync(out);
const index = {};
const save = (key, title, from, rows) => {
  writeFileSync(new URL(`${key}.json`, out), JSON.stringify(rows));
  index[key] = {title, from, areas: rows.filter(r => r.a).length, bosses: rows.filter(r => r.b).length};
};

// Nuzlocke Redux: {type: 'route', name, encounters} and {type: 'gym', name, boss, group} in play order.
const EXTRA_TITLES = {b2w2: 'Black 2 / White 2', bdsp: 'Brilliant Diamond / Shining Pearl', bl2c: 'Black 2 (Challenge Mode)', bl2n: 'Black 2',
  blazevolt2_c: 'Blaze Black 2 / Volt White 2 Redux (Challenge)', blazevolt2_n: 'Blaze Black 2 / Volt White 2 Redux', chb2w2: 'Black 2 / White 2 (Challenge)',
  dp: 'Diamond / Pearl', frlg: 'FireRed / LeafGreen', gsc: 'Gold / Silver / Crystal', plat: 'Platinum', radred_hard: 'Radical Red (Hardcore)',
  rb: 'Red / Blue', rejuv: 'Rejuvenation', unbound_exp: 'Unbound (Expert)', wh2n: 'White 2', wh2c: 'White 2 (Challenge Mode)', xy: 'X / Y'};
for (const [key, list] of Object.entries(routes)) {
  const title = games[key]?.title || EXTRA_TITLES[key] || key;
  // Upstream typo in every Unova list: the E Room is Marshal's, not a second Caitlin.
  const boss = r => (r.boss === 'Caitlin' && r.name === 'Pokémon League E Room' ? 'Marshal' : r.boss || r.name);
  const rows = list.map(r => (r.type === 'gym' ? {b: boss(r), g: r.group || '', at: r.name}
    : {a: r.name, m: (r.encounters || []).filter(x => typeof x === 'string').map(x => [x])}));
  save(`nr-${key}`, title, 'Nuzlocke Redux', rows);
}

// Emi's Calc: encounter tables per sub-area, grouped into the game's landmarks (which are in play order).
const emi = (key, title, d) => {
  const byArea = new Map(d.encounters.map(e => [e.area, e.pools]));
  const resolve = p => (typeof p.pool === 'string' ? p.pool.split('.').reduce((o, k) => o?.[k], d.encounter_pools) : p.pool);
  const rows = [];
  for (const l of d.landmarks) {
    const mons = new Map(); // species -> [min level, best rate %, methods]
    for (const loc of l.locations || []) for (const p of byArea.get(loc) || []) {
      const pool = resolve(p);
      if (!pool) continue;
      const sets = Array.isArray(pool) ? [pool] : Object.values(pool).map(v => (Array.isArray(v) ? v : [v]));
      for (const set of sets) {
        const rate = new Map();
        for (const s of set.flat()) {
          if (!s?.pokemon) continue;
          rate.set(s.pokemon, (rate.get(s.pokemon) || 0) + (s.chance || 0));
          const m = mons.get(s.pokemon) || [999, 0, new Set()];
          m[0] = Math.min(m[0], s.level || 999); m[2].add(p.type);
          mons.set(s.pokemon, m);
        }
        for (const [sp, r] of rate) { const m = mons.get(sp); m[1] = Math.max(m[1], r); }
      }
    }
    if (!mons.size || l.name === 'special') continue;
    const name = l.name.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    rows.push({a: name, m: [...mons].map(([sp, [lv, pct, how]]) => [sp, lv < 999 ? lv : 0, Math.min(100, pct), [...how].join(', ')])});
  }
  save(key, title, "Emi's Calc", rows);
};
emi('emi-ckplus', 'Crystal Kaizo+', ck);
emi('emi-pk', 'Platinum Kaizo', pk);

writeFileSync(new URL('index.json', out), JSON.stringify(index, null, 1));
console.log(`nuzroutes: ${Object.keys(index).length} games`);
