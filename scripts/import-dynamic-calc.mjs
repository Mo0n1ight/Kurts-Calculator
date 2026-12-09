// One-time import of ROM hack / older game data from Dynamic Calc (github.com/hzla/Dynamic-Calc, folder backups/).
// Each backup holds the game's Pokémon (types, base stats), moves (type, power, category) and every trainer's team.
// Writes slim packs to src/packs/<id>.json plus src/packs/index.json. Re-run only to refresh: node scripts/import-dynamic-calc.mjs
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://raw.githubusercontent.com/hzla/Dynamic-Calc/master/backups/';
// id, title, damage mechanics generation (from Dynamic Calc's presets, or the base game when it has none)
const GAMES = [
  ['em', 'Emerald', 3], ['fr', 'Fire Red', 3], ['pt', 'Platinum', 4], ['hgss', 'HeartGold/SoulSilver', 4],
  ['bw', 'Black/White', 5], ['bw2', 'Black 2/White 2', 5],
  ['ek', 'Emerald Kaizo', 3], ['fro', 'Fire Red Omega', 3], ['roysaph', 'Royal Sapphire', 3], ['navy', 'Navy Sapphire', 3],
  ['inc', 'Inclement Emerald', 8], ['inc-noev', 'Inclement Emerald (No EVs)', 8],
  ['rp', 'Renegade Platinum', 4], ['sgss', 'Sacred Gold/Storm Silver', 4], ['ster', 'Sterling Silver 1.16', 4], ['ster117', 'Sterling Silver 1.17', 4],
  ['azure', 'Azure Platinum', 4], ['garbgold', 'Garbage Gold Deluxe', 4], ['rg', 'Rose Gold', 4], ['lumi', 'Luminescent Platinum', 8],
  ['bb', 'Blaze Black/Volt White', 5], ['bb2', 'Blaze Black 2/Volt White 2', 5], ['bb2redux1-4', 'Blaze Black 2/Volt White 2 Redux 1.4', 5],
  ['vw', 'Vintage White', 5], ['vwplus', 'Vintage White Plus', 5], ['casc', 'Cascade White 2', 5], ['pitch', 'Pitch Black 2', 5], ['w2k', 'White 2 Kaizo', 5],
  ['ax', 'Ancestral X', 6], ['exwy', 'Eternal X/Wilting Y Insanity Rebalanced', 6], ['rrss', 'Rising Ruby/Sinking Sapphire', 6],
  ['pspm', 'Photonic Sun/Prismatic Moon', 7],
];
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..', 'src', 'packs');
fs.mkdirSync(out, {recursive: true});
const MOVE_FIX = {'Smelling Salt': 'Smelling Salts', 'Effect Toxic': '', 'Stealth Rocks': 'Stealth Rock', 'Forsight': 'Foresight', 'Zun Headbutt': 'Zen Headbutt'};
const STATS = ['hp', 'at', 'df', 'sa', 'sd', 'sp'];
// Keep packs from other importers (e.g. scripts/import-emi.ts) in the index.
let index = [];
try { index = JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8')).filter(g => !GAMES.some(x => x[0] === g.id)); } catch { /* first run */ }
for (const [id, title, gen] of GAMES) {
  const r = await fetch(BASE + id + '.js');
  if (!r.ok) { console.warn(`skip ${id}: ${r.status}`); continue; }
  const txt = await r.text();
  const d = JSON.parse(firstObject(txt)); // data only, never executed
  const species = {};
  for (const [name, p] of Object.entries(d.poks || {})) {
    if (!p?.bs) continue;
    species[fixSpecies(name)] = {t: p.types, bs: STATS.map(s => p.bs[s] ?? 0), ...(p.abilities ? {ab: p.abilities} : {})};
  }
  const moves = {};
  for (const [name, m] of Object.entries(d.moves || {})) moves[fixMove(name)] = [m.type, m.basePower ?? 0, m.category ?? 'Status'];
  const byTrainer = new Map();
  for (const [sp, sets] of Object.entries(d.formatted_sets || {})) {
    if (!sp.trim() || /^[-?]+$/.test(sp.trim())) continue;
    for (const [label, s] of Object.entries(sets)) {
      const key = s.tr_id ?? label;
      const name = label.replace(/^Lvl -?\d+\s*/, '').trim();
      if (!byTrainer.has(key)) byTrainer.set(key, {id: key, name, battle: s.battle_type || 'Singles', mons: []});
      const iv = s.ivs || {}, ev = s.evs || {};
      byTrainer.get(key).mons.push({i: s.sub_index ?? -1, s: fixSpecies(sp + (s.form && !/^\d+$/.test(String(s.form)) ? `-${s.form}` : '')), l: s.level, n: s.nature || 'Hardy',
        a: s.ability || '', it: s.item && s.item !== '-' && s.item !== 'None' ? s.item : '', m: (s.moves || []).map(fixMove).filter(m => m && !/^-+$/.test(m)),
        iv: STATS.map(k => iv[k] ?? 31), ev: STATS.map(k => ev[k] ?? 0)});
    }
  }
  const trainers = regroup([...byTrainer.values()]).map(t => ({...t, mons: t.mons.sort((a, b) => a.i - b.i).map(({i, ...m}) => m)}))
    .sort((a, b) => (typeof a.id === 'number' && typeof b.id === 'number' ? a.id - b.id : String(a.id).localeCompare(String(b.id))));
  const pack = {id, title, gen, source: 'Dynamic Calc (hzla/Dynamic-Calc)', species, moves, trainers};
  fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify(pack));
  index.push({id, title, gen, species: Object.keys(species).length, moves: Object.keys(moves).length, trainers: trainers.length});
  console.log(`${id}: ${title} gen ${gen}, ${Object.keys(species).length} species, ${Object.keys(moves).length} moves, ${trainers.length} trainers`);
}
index.sort((a, b) => a.gen - b.gen);
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));

