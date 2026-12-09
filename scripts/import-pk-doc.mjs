// Platinum Kaizo's trainers, checked against the hack's documentation: the official Platinum Kaizo Docs sheet, as
// rendered battle by battle at github.com/Owakeningowl/platinum-kaizo-trainer-sheet (the Google Sheet itself can't be
// read from here). Emi's Calc data (scripts/import-emi.ts) is an older version of the hack: where the two differ, the
// documentation wins. Teams that match keep Emi's IVs; teams that changed are replaced; battles Emi's data lacks are added.
// Usage: node scripts/import-pk-doc.mjs [path to the sheet's index.html]   (fetched from GitHub when not given)
//    or: node scripts/import-pk-doc.mjs splits.json   (the official sheet's split tabs, read from its .xlsx download by
//        scripts/pk-sheet-splits.py: the sheet itself, which wins over the GitHub copy)
import fs from 'node:fs';
const URL_DOC = 'https://raw.githubusercontent.com/Owakeningowl/platinum-kaizo-trainer-sheet/main/index.html';
const fromSheet = /\.json$/.test(process.argv[2] || '');
const html = fromSheet ? '' : process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : await (await fetch(URL_DOC)).text();
const ent = s => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d));
const txt = s => ent(s.replace(/<[^>]+>/g, '')).trim();
const n = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// ---- The documentation, battle by battle ----
const doc = [];
let loc = '', split = '';
for (const m of html.matchAll(/<h1 class="location">([\s\S]*?)<\/h1>|<h1>([^<]*)<\/h1>|<table class="content-table pk-table"([^>]*)>([\s\S]*?)<\/table>/g)) {
  if (m[1] != null) { loc = txt(m[1].replace(/<span class="trainer-note[\s\S]*$/, '')); continue; }
  if (m[2] != null) { split = txt(m[2]); continue; }
  const t = m[4];
  const cap = t.match(/<caption[^>]*>([\s\S]*?)<\/caption>/);
  const name = cap ? txt(cap[1].replace(/<span class="trainer-note[\s\S]*$/, '')) : '';
  const rows = [...t.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[hd](?![^>]*pk-trainer)[^>]*>([\s\S]*?)<\/t[hd]>/g)].map(c => txt(c[1])));
  if (rows.length < 6) continue;
  const mons = [];
  rows[1].forEach((sp, k) => {
    sp = sp.replace(/[♂♀/]/g, '').trim();
    if (!sp) return;
    const g = r => (rows[r] && rows[r][k]) || '';
    mons.push({s: species(sp), l: +g(2).replace(/\D/g, '') || 0, n: g(5).split('/')[0].trim(), a: g(4), it: item(g(3)), m: [6, 7, 8, 9].map(g).filter(Boolean).map(move)});
  });
  doc.push({split, loc, name, mons, double: /DOUBLE|MULTI|TAG/i.test(name)});
}

if (fromSheet) for (const b of JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).battles) {
  const loc = b.loc.replace(/\s*\(.*$/, '').replace(/\*+$/, '').trim(), split = b.split.replace(/ Split$/, ' split');
  const mons = b.mons.map(m => ({s: species(m.s.replace(/[♂♀/]/g, '').trim().replace(/[A-Z]{2,}/g, w => w[0] + w.slice(1).toLowerCase())), l: m.l, n: m.n.split('/')[0].trim(), a: m.a, it: item(m.it), m: m.m.map(move)}));
  doc.push({split, loc, name: b.name, mons, double: /DOUBLE|MULTI|TAG/i.test(b.name)});
}

// The sheet's spellings, as the calc names them.
function species(s) {
  const forms = {'Shellos West': 'Shellos', 'Shellos East': 'Shellos', 'Gastrodon West': 'Gastrodon', 'Gastrodon East': 'Gastrodon'};
  s = s.replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ');
  if (forms[s.replace('-', ' ')]) return forms[s.replace('-', ' ')];
  const fix = {MrMime: 'Mr. Mime', MimeJr: 'Mime Jr.', PorygonZ: 'Porygon-Z', HoOh: 'Ho-Oh', Farfetchd: "Farfetch'd", NidoranM: 'Nidoran-M', NidoranF: 'Nidoran-F', 'Burmy-Sandy': 'Burmy', 'Burmy-Trash': 'Burmy', 'Burmy-Plant': 'Burmy'};
  return fix[s] || s;
}
function item(s) { const fix = {'Lax Inscence': 'Lax Incense', Stick: 'Leek', BrightPowder: 'Bright Powder', NeverMeltIce: 'Never-Melt Ice', SilverPowder: 'Silver Powder', TwistedSpoon: 'Twisted Spoon', DeepSeaScale: 'Deep Sea Scale', DeepSeaTooth: 'Deep Sea Tooth', BlackGlasses: 'Black Glasses'}; return fix[s] || s; }
function move(s) {
  const hp = s.match(/^HP (\w+)$/); if (hp) return `Hidden Power ${hp[1]}`;
  const fix = {'Solar-Beam': 'Solar Beam', SolarBeam: 'Solar Beam', AncientPower: 'Ancient Power', SelfDestruct: 'Self-Destruct', 'Faint Attack': 'Feint Attack', SmellingSalts: 'Smelling Salt', GrassWhistle: 'Grass Whistle',
    'Weather Ball Fire': 'Fire Ball', 'Weather Ball Water': 'Water Ball', 'U-Turn': 'U-turn', Rollout: 'Accelerock', 'Mud Slap': 'Mud-Slap', 'Double Edge': 'Double-Edge', 'X-Scissor': 'X-Scissor',
    ThunderPunch: 'Thunder Punch', ThunderShock: 'Thunder Shock', DynamicPunch: 'Dynamic Punch', DragonBreath: 'Dragon Breath', BubbleBeam: 'Bubble Beam', DoubleSlap: 'Double Slap', PoisonPowder: 'Poison Powder',
    SonicBoom: 'Sonic Boom', ExtremeSpeed: 'Extreme Speed', 'Hi Jump Kick': 'High Jump Kick', ViceGrip: 'Vise Grip', 'Vice Grip': 'Vise Grip', SmokeScreen: 'Smokescreen', 'Sand-Attack': 'Sand Attack', 'Softboiled': 'Soft-Boiled'};
  return fix[s] || s;
}

// ---- Match it to the pack ----
const path = new URL('../src/packs/pk.json', import.meta.url);
const P = JSON.parse(fs.readFileSync(path, 'utf8'));
const base = s => n(s).replace(/(speed|attack|defense|normal|frost|heat|wash|fan|mow|west|east|sandy|trash|plant|origin|altered|sky|land)$/, '');
const key = ms => ms.map(m => base(m.s) + m.l).sort().join(',');
const plainName = s => s.split(' · ')[0].replace(/\s*\(.*$/, '').replace(/[♂♀]/g, '').replace(/(\s+#?\d+)+$/, '').trim();
const placeOf = s => n((s.split(' · ')[1] || '').replace(/\s*\(.*$/, ''));
const free = new Set(P.trainers.map((_, i) => i));
const byKey = new Map(); P.trainers.forEach((t, i) => byKey.set(key(t.mons), [...(byKey.get(key(t.mons)) || []), i]));
let same = 0, changed = 0, added = 0, detail = 0; const report = [];
const merge = (t, d, whole) => {
  const iv = t.mons[0]?.iv || [31, 31, 31, 31, 31, 31];
  const before = JSON.stringify(t.mons);
  t.mons = d.mons.map(dm => {
    const old = t.mons.find(m => base(m.s) === base(dm.s) && (whole || m.l === dm.l));
    return {s: dm.s === base(dm.s) && old && base(old.s) === base(dm.s) ? old.s : dm.s, l: dm.l, n: dm.n || old?.n || 'Hardy', a: dm.a || old?.a || '', it: dm.it || '', m: dm.m.length ? dm.m : old?.m || [], iv: old?.iv || iv, ev: old?.ev || [0, 0, 0, 0, 0, 0]};
  });
  return before !== JSON.stringify(t.mons);
};
const sameName = (a, b) => n(plainName(a)).endsWith(n(plainName(b).split(' ').pop() || '')) || n(plainName(b)).endsWith(n(plainName(a).split(' ').pop() || ''));
const pending = [];
for (const d of doc) {
  const i = (byKey.get(key(d.mons)) || []).find(j => free.has(j) && placeOf(P.trainers[j].name).startsWith(n(d.loc).slice(0, 6)) )
    ?? (byKey.get(key(d.mons)) || []).find(j => free.has(j) && sameName(P.trainers[j].name, d.name));
  if (i == null) { pending.push(d); continue; }
  free.delete(i); same++;
  if (merge(P.trainers[i], d, false)) detail++;
}
for (const d of pending) {
  // The same trainer in the same place with a changed team (levels, a Pokémon swapped).
  const nm = n(plainName(d.name)), last = n(plainName(d.name).split(' ').pop() || '');
  const cands = [...free].filter(j => { const t = P.trainers[j]; return n(plainName(t.name)).endsWith(last) && placeOf(t.name).slice(0, 6) === n(d.loc).slice(0, 6); });
  const overlap = j => P.trainers[j].mons.filter(m => d.mons.some(x => base(x.s) === base(m.s))).length;
  // Else the same trainer somewhere the two sources name differently (Veilstone Warehouse is Galactic HQ), when most of the team agrees.
  const elsewhere = [...free].filter(j => sameName(P.trainers[j].name, d.name) && overlap(j) >= Math.max(3, d.mons.length - 1));
  const i = cands.sort((a, b) => overlap(b) - overlap(a))[0] ?? elsewhere.sort((a, b) => overlap(b) - overlap(a))[0];
  if (i != null && overlap(i) >= Math.min(2, d.mons.length)) {
    free.delete(i); changed++;
    report.push(`changed: ${P.trainers[i].name}: ${P.trainers[i].mons.map(m => m.s + ' ' + m.l).join(', ')}  ->  ${d.mons.map(m => m.s + ' ' + m.l).join(', ')}`);
    merge(P.trainers[i], d, true);
    continue;
  }
  const extra = (d.name.match(/\((.*)\)\s*$/) || [])[1];
  P.trainers.push({id: `doc:${P.trainers.length}`, name: `${plainName(d.name)} · ${d.loc}${extra ? ` ((${extra}))` : ''}`, battle: /DOUBLE|MULTI/i.test(d.name) ? 'Doubles' : 'Singles',
    mons: d.mons.map(dm => ({...dm, n: dm.n || 'Hardy', iv: [31, 31, 31, 31, 31, 31], ev: [0, 0, 0, 0, 0, 0]}))});
  added++; report.push(`added: ${P.trainers.at(-1).name}: ${d.mons.map(m => m.s + ' ' + m.l).join(', ')}`);
}
P.source = "Emi's Calc (emilyploszaj/emi.dev), checked against the Platinum Kaizo Docs" + (fromSheet ? ' (official sheet)' : '');
fs.writeFileSync(path, JSON.stringify(P));
console.log(`pk: ${doc.length} documented battles. ${same} teams match (${detail} with items, abilities, natures or moves corrected), ${changed} changed teams replaced, ${added} added. ${free.size} of Emi's trainers aren't in the documentation (kept).`);
console.log(report.join('\n'));
