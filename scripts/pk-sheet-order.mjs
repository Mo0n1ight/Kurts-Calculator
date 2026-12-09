// Platinum Kaizo's play order and trainer places, from the official Platinum Kaizo Docs sheet: its split tabs (Roark
// Split ... Elite Four Split) list every battle in the order it's fought, under the place it's fought in. Read from the
// sheet's .xlsx download by scripts/pk-sheet-splits.py into scripts/data/pk-sheet-splits.json.
// This sets each trainer's area (`ar`), puts the trainers in the sheet's order, and orders the Nuzlocke area list
// (src/nuzroutes/emi-pk.json) to match. A place the story returns to later (Jubilife City in Gardenia's split) gets its
// own trainers-only row at that point ({a, v: split, m: []}), so its battles show where they happen.
// Usage: node scripts/pk-sheet-order.mjs   (after scripts/import-pk-doc.mjs scripts/data/pk-sheet-splits.json)
import fs from 'node:fs';
const rd = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const sheet = rd('./data/pk-sheet-splits.json'), doc = sheet.battles, P = rd('../src/packs/pk.json');
let list = rd('../src/nuzroutes/emi-pk.json').filter(r => !r.v);
const n = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const base = s => n(s).replace(/(speed|attack|defense|normal|frost|heat|wash|fan|mow|west|east|sandy|trash|plant|origin|altered|sky|land)$/, '');
const key = ms => ms.map(m => base(m.s.replace(/[♂♀]/g, '')) + m.l).sort().join(',');

// The sheet's place -> the area list's area.
const AREA = {trainerschool: 'Jubilife City', cafe: 'Route 210', valorlakefrontfestival: 'Valor Lakefront', teamgalacticeternabuilding: 'Eterna City',
  veilstonewarehouse: 'Galactic Hq', galactichq: 'Galactic Hq', mountcoronetroom1: 'Mt Coronet', distortionworld: 'Distortion World Area 1',
  waywardcaveoptionalgauntletwithmira: 'Wayward Cave', oreburghgateb1f: 'Oreburgh Gate', hearthomecityroute209tunnel: 'Hearthome City'};
const AREA_ENC = {restaurant: 'Grand Lake Restaurant', floromameadow: 'Floaroma Meadow', pokemonleague: 'Pokemon League'};
let ids = list.map(r => [n(r.a), r.a]);
const areaFor = loc => {
  const id = n(loc.replace(/\s*\(.*$/, '').replace(/\*+$/, ''));
  if (AREA[id]) return AREA[id];
  const hit = ids.find(([x]) => x === id) || ids.find(([x]) => id.startsWith(x) && !/\d/.test(id.charAt(x.length)));
  if (hit) return hit[1];
  const first = (loc.match(/^[A-Za-zé]+/) || [''])[0].toLowerCase();
  const fs_ = ids.filter(([x]) => x.startsWith(first));
  const f = fs_.find(([x]) => /(city|town)$/.test(x)) || fs_[0];
  if (!f) throw new Error('No area for ' + loc);
  return f[1];
};

// Wild areas in the order of the sheet's Encounters tab (the hack moves some: Route 218 and 219 early, Sunyshore before
// Team Galactic). Areas it doesn't list (Contest Hall, Rotom Room) stay just before the area they preceded.
{
  const rank = new Map();
  for (const e of sheet.encounterOrder) { const a = AREA_ENC[n(e)] || areaFor(e.replace(/\s+(B?\d+F|West|East)$/i, '')); if (!rank.has(a)) rank.set(a, rank.size); }
  let next = rank.size; const r = list.map(x => rank.get(x.a));
  for (let k = list.length - 1; k >= 0; k--) if (r[k] == null) r[k] = (k + 1 < list.length ? r[k + 1] : next) - 0.001 * (list.length - k);
  list = list.map((x, k) => [x, r[k], k]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  ids = list.map(x => [n(x.a), x.a]);
}

// Each battle's trainer.
const byKey = new Map(); P.trainers.forEach((t, i) => byKey.set(key(t.mons), [...(byKey.get(key(t.mons)) || []), i]));
const placeOf = s => n((s.split(' · ')[1] || '').replace(/\s*\(.*$/, ''));
const free = new Set(P.trainers.map((_, i) => i)), order = [];
const runs = [];  // consecutive battles in one area: {area, loc, split, ts}
for (const d of doc) {
  const c = (byKey.get(key(d.mons)) || []).filter(j => free.has(j));
  const loc = d.loc.replace(/\s*\(.*$/, '').replace(/\*+$/, '').trim();
  const j = c.find(j => placeOf(P.trainers[j].name).startsWith(n(loc).slice(0, 6))) ?? c[0];
  if (j == null) throw new Error('Unmatched battle ' + d.name);
  free.delete(j); order.push(j);
  const area = areaFor(d.loc);
  if (runs.at(-1)?.area !== area) runs.push({area, loc, split: d.split.replace(/ Split$/, ' split'), ts: []});
  runs.at(-1).ts.push(j);
  P.trainers[j].pl = loc.replace(/\b[A-Z]{2,}\b/g, w => w[0] + w.slice(1).toLowerCase());
}
// The area list's order is where wild Pokémon can first be caught, and stays. The longest run of the sheet's places
// that agrees with it gets its battles in those areas; every other stretch of the sheet (a gym fought after the mine,
// a lake whose trainers come late) becomes a trainers-only row right after the place the sheet had just left.
const old = list.map(r => r.a), idx = runs.map(r => old.indexOf(r.area));
const best = runs.map(() => 1), from = runs.map(() => -1);
for (let k = 0; k < runs.length; k++) for (let p = 0; p < k; p++) if (idx[p] < idx[k] && best[p] + 1 > best[k]) { best[k] = best[p] + 1; from[k] = p; }
const keep = new Set(); for (let k = best.indexOf(Math.max(...best)); k >= 0; k = from[k]) keep.add(k);
const visitsAfter = new Map(); let anchor = null;  // area -> visit rows that follow it
const names = new Set();
runs.forEach((r, k) => {
  if (keep.has(k)) { anchor = r.area; for (const j of r.ts) P.trainers[j].ar = r.area; return; }
  let id = `${r.loc} · ${r.split}`; for (let c = 2; names.has(id); c++) id = `${r.loc} ${c} · ${r.split}`;
  names.add(id);
  (visitsAfter.get(anchor) || visitsAfter.set(anchor, []).get(anchor)).push({a: r.loc, v: r.split, id, m: []});
  for (const j of r.ts) P.trainers[j].ar = id;
});
const out = [...(visitsAfter.get(null) || [])];
for (const r of list) { out.push(r); out.push(...(visitsAfter.get(r.a) || [])); }
const rows = runs;
// Trainers in the sheet's order, then any the sheet doesn't have (kept for the calc, placed nowhere).
const extra = [...free].map(i => P.trainers[i]);
for (const t of extra) delete t.ar;
P.trainers = [...order.map(i => P.trainers[i]), ...extra];
fs.writeFileSync(new URL('../src/packs/pk.json', import.meta.url), JSON.stringify(P));
fs.writeFileSync(new URL('../src/nuzroutes/emi-pk.json', import.meta.url), JSON.stringify(out));
console.log(`pk: ${order.length} battles placed: ${keep.size} stretches in their areas, ${runs.length - keep.size} trainers-only rows. Not in the sheet: ${extra.map(t => t.name).join('; ') || 'none'}`);
console.log(out.map(r => r.v ? `[${r.id}]` : r.a).join(' | '));