// Some backups (most Gen 3 games, and the Gen 6-8 ones) have no trainer ids: each Pokémon is only labelled
// "Lvl <its level> <trainer name>", so grouping by label splits a team whose Pokémon differ in level (Emerald's Victory
// Road Wally came out as four trainers). Regroup by name: one team per first-slot Pokémon (sub_index 0), each later
// slot joining the team that has the slot before it, at the closest level.
function regroup(list) {
  if (list.some(t => typeof t.id === 'number')) return list;
  const byName = new Map();
  for (const t of list) byName.set(t.name, [...(byName.get(t.name) || []), ...t.mons]);
  const out = [];
  for (const [name, mons] of byName) {
    // Without slot numbers (Emerald Kaizo, Inclement Emerald) the labels are all there is to go on.
    if (mons.some(m => m.i < 0) || !mons.some(m => m.i > 0)) { out.push(...list.filter(t => t.name === name)); continue; }
    const battle = list.find(t => t.name === name).battle;
    const seeds = mons.filter(m => m.i === 0);
    if (seeds.length <= 1) { out.push({id: name, name, battle, mons}); continue; }
    const teams = seeds.map((m, k) => ({id: `${name}#${k + 1}`, name, battle, mons: [m]}));
    for (const m of mons.filter(m => m.i > 0).sort((a, b) => a.i - b.i || a.l - b.l)) {
      const free = teams.filter(t => !t.mons.some(x => x.i === m.i));
      const next = free.filter(t => t.mons.some(x => x.i === m.i - 1));
      const gap = t => Math.abs((t.mons.find(x => x.i === m.i - 1) || t.mons[t.mons.length - 1]).l - m.l);
      (next.length ? next : free.length ? free : teams).sort((a, b) => gap(a) - gap(b))[0].mons.push(m);
    }
    out.push(...teams);
  }
  return out;
}

// Cut out the first top-level {...} object (string-aware brace matching), ignoring any trailing statements.
function firstObject(txt) {
  const start = txt.indexOf('{');
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < txt.length; i++) {
    const c = txt[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return txt.slice(start, i + 1);
  }
  throw new Error('unterminated object');
}

function fixSpecies(n) {
  n = n.replace(/♂/g, '-M').replace(/♀/g, '-F').trim();
  const reg = {Alolan: 'Alola', Galarian: 'Galar', Hisuian: 'Hisui', Paldean: 'Paldea'};
  let m = n.match(/^(Alolan|Galarian|Hisuian|Paldean) (.+)$/); if (m) return `${m[2]}-${reg[m[1]]}`;
  m = n.match(/^(\S+) (\S+) Forme?$/); if (m) return `${m[1]}-${m[2]}`;
  return n.replace(/\s+(\d+)$/, '-$1');
}
function fixMove(n) { if (!n) return n; n = n.trim(); const hp = n.match(/^HP (\w+)$/); return hp ? `Hidden Power ${hp[1]}` : (n in MOVE_FIX ? MOVE_FIX[n] : n); }
