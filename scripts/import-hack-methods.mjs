// How each wild Pokémon is found in Drayano's hacks, from their own documentation, for the Nuzlocke page's method
// icons. Same shape as import-encounter-methods.mjs: src/nuzmethods/<name>.json = {location id: {species: [[how, min, max, rate %]]}}.
//   node scripts/import-hack-methods.mjs <folder with the wiki repos>
// Renegade Platinum: renegade-platinum-wiki/data/documentation/Wild Pokemon.txt
// Sacred Gold / Storm Silver: sgss-wiki/data/documentation/Pokemon Locations.txt
// Blaze Black / Volt White: bbvw-wiki/src/files/Wild Pokemon.txt
// Blaze Black 2 / Volt White 2 Redux: bbvw2-redux-wiki/data/documentation/Wild Area Changes.txt (+ Gift Pokemon.txt)
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
const root = process.argv[2] || '/home/user/zhenga8533-archive';
const tid = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const mon = s => s.trim().toLowerCase().replace(/♂/g, '-m').replace(/♀/g, '-f').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[.'’:]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');

function store() {
  const out = {};
  const add = (loc, sp, how, lo, hi, pct) => {
    const S = mon(sp); if (!S) return;
    const parts = loc.split('~')[0].replace(/^The /, '').split(/ - /);
    for (const L of new Set([tid(parts.join(' ')), ...parts.map(tid)].filter(Boolean)))
    for (const k of new Set([S, S.split('-')[0]])) {   // forms ("basculin-blue-striped") also under the base name
      const w = ((out[L] ||= {})[k] ||= []), have = w.find(x => x[0] === how);
      if (!have) w.push([how, lo || 0, hi || lo || 0, pct || 0]);
      else { if (lo && (!have[1] || lo < have[1])) have[1] = lo; if (hi > have[2]) have[2] = hi; if (pct > have[3]) have[3] = pct; }
    }
  };
  return {out, add};
}
const list = s => [...s.matchAll(/([^,()]+?)\s*\((\d+)%\)/g)].map(m => [m[1].trim(), +m[2]]);

// ---- Renegade Platinum ----
function rp(text) {
  const {out, add} = store(); const ROD = {'Old Rod': [10, 'old-rod'], 'Good Rod': [25, 'good-rod'], 'Super Rod': [50, 'super-rod']};
  let area = '', walk = [], surf = [], honey = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].replace(/\r$/, '');
    const lv = l.match(/^(?:Wild )?Levels?:\s*(.*)/);
    if (lv) {
      area = lines[i - 1].trim(); walk = []; surf = []; honey = [];
      for (const m of lv[1].matchAll(/(\d+)(?:\s*-\s*(\d+))?\s*\(([^)]+)\)/g)) (/surf/i.test(m[3]) ? surf : /honey/i.test(m[3]) ? honey : walk).push(+m[1], +(m[2] || m[1]));
      continue;
    }
    const m = l.match(/^(Morning|Day|Night|Poké Radar|Honey Tree|Surf|Old Rod|Good Rod|Super Rod)\s{2,}(.*)$/);
    if (!m || !area) continue;
    for (const [sp, pct] of list(m[2])) {
      if (ROD[m[1]]) add(area, sp, ROD[m[1]][1], ROD[m[1]][0], ROD[m[1]][0], pct);
      else if (m[1] === 'Surf') add(area, sp, 'surfing', Math.min(...surf), Math.max(...surf), pct);
      else if (m[1] === 'Poké Radar') add(area, sp, 'radar', Math.min(...walk), Math.max(...walk), pct);
      else if (m[1] === 'Honey Tree') add(area, sp, 'honey', honey[0] || 0, honey[1] || 0, pct);
      else add(area, sp, 'walking', Math.min(...walk), Math.max(...walk), pct);
    }
  }
  return out;
}

