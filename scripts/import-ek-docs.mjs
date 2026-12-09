// Emerald Kaizo's trainers and areas from its documentation (scripts/data/ek-docs.json, read by scripts/ek-docs.mjs from
// the EK Mastersheet and Rival Teams). Dynamic Calc's Emerald Kaizo data splits teams by level ("Lvl 14 Leader Roxanne"
// and "Lvl 15 Leader Roxanne" are halves of one team), so each documented battle is rebuilt whole from the docs. Where a
// Pokémon also appears in Dynamic Calc's data it keeps that data's ability, nature and IVs when the docs don't give them.
// Writes src/packs/ek.json (trainers, in battle order, each with its area `ar` and place `pl`) and
// src/nuzroutes/doc-ek.json (the Mastersheet's areas in play order with their wild Pokémon).
// Usage: node scripts/import-ek-docs.mjs
import fs from 'node:fs';
const rd = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const D = rd('./data/ek-docs.json'), P = rd('../src/packs/ek.json');
const n = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const title = s => s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

// ---- Names as the calc spells them ----
const SPECIES = new Map(Object.keys(P.species).map(k => [n(k), k]));
const TYPO = {pidgeott: 'Pidgeotto'};
const species = (s, g) => /^nidoran$/i.test(s) ? (g === 'f' ? 'Nidoran-F' : 'Nidoran-M') : SPECIES.get(n(s)) || TYPO[n(s)] || title(s);
const MOVES = new Map(Object.keys(P.moves).map(k => [n(k), k]));
const TYPES = {fight: 'Fighting', fighting: 'Fighting'};
const MOVE_FIX = {solarbeam: 'Solar Beam', ancientpower: 'Ancient Power', extremespeed: 'Extreme Speed', thunderpunch: 'Thunder Punch', dynamicpunch: 'Dynamic Punch',
  dragonbreath: 'Dragon Breath', smokescreen: 'Smokescreen', poisonpowder: 'Poison Powder', grasswhistle: 'Grass Whistle', softboiled: 'Soft-Boiled', selfdestruct: 'Self-Destruct',
  sonicboom: 'Sonic Boom', doubleslap: 'Double Slap', bubblebeam: 'Bubble Beam', thundershock: 'Thunder Shock', hijumpkick: 'High Jump Kick', faintattack: 'Feint Attack', willowisp: 'Will-O-Wisp', sandattack: 'Sand Attack', xscissors: 'X-scissors', mudslap: 'Mud-Slap', doubleedge: 'Double-Edge'};
const unknown = new Set(), abFixed = [];
const move = s => {
  const hp = s.match(/^HP\s+(\w+)$/i); if (hp) return `Hidden Power ${TYPES[n(hp[1])] || title(hp[1])}`;
  const k = n(s); const fixed = MOVE_FIX[k];
  const hit = MOVES.get(k) || (fixed && (MOVES.get(n(fixed)) || fixed));
  if (!hit) unknown.add(s);
  return hit || title(s);
};
const ITEMS = new Map(); for (const t of P.trainers) for (const m of t.mons) if (m.it) ITEMS.set(n(m.it), m.it);
const ITEM_FIX = {stick: 'Leek', brightpowder: 'Bright Powder', twistedspoon: 'Twisted Spoon', blackglasses: 'Black Glasses', silverpowder: 'Silver Powder', nevermeltice: 'Never-Melt Ice', deepseatooth: 'Deep Sea Tooth', deepseascale: 'Deep Sea Scale', kingsrock: "King's Rock"};
const item = s => !s ? '' : ITEMS.get(n(s)) || ITEMS.get(n(ITEM_FIX[n(s)] || '')) || ITEM_FIX[n(s)] || title(s);

