// Puts an area list in another list's play order. Emi's Platinum Kaizo data lists towns, then routes, then dungeons, so
// its areas are sorted by Nuzlocke Redux's Platinum order (same maps). Areas that list doesn't have (towns without
// wild Pokémon, post-game places) go after the area named in AFTER, or at the end when they're post-game.
// Usage: node scripts/order-areas.mjs emi-pk nr-pt
import {readFileSync, writeFileSync} from 'node:fs';
const AFTER = {
  'emi-pk': {
    'Verity Lakefront': 'Route 201', 'Sandgem Town': 'Lake Verity', 'Jubilife City': 'Route 202', 'Poketch Company': 'Route 202',
    'Floaroma Town': 'Ravaged Path', 'Underground': 'Eterna City', 'Amity Square': 'Hearthome City',
    'Contest Hall': 'Hearthome City', 'Solaceon Town': 'The Lost Tower', 'Casino': 'Veilstone City', 'Maniac Tunnel': "Ruin Maniac's Tunnel",
    'Grand Lake Restaurant': 'Valor Lakefront', 'Pokemon Mansion': 'Route 212', 'Celestica Ruins': 'Celestic Town',
    'Route 219': 'Fuego Ironworks', 'Canalave Library': 'Canalave City', 'Lake Valor': 'Route 211', 'Snowpoint City': 'Acuity Lakefront', 'Galactic Hq': 'Lake Acuity', 'Pokemon League': 'Victory Road',
    'Coronet Highlands': 'Galactic Hq', 'Clamberclaw Cliffs': 'Route 206',
  },
};
// Areas with no wild Pokémon that the list needs so bosses have a place (Maylene's gym, Spear Pillar).
const ADD = {'emi-pk': [['Veilstone City', 'Route 215'], ['Spear Pillar', 'Coronet Highlands']]};
const [target, by] = process.argv.slice(2);
const file = n => new URL(`../src/nuzroutes/${n}.json`, import.meta.url);
const tid = s => s.toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '').replace(/pok[eé]mon/g, 'pokemon');
const rows = JSON.parse(readFileSync(file(target), 'utf8'));
for (const [a, after] of ADD[target] || []) { if (!rows.some(r => r.a === a)) rows.push({a, m: []}); (AFTER[target] ||= {})[a] = after; }
const ref = JSON.parse(readFileSync(file(by), 'utf8')).filter(r => r.a).map(r => tid(r.a));
const find = name => { const t = tid(name); let i = ref.indexOf(t); if (i < 0) i = ref.findIndex(r => t.startsWith(r) || r.startsWith(t)); return i; };
const end = [];
// An area's place: its place in the other list, else just after the area it follows (which may itself follow another).
const resolve = name => { const i = find(name); if (i >= 0) return i; const a = AFTER[target]?.[name]; if (!a) return -1; const j = resolve(a); return j < 0 ? -1 : j + 0.1; };
const pos = (r, k) => { const i = resolve(r.a); if (i >= 0) return i; end.push(r.a); return 1e6 + k; };
const keyed = rows.map((r, k) => ({r, k, p: pos(r, k)})).sort((a, b) => a.p - b.p || a.k - b.k);
writeFileSync(file(target), JSON.stringify(keyed.map(x => x.r)));
console.log(`${target}: ${rows.length} areas in ${by}'s order; post-game at the end: ${end.join(', ')}`);