// ---- Sacred Gold / Storm Silver ----
function sgss(text) {
  const {out, add} = store(); const lines = text.split('\n').map(l => l.replace(/\r$/, ''));
  let area = '', lo = 0, hi = 0, how = '', buf = '';
  const HOW = h => /^surf/i.test(h) ? 'surfing' : /^old rod/i.test(h) ? 'old-rod' : /^good rod/i.test(h) ? 'good-rod' : /^super rod/i.test(h) ? 'super-rod'
    : /^rock smash/i.test(h) ? 'rock' : /^swarm/i.test(h) ? 'swarm' : /sound/i.test(h) ? 'radio' : /^(grass|cave|building|morning|day|night)/i.test(h) ? 'walking' : '';
  const flush = () => {
    if (!how || !area) return;
    if (how === 'radio') for (const sp of buf.split(',')) sp.trim() && add(area, sp, 'radio', lo, hi, 0);
    else for (const [sp, pct] of list(buf)) add(area, sp, how, how === 'walking' || how === 'swarm' ? lo : 0, how === 'walking' || how === 'swarm' ? hi : 0, pct);
    buf = '';
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    const wl = l.match(/^(?:(?:Storm Silver|Sacred Gold) )?Wild Levels:\s*(?:N\/A|(\d+)(?:\s*[–-]\s*(\d+))?)/);
    if (wl) {
      flush(); how = '';
      if (!/^(Storm Silver|Sacred Gold)/.test(l) || !/Wild Levels/.test(lines[i - 1] || '')) {
        let j = i - 1; while (j >= 0 && /Wild Levels/.test(lines[j])) j--; area = lines[j].trim();
      }
      lo = +(wl[1] || 0); hi = +(wl[2] || wl[1] || 0); continue;
    }
    const h = l.match(/^([A-Z][^:(%]*):\s*(.*)$/);
    if (h && HOW(h[1])) { flush(); how = HOW(h[1]); buf = h[2]; continue; }
    if (!l) { flush(); continue; }
    if (how) buf += ' ' + l;
  }
  flush();
  return out;
}

// ---- Blaze Black 2 / Volt White 2 Redux ----
function bb2(text, gifts) {
  const {out, add} = store(); const lines = text.split('\n').map(l => l.replace(/\r$/, ''));
  const HOW = h => /fish/i.test(h) ? 'super-rod' : /surf|^normal, (undella|humilau)|^dark spot, (undella|humilau)|swamp/i.test(h) ? 'surfing' : /event/i.test(h) ? 'static' : 'walking';
  let area = '', heads = [];
  for (const l of lines) {
    const a = l.match(/^~+\s*(.+?)\s*~+$/); if (a) { area = a[1]; heads = []; continue; }
    if (/:\s*$/.test(l) && !/Lv\./.test(l)) { heads = l.split(/:\s+/).map(s => s.replace(/:$/, '').trim()).filter(Boolean).map(HOW); continue; }
    if (!heads.length || !area) continue;
    const ms = [...l.matchAll(/\s*(.+?)\s+Lv\.\s*(\d+)(?:-(\d+))?\s+(\d+)%/g)];
    ms.forEach((m, i) => add(area, m[1], heads[Math.min(i, heads.length - 1)], +m[2], +(m[3] || m[2]), +m[4]));
  }
  // Gifts: "Snivy, Tepig or Oshawott." over a "---" line, then "Location: Aspertia City, Lookout Spot." and "Level: 5".
  if (gifts) {
    const g = gifts.split('\n').map(l => l.replace(/\r$/, ''));
    for (let i = 1; i < g.length; i++) {
      if (g[i].trim() !== '---') continue;
      const head = g[i - 1].trim(), egg = /\bEgg\.?$/.test(head);
      const names = head.replace(/\.$/, '').replace(/\s*Egg$/, '').split(/,\s*|\s+or\s+|\s+and\s+/).map(x => x.trim()).filter(Boolean);
      const loc = (g.slice(i + 1, i + 4).find(l => /^Location:/.test(l)) || '').replace(/^Location:\s*/, '').split(/,/)[0].trim();
      const lv = +((g.slice(i + 1, i + 5).find(l => /^Level:/.test(l)) || '').match(/\d+/) || [0])[0];
      if (loc) for (const n of names) add(loc, n, egg ? 'egg' : 'gift', lv, lv, 0);
    }
  }
  return out;
}

// ---- Blaze Black / Volt White ----
function bbvw(text) {
  const {out, add} = store(); let area = '';
  const HOW = h => /fish/i.test(h) ? 'super-rod' : /surf/i.test(h) ? 'surfing' : /grass|cave|walk|dust|shadow|floor|sand|bridge/i.test(h) ? 'walking' : '';
  for (const raw of text.split('\n')) {
    const l = raw.replace(/\r$/, '').trim();
    if (!l || /^=+$/.test(l)) continue;
    const m = l.match(/^([A-Za-z][^:]*):\s*(.*\(\d+%\).*)$/);
    if (!m) { area = l; continue; }
    const how = HOW(m[1]) || 'walking';
    for (const [sp, pct] of list(m[2])) add(area, sp, how, 0, 0, pct);
  }
  return out;
}

const doc = p => `${root}/${p}`;
const jobs = [
  ['hack-bbvw', () => bbvw(readFileSync(doc('bbvw-wiki/src/files/Wild Pokemon.txt'), 'utf8'))],
  ['hack-renplat', () => rp(readFileSync(doc('renegade-platinum-wiki/data/documentation/Wild Pokemon.txt'), 'utf8'))],
  ['hack-sgss', () => sgss(readFileSync(doc('sgss-wiki/data/documentation/Pokemon Locations.txt'), 'utf8'))],
  ['hack-bb2redux', () => bb2(readFileSync(doc('bbvw2-redux-wiki/data/documentation/Wild Area Changes.txt'), 'utf8'),
    existsSync(doc('bbvw2-redux-wiki/data/documentation/Gift Pokemon.txt')) ? readFileSync(doc('bbvw2-redux-wiki/data/documentation/Gift Pokemon.txt'), 'utf8') : '')],
];
for (const [name, f] of jobs) {
  const out = f(); writeFileSync(`src/nuzmethods/${name}.json`, JSON.stringify(out));
  console.log(name, Object.keys(out).length, 'areas', Object.values(out).reduce((n, a) => n + Object.keys(a).length, 0), 'species entries');
}
