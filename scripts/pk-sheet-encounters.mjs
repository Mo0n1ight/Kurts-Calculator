// Platinum Kaizo's wild Pokémon, from the official Platinum Kaizo Docs sheet's Encounters tab (read from its .xlsx
// download by scripts/pk-sheet-splits.py). For each area the sheet lists, the grass (day and night included), surfing
// and fishing encounters are replaced by the sheet's; honey trees, Rock Smash, gifts, statics and trades stay as Emi's
// Calc had them (the sheet's tab doesn't list those). Swarms are left out, as before.
// Rates: each species' share of its method's slots, the highest across an area's columns (rooms, before and after
// events). Levels: the lowest grass level; water levels stay 0 as in the rest of the list.
// Usage: node scripts/pk-sheet-encounters.mjs   (after scripts/pk-sheet-order.mjs)
import fs from 'node:fs';
const url = new URL('../src/nuzroutes/emi-pk.json', import.meta.url);
const sheet = JSON.parse(fs.readFileSync(new URL('./data/pk-sheet-splits.json', import.meta.url), 'utf8'));
const rows = JSON.parse(fs.readFileSync(url, 'utf8'));
const n = s => s.toLowerCase().replace(/♀/g, 'f').replace(/♂/g, 'm').normalize('NFD').replace(/[^a-z0-9]/g, '');
const AREA = {restaurant: 'Grand Lake Restaurant', floromameadow: 'Floaroma Meadow', pokemonleague: 'Pokemon League', mtcoronet: 'Mt Coronet'};
const areas = rows.filter(r => !r.v), ids = areas.map(r => [n(r.a), r.a]);
const areaFor = nm => {
  const id = n(nm.replace(/\s+(B?\d+F|West|East|North|South)$/i, ''));
  if (AREA[id]) return AREA[id];
  return (ids.find(([x]) => x === id) || ids.find(([x]) => id.startsWith(x) && !/\d/.test(id.charAt(x.length))))?.[1];
};
// Species ids as the list writes them (PokeAPI's: "mime-jr", "nidoran-f").
const known = new Map(); for (const r of areas) for (const [sp] of r.m) known.set(n(sp), sp);
const spId = s => known.get(n(s)) || s.toLowerCase().replace(/♀/g, '-f').replace(/♂/g, '-m').replace(/[.'’]/g, '').replace(/\s+/g, '-');
const SHEET_METHODS = ['walking', 'surfing', 'old-rod', 'good-rod', 'super-rod'];

const byArea = new Map();
for (const c of sheet.encounters) {
  const a = areaFor(c.area); if (!a) { console.log('No area for', c.area); continue; }
  const col = new Map();  // method|species -> {rate, lo}
  for (const [meth, rate, sp, lo] of c.slots) {
    if (!SHEET_METHODS.includes(meth)) continue;
    const k = `${meth}|${spId(sp)}`, o = col.get(k) || {rate: 0, lo: Infinity};
    o.rate += rate; o.lo = Math.min(o.lo, lo || Infinity); col.set(k, o);
  }
  const m = byArea.get(a) || byArea.set(a, new Map()).get(a);
  for (const [k, o] of col) { const p = m.get(k); m.set(k, {rate: Math.max(p?.rate || 0, o.rate), lo: Math.min(p?.lo ?? Infinity, o.lo)}); }
}
const report = [];
for (const r of areas) {
  const s = byArea.get(r.a); if (!s) continue;
  const before = new Set(r.m.flatMap(([sp, , , how]) => how.split(', ').filter(h => SHEET_METHODS.includes(h)).map(h => `${h}|${sp}`)));
  const out = new Map();  // species -> [sp, lv, pct, hows[]]
  for (const meth of SHEET_METHODS) for (const [k, o] of [...s].filter(([k]) => k.startsWith(meth + '|')).sort((a, b) => b[1].rate - a[1].rate)) {
    const sp = k.split('|')[1], e = out.get(sp) || out.set(sp, [sp, 0, 0, []]).get(sp);
    if (meth === 'walking') e[1] = o.lo === Infinity ? 0 : o.lo;
    e[2] = Math.max(e[2], Math.round(o.rate * 100)); e[3].push(meth);
  }
  for (const [sp, lv, pct, how] of r.m) {
    const rest = how.split(', ').filter(h => !SHEET_METHODS.includes(h));
    if (!rest.length) continue;
    const e = out.get(sp);
    if (e) e[3].push(...rest); else out.set(sp, [sp, lv, pct, rest]);
  }
  const after = new Set([...s.keys()]);
  const added = [...after].filter(k => !before.has(k)), gone = [...before].filter(k => !after.has(k));
  if (added.length || gone.length) report.push(`${r.a}: ${added.length ? 'added ' + added.join(', ') : ''}${added.length && gone.length ? '; ' : ''}${gone.length ? 'removed ' + gone.join(', ') : ''}`);
  r.m = [...out.values()].map(([sp, lv, pct, how]) => [sp, lv, pct, how.join(', ')]);
}
fs.writeFileSync(url, JSON.stringify(rows));
console.log(`pk encounters: ${byArea.size} areas from the sheet, ${report.length} changed.\n` + report.join('\n'));