// ---- Dynamic Calc's halves of each team, for abilities, natures and IVs ----
const plain = s => n(s.replace(/^Lvl -?\d+ /, '').split(' @')[0].replace(/\|[^|]*\|/g, '').replace(/#[\d.]+/g, '').replace(/\[.*$/, '').replace(/\(.*$/, '')
  .replace(/^(Pkmn|Pokémon) Trainer /, 'Trainer ').replace(/^Aqua Grunt/, 'Team Aqua Grunt'));
const lastWord = s => n((s.replace(/\[.*$/, '').replace(/\(.*$/, '').trim().split(/\s+/).pop()) || '');
const pool = P.trainers.map((t, i) => ({t, i, last: lastWord(t.name.replace(/^Lvl -?\d+ /, '').split(' @')[0].replace(/\|[^|]*\|/g, '').replace(/#[\d.]+/g, ''))}));
const used = new Set();  // Dynamic Calc Pokémon already taken: "trainer index|slot"
function fromCalc(name, dm) {
  const last = lastWord(name.replace(/#\d+/g, '').replace(/\|[^|]*\|/g, ''));
  for (const {t, i, last: l} of pool) { if (l !== last) continue;
    const k = t.mons.findIndex((m, j) => !used.has(`${i}|${j}`) && n(m.s) === n(dm.s) && m.l === dm.l);
    if (k >= 0) { used.add(`${i}|${k}`); return t.mons[k]; } }
  return null;
}
// The hack's ability for the species (EK Learnsets), else the species' usual one (left to the calc).
// Ability names as the calc spells them (the docs write "Lightningrod", "Clorophyll"): known from every game's trainers.
const AB_NAMES = new Map();
for (const f of fs.readdirSync(new URL('../src/packs/', import.meta.url)).filter(f => f.endsWith('.json') && f !== 'index.json'))
  for (const t of JSON.parse(fs.readFileSync(new URL('../src/packs/' + f, import.meta.url), 'utf8')).trainers || []) for (const m of t.mons) if (m.a) AB_NAMES.set(n(m.a), m.a);
const AB_FIX = {clorophyll: 'chlorophyll'};
const abName = a => AB_NAMES.get(AB_FIX[n(a)] || n(a));
const EK_AB = new Map(Object.entries(D.abilities || {}).map(([k, v]) => [n(k.replace(/\((m|f)\)/, '$1')), v.map(abName).filter(Boolean)]).filter(([, v]) => v.length));
const defAbility = s => (P.species[s]?.ab || []).find(Boolean) || (EK_AB.get(n(s)) || []).find(Boolean) || '';
const build = (name, mons) => mons.map(d => {
  const s = species(d.s, d.g), c = fromCalc(name, {s, l: d.l});
  let m = d.m.map(move);
  if (c && EK_AB.has(n(s)) && !EK_AB.get(n(s)).includes(c.a)) { abFixed.push(`${s}: ${c.a} -> ${EK_AB.get(n(s))[0]}`); c.a = EK_AB.get(n(s))[0]; }
  // "Weather Ball" in the docs is one of the hack's typed Weather Balls when the calc's data says so.
  if (c) m = m.map(x => x === 'Weather Ball' ? c.m.find(y => /^Weather Ball/.test(y)) || x : x);
  const iv = d.iv ?? c?.iv?.[0] ?? 31;
  return {s, l: d.l, n: d.n || c?.n || 'Hardy', a: c?.a || defAbility(s), it: item(d.it), m, iv: [iv, iv, iv, iv, iv, iv], ev: [0, 0, 0, 0, 0, 0]};
});

// ---- Battles in the Mastersheet's order; rival fights from Rival Teams, all six versions ----
const TRIO = ['Treecko', 'Torchic', 'Mudkip'], LINES = [['Treecko', 'Grovyle', 'Sceptile'], ['Torchic', 'Combusken', 'Blaziken'], ['Mudkip', 'Marshtomp', 'Swampert']];
const rivalAt = new Map(); for (const r of D.rivals) (rivalAt.get(r.place) || rivalAt.set(r.place, []).get(r.place)).push(r);
const trainers = [], rows = [], seen = new Map(); let rivalN = 0;
const clean = a => a.replace(/\s*\(Optional\)\s*$/i, '').trim();
for (const A of D.areas) {
  const id = clean(A.a);
  let row = seen.get(id);
  if (!row) { row = {a: id, m: []}; seen.set(id, row); rows.push(row); }
  else if (A.trainers.length) { const v = {a: id, v: /\(Optional\)/i.test(A.a) ? 'optional' : 'later', id: `${A.a} · ${rows.length}`, m: []}; rows.push(v); row = Object.assign(v, {enc: row}); }
  // Wild Pokémon: all of an area's go on its first row (surfing and fishing listed when you can first get them).
  const encRow = row.enc || row;
  for (const e of A.enc) {
    const sp = species(e.s).toLowerCase().replace(/[’'.]/g, '').replace(/\s+/g, '-');
    const have = encRow.m.find(x => x[0] === sp);
    if (have) { if (!have[3].split(', ').includes(e.how)) have[3] += ', ' + e.how; have[2] = Math.max(have[2], e.pct); if (e.how === 'walking') have[1] = have[1] ? Math.min(have[1], e.lo) : e.lo; }
    else encRow.m.push([sp, e.how === 'walking' ? e.lo : 0, e.pct, e.how]);
  }
  const ar = row.id || row.a;
  for (const T of A.trainers) {
    const nm = T.name.replace(/\s*\[.*\]\s*$/, '').replace(/^Pkmn Trainer/, 'Pokémon Trainer'), dbl = /Double Battle/i.test(T.name);
    const pl = T.place && !/Optional/i.test(T.place) ? T.place : A.a;
    if (/^Pokémon Trainer (May|Brendan)$/.test(nm) && rivalAt.has(A.a)) {
      rivalN++;
      for (const r of rivalAt.get(A.a)) {
        const fam = (TRIO.indexOf(r.starter) + 1) % 3, rival = r.player === 'Male' ? 'May' : 'Brendan';
        const lab = LINES[fam].slice().reverse().find(x => r.mons.some(m => n(m.s) === n(x))) || LINES[fam][0];
        const name = `Pokémon Trainer ${rival} #${rivalN} |${lab}|`;
        trainers.push({id: `ek:${name}:${r.player}`, name: `${name} · ${A.a} ((${r.player} player, ${r.starter}))`, battle: 'Singles', mons: build(name, r.mons), ar, pl});
      }
      continue;
    }
    const name = `${nm} · ${pl}`;
    // A note right above a trainer is about it only when it names them ("Glacia's battle is always rainy").
    const note = T.note && n(T.note).includes(lastWord(nm)) ? T.note : '';
    trainers.push({id: `ek:${trainers.length}`, name: note ? `${name} ((${note}))` : name, battle: dbl ? 'Doubles' : 'Singles', mons: build(nm, T.mons), ar, pl});
  }
}
for (const r of rows) delete r.enc;
const before = P.trainers.length;
P.trainers = trainers;
P.source = 'EK Mastersheet and Rival Teams (Emerald Kaizo documentation), with abilities from Dynamic Calc (hzla/Dynamic-Calc)';
fs.writeFileSync(new URL('../src/packs/ek.json', import.meta.url), JSON.stringify(P));
fs.writeFileSync(new URL('../src/nuzroutes/doc-ek.json', import.meta.url), JSON.stringify(rows));
const idx = rd('../src/nuzroutes/index.json'); idx['doc-ek'] = {title: 'Emerald Kaizo', from: 'EK Mastersheet', areas: rows.filter(r => !r.v).length, bosses: 0};
fs.writeFileSync(new URL('../src/nuzroutes/index.json', import.meta.url), JSON.stringify(idx, null, 1));
const fromCalcN = trainers.reduce((a, t) => a + t.mons.length, 0);
console.log(`ek: ${trainers.length} battles (was ${before} split entries), ${fromCalcN} Pokémon, ${used.size} matched to Dynamic Calc's data. ${rows.filter(r => !r.v).length} areas, ${rows.filter(r => r.v).length} later-visit rows.`);
if (abFixed.length) console.log(`Abilities set to EK Learnsets' (${abFixed.length}):`, [...new Set(abFixed)].join('; '));
if (unknown.size) console.log('Moves not in the calc:', [...unknown].join(', '));
