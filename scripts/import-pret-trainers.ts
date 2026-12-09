// Mainline games' trainers, read from the pret disassemblies (github.com/pret): every trainer's full team as the game
// builds it, where it stands, and the game's own IVs/DVs and natures. Writes src/packs/<id>.json and index.json entries.
//   npx tsx scripts/import-pret-trainers.ts <folder holding pokered/ pokeyellow/ pokegold/ pokecrystal/ pokeruby/ pokediamond/>
// Red/Blue, Yellow (pokered, pokeyellow): parties.asm; DVs 9/8/8/8; leaders' extra moves from special_moves.asm; the map
//   from the map objects that battle them. Moves not listed are the level-up moves, filled in by the app.
// Gold/Silver, Crystal (pokegold, pokecrystal): parties.asm with moves and items; DVs per trainer class (dvs.asm);
//   the map's landmark from the map scripts that battle them.
// Ruby/Sapphire (pokeruby): trainer_parties.h; natures from the personality the game builds (see pret-gen3.mjs).
// Diamond/Pearl (pokediamond): trdata.json; IVs = difficulty * 31 / 255; natures from the game's personality value
//   (trainer_data.c CreateNPCTrainerParty); places come from the Platinum trainer document like Platinum's.
import fs from 'node:fs';
import path from 'node:path';
import {Generations} from '../vendor/smogon-calc/entry';
// @ts-ignore plain JS module
import {readGen3, NATURES} from './pret-gen3.mjs';

const root = process.argv[2] || '/tmp/pret';
const out = path.join(__dirname, '..', 'src', 'packs');
const toID = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const title = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\s+/g, ' ').trim();
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
const SPECIAL = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
const has = (p: string) => fs.existsSync(path.join(root, p));
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

interface Mon { s: string; l: number; n: string; a: string; it: string; m: string[]; iv: number[]; ev: number[] }
interface T { id: number; name: string; battle: string; mons: Mon[]; ar?: string; x?: number }

function namers(gen: number) {
  const gens = [gen, 9, 8, 7, 6, 5, 4, 3].map(n => Generations.get(n as any)) as any[];
  const map = (kind: string) => { const m = new Map<string, string>(); for (const g of [...gens].reverse()) for (const x of g[kind]) m.set(x.id, x.name); return m; };
  const S = map('species'), M = map('moves'), I = map('items');
  const MOVE_FIX: Record<string, string> = {psychicm: 'psychic', faintattack: 'feintattack', vicegrip: 'visegrip', hijumpkick: 'highjumpkick', ancientpower: 'ancientpower',
    smellingsalt: 'smellingsalts', conversion2: 'conversion2', selfdestruct: 'selfdestruct', sandattack: 'sandattack', doubleslap: 'doubleslap', dynamicpunch: 'dynamicpunch',
    solarbeam: 'solarbeam', thunderpunch: 'thunderpunch', poisonpowder: 'poisonpowder', sonicboom: 'sonicboom', softboiled: 'softboiled', extremespeed: 'extremespeed',
    dragonbreath: 'dragonbreath', bubblebeam: 'bubblebeam', featherdance: 'featherdance', grasswhistle: 'grasswhistle', smokescreen: 'smokescreen', mudslap: 'mudslap'};
  const ITEM_FIX: Record<string, string> = {psncureberry: 'psncureberry', przcureberry: 'przcureberry', miracleberry: 'miracleberry', mintberry: 'mintberry',
    iceberry: 'iceberry', burntberry: 'burntberry', bitterberry: 'bitterberry', goldberry: 'goldberry', berry: 'berry', twistedspoon: 'twistedspoon', blackglasses: 'blackglasses',
    nevermeltice: 'nevermeltice', silverpowder: 'silverpowder', brightpowder: 'brightpowder', kingsrock: 'kingsrock', deepseatooth: 'deepseatooth', deepseascale: 'deepseascale'};
  const missing = new Set<string>();
  const look = (m: Map<string, string>, raw: string, fix: Record<string, string> = {}) => {
    const id = toID(raw); const v = m.get(fix[id] || id); if (!v) missing.add(raw); return v || title(raw);
  };
  return {
    sp: (raw: string) => look(S, raw.replace(/^SPECIES_/, '').replace(/^NIDORAN_M$/, 'nidoranm').replace(/^NIDORAN_F$/, 'nidoranf')),
    mv: (raw: string) => look(M, raw.replace(/^MOVE_/, ''), MOVE_FIX),
    it: (raw: string) => { const r = raw.replace(/^ITEM_/, ''); return !r || r === 'NONE' || r === 'NO_ITEM' ? '' : look(I, r, ITEM_FIX); },
    missing, gens,
  };
}

function tables(gen: number, maxNum: number) {
  const g: any = Generations.get(gen as any);
  const species: Record<string, any> = {};
  for (const s of g.species) if (s.num >= 1 && s.num <= maxNum && !s.forme) species[s.name] = {t: s.types, bs: STATS.map(k => s.baseStats[k]), ...(gen >= 3 && s.abilities ? {ab: Object.values(s.abilities)} : {})};
  const moves: Record<string, [string, number, string]> = {};
  for (const m of g.moves) if (m.name && m.id !== 'nomove') moves[m.name] = [m.type, m.basePower || 0, gen >= 4 ? m.category : !m.basePower ? 'Status' : SPECIAL.includes(m.type) ? 'Special' : 'Physical'];
  return {species, moves};
}

// Gen 1-2 DVs as the app stores them (IV = DV * 2 + 1), HP's DV made from the others' low bits.
const dvIVs = (atk: number, def: number, spe: number, spc: number) => {
  const hp = ((atk & 1) << 3) | ((def & 1) << 2) | ((spe & 1) << 1) | (spc & 1);
  return [hp, atk, def, spc, spc, spe].map(v => Math.min(31, v * 2 + 1));
};
const ZERO = [0, 0, 0, 0, 0, 0];

// ---------- Gen 1 ----------
const KANTO_TOWNS = ['Pallet Town', 'Viridian City', 'Pewter City', 'Cerulean City', 'Vermilion City', 'Lavender Town', 'Celadon City', 'Fuchsia City',
  'Saffron City', 'Cinnabar Island', 'Indigo Plateau'];
function kantoArea(map: string) {
  if (/^SSAnne/i.test(map)) return 'S.S. Anne';
  if (/^(OaksLab|BluesHouse|RedsHouse)/i.test(map)) return 'Pallet Town';
  if (/^SilphCo/i.test(map)) return 'Silph Co.';
  if (/^(Lorelei|Bruno|Agatha|Lance|Champion)/.test(map)) return 'Indigo Plateau';
  for (const t of KANTO_TOWNS) if (map.startsWith(t.split(' ')[0])) return t;
  const w = map.replace(/(B?\d+F|Basement\w*|Rooms?\w*|Entrance|Gate\w*|Lobby|Elevator|Hideout\w*)$/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/(\d)([A-Z])/g, '$1 $2').trim();
  const fix: Record<string, string> = {'Mt Moon': 'Mt. Moon', 'S S Anne': 'S.S. Anne', 'SS Anne': 'S.S. Anne', 'Silph Co': 'Silph Co.', 'Rocket': 'Rocket Hideout', 'Pokemon Tower': 'Pokémon Tower',
    'Pokemon Mansion': 'Pokémon Mansion', 'Lance': 'Indigo Plateau', 'Loreleis': 'Indigo Plateau', 'Brunos': 'Indigo Plateau', 'Agathas': 'Indigo Plateau', 'Champions': 'Indigo Plateau'};
  return fix[w] || w.replace(/^Route (\d+).*$/, 'Route $1').replace(/^Mt\.?\s*/, 'Mt. ');
}
function gen1(repo: string, gen1Title: string) {
  const N = namers(1);
  const txt = read(`${repo}/data/trainers/parties.asm`);
  const classes = [...txt.matchAll(/^\s*dw (\w+)Data/gm)].map(m => m[1]);
  const names = [...read(`${repo}/data/trainers/names.asm`).matchAll(/li "([^"]*)"/g)].map(m => m[1]);
  const consts = [...read(`${repo}/constants/trainer_constants.asm`).matchAll(/trainer_const (\w+)/g)].map(m => m[1]).filter(c => c !== 'NOBODY');
  // Each class's parties, in order; a comment above a party names where it's fought.
  const parties = new Map<string, {mons: {l: number; s: string}[]; note: string; group: string}[]>();
  let cur = '', note = '';
  for (const line of txt.split('\n')) {
    const lab = line.match(/^(\w+)Data:/); if (lab) { cur = lab[1]; parties.set(cur, []); note = ''; continue; }
    const c = line.match(/^;\s*(.+)$/); if (c && cur) { note = c[1].trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^Pokemon/, 'Pokémon'); continue; }
    const d = line.match(/^\s*db\s+(.*?)\s*(?:;\s*(.*))?$/); if (!d || !cur) continue;
    const vals = d[1].split(',').map(s => s.trim());
    const mons: {l: number; s: string}[] = [];
    if (vals[0] === '$FF') { for (let i = 1; i + 1 < vals.length && vals[i] !== '0'; i += 2) mons.push({l: +vals[i], s: vals[i + 1]}); }
    else { const l = +vals[0]; for (let i = 1; i < vals.length && vals[i] !== '0'; i++) mons.push({l, s: vals[i]}); }
    // A comment after the party ("; Mt. Moon B2F") names its place; one above a run of parties names a group.
    const inline = d[2]?.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^Pokemon/, 'Pokémon');
    parties.get(cur)!.push({mons, note: inline || (/jessie/i.test(note) ? '' : note), group: /jessie/i.test(note) ? 'Jessie & James' : ''});
  }
  // Special moves (leaders' TMs, Lorelei's and others): class, party number, then slot and move pairs.
  const special = new Map<string, [number, number, string][]>();
  if (has(`${repo}/data/trainers/special_moves.asm`)) {
    let key = '';
    for (const line of read(`${repo}/data/trainers/special_moves.asm`).split('\n')) {
      const k = line.match(/^\s*db (\w+), (\d+)\s*$/); if (k) { key = `${k[1]}|${k[2]}`; special.set(key, []); continue; }
      const mv = line.match(/^\s*db (\d+), (\d+), (\w+)/); if (mv && key) special.get(key)!.push([+mv[1], +mv[2], mv[3]]);
      if (/^\s*db 0\s*$/.test(line)) key = '';
    }
  }
  // Where each trainer is battled: map objects "OPP_<CLASS>, <n>".
  const where = new Map<string, string>();
  for (const f of fs.readdirSync(path.join(root, repo, 'data/maps/objects'))) {
    for (const m of read(`${repo}/data/maps/objects/${f}`).matchAll(/OPP_(\w+), (\d+)/g)) {
      const k = `${m[1]}|${m[2]}`; if (!where.has(k)) where.set(k, kantoArea(f.replace(/\.asm$/, '')));
    }
  }
  // Default movesets as the game builds them (WriteMonMoves): the level-1 moves from base stats, then each level-up
  // move up to the Pokémon's level, pushing out the oldest once four are known.
  const internal = [...read(`${repo}/constants/pokemon_constants.asm`).split('NUM_POKEMON_INDEXES')[0].matchAll(/^\s*const(?:_skip|\s+(\w+))\b/gm)].map(m => m[1] || '-').filter(c => c !== 'NO_MON');
  const evo = read(`${repo}/data/pokemon/evos_moves.asm`);
  const ptrs = [...evo.matchAll(/^\s*dw (\w+EvosMoves)/gm)].map(m => m[1]);
  const learn: Record<string, [number, string][]> = {};
  ptrs.forEach((lab, i) => {
    const b = evo.split(`\n${lab}:`)[1]?.split('; Learnset')[1]?.split(/\n\s*db 0/)[0] || '';
    learn[internal[i]] = [...b.matchAll(/db (\d+), (\w+)/g)].map(m => [+m[1], m[2]]);
  });
  const lv1: Record<string, string[]> = {};
  for (const f of fs.readdirSync(path.join(root, repo, 'data/pokemon/base_stats'))) {
    const t = read(`${repo}/data/pokemon/base_stats/${f}`), dex = t.match(/db DEX_(\w+)/)?.[1], mv = t.match(/db ([\w, ]+); level 1 learnset/)?.[1];
    if (dex && mv) lv1[dex] = mv.split(',').map(x => x.trim()).filter(x => x && x !== 'NO_MOVE');
  }
  const defaults = (sp: string, lvl: number) => {
    const ms = [...(lv1[sp] || [])];
    for (const [l, m] of learn[sp] || []) if (l <= lvl && !ms.includes(m)) { if (ms.length >= 4) ms.shift(); ms.push(m); }
    return ms;
  };
  // The gym leaders' one special move (LoneMoves: Brock 1 ... Giovanni 8, by the leader's party), slot 3 of one Pokémon;
  // the Elite Four's team move (TeamMoves), slot 3 of their fifth; the champion's Sky Attack and starter move.
  const sm = read(`${repo}/data/trainers/special_moves.asm`);
  const lone = [...(sm.split('LoneMoves:')[1]?.split('TeamMoves')[0] || '').matchAll(/db (\d+), (\w+)/g)].map(m => [+m[1], m[2]] as [number, string]);
  const team = Object.fromEntries([...(sm.split('TeamMoves:')[1] || '').matchAll(/db (\w+),\s*(\w+)/g)].map(m => [m[1], m[2]]));
  const LEADERS = ['BROCK', 'MISTY', 'LT_SURGE', 'ERIKA', 'KOGA', 'SABRINA', 'BLAINE', 'GIOVANNI'];
  const iv = dvIVs(9, 8, 8, 8);
  const trainers: T[] = [];
  const rivalKeys: string[] = []; let jj = 0;
  const rivalFight = (k: string) => { if (!rivalKeys.includes(k)) rivalKeys.push(k); return rivalKeys.indexOf(k) + 1; };
  classes.forEach((cls, ci) => {
    const C = consts[ci] || cls.toUpperCase();
    const cname = title(names[ci] || cls).replace(/^Jr\.trainer/i, 'Jr. Trainer').replace(/Pokémaniac|Pokemaniac/i, 'PokéManiac').replace(/^Rival\d?$/i, 'Rival');
    (parties.get(cls) || []).forEach((p, pi) => {
      const ext = special.get(`${C}|${pi + 1}`) || [];
      const raw = p.mons.map(m => defaults(m.s, m.l));
      for (const [slot, ms, move] of ext) if (raw[slot - 1]) raw[slot - 1][ms - 1] = move;
      const li = LEADERS.indexOf(C), gymParty = C === 'GIOVANNI' ? 2 : 0;
      if (li >= 0 && lone[li] && pi === gymParty && raw[lone[li][0]]) raw[lone[li][0]][2] = lone[li][1];
      if (team[C] && raw[4]) raw[4][2] = team[C];
      if (/^RIVAL3$/.test(C)) { if (raw[0]) raw[0][2] = 'SKY_ATTACK'; const last = raw.length - 1, st = p.mons[last]?.s || '';
        raw[last][2] = /VENUSAUR/.test(st) ? 'MEGA_DRAIN' : /CHARIZARD/.test(st) ? 'FIRE_BLAST' : 'BLIZZARD'; }
      const mons = p.mons.map((m, mi) => ({s: N.sp(m.s), l: m.l, n: 'Hardy', a: '', it: '', m: raw[mi].filter(Boolean).map(N.mv), iv, ev: ZERO}));
      const ar = where.get(`${C}|${pi + 1}`) || (p.note && !/unused|^none$|^\?/i.test(p.note) ? kantoArea(p.note.replace(/é/g, 'e').replace(/[^A-Za-z0-9.' ]/g, '').replace(/\s+/g, '')).replace(/^Pokemon/, 'Pokémon') : '')
        || (C === 'RIVAL1' && !p.note && pi < 3 ? 'Pallet Town' : C === 'RIVAL3' ? 'Indigo Plateau' : '');
      const plain = p.note && !/unused|^none$/i.test(p.note) ? p.note : (C === 'RIVAL1' && pi < 3) || C === 'RIVAL3' ? 'x' : '';
      const place = where.get(`${C}|${pi + 1}`) || (plain && ar) || '';
      const many = (parties.get(cls) || []).length > 1;
      // The rival's fights are numbered across his three classes; a fight's three starter versions share a number.
      const label = /^RIVAL/.test(C) ? `Rival Blue ${rivalFight(p.note ? `${C}|${p.note}` : C === 'RIVAL1' ? 'lab' : C === 'RIVAL3' ? 'champion' : `${C}|${pi}`)}` : p.group ? `${cname} ${p.group} ${++jj}` : `${cname}${many ? ' ' + (pi + 1) : ''}`;
      trainers.push({id: trainers.length + 1, name: `${label}${place ? ` · ${place}` : ''}`, battle: 'Singles', mons,
        ...(ar ? {ar} : {}), ...(!where.has(`${C}|${pi + 1}`) && /unused/i.test(p.note) ? {x: 1} : {})});
    });
  });
  // Gen 1 leaders: the special moves replace a slot of the default moveset; the app fills the rest, so keep only fully known sets.
  return {trainers, N, title: gen1Title};
}

// ---------- Gen 2 ----------
function gen2(repo: string) {
  const N = namers(2);
  const ptr = [...read(`${repo}/data/trainers/party_pointers.asm`).matchAll(/dw (\w+)Group/g)].map(m => m[1]);
  const classNames = [...read(`${repo}/data/trainers/class_names.asm`).matchAll(/li "([^"]*)"/g)].map(m => m[1]);
  const dvs = [...read(`${repo}/data/trainers/dvs.asm`).matchAll(/dn\s+(\d+),\s*(\d+),\s*(\d+),\s*(\d+)/g)].map(m => [+m[1], +m[2], +m[3], +m[4]]);
  // Class constants and each class's trainer constants, in order.
  const tc = read(`${repo}/constants/trainer_constants.asm`);
  const classConsts: string[] = [], trConsts: string[][] = [];
  for (const line of tc.split('\n')) {
    const c = line.match(/^\s*trainerclass (\w+)/); if (c) { classConsts.push(c[1]); trConsts.push([]); continue; }
    const t = line.match(/^\s*const (\w+)/); if (t && classConsts.length) trConsts[trConsts.length - 1].push(t[1]);
  }
  const groups = new Map<string, {name: string; mons: any[]}[]>();
  let cur = '', last: any = null, type = '';
  for (const line of read(`${repo}/data/trainers/parties.asm`).split('\n')) {
    const g = line.match(/^(\w+)Group:/); if (g) { cur = g[1]; groups.set(cur, []); continue; }
    const n = line.match(/^\s*db "([^"]*)@",\s*(TRAINERTYPE_\w+)/); if (n && cur) { last = {name: n[1], mons: []}; type = n[2]; groups.get(cur)!.push(last); continue; }
    const d = line.match(/^\s*db\s+(\d+),\s*(.*?)\s*(?:;.*)?$/); if (!d || !last) continue;
    const v = d[2].split(',').map(s => s.trim());
    const hasItem = /ITEM/.test(type), hasMoves = /MOVES/.test(type);
    last.mons.push({l: +d[1], s: v[0], it: hasItem ? v[1] : '', m: hasMoves ? v.slice(hasItem ? 2 : 1, (hasItem ? 2 : 1) + 4).filter(x => x !== 'NO_MOVE') : []});
  }
  // Landmarks: map -> its landmark, and the maps' trainer scripts.
  const landmark = new Map<string, string>();
  for (const m of read(`${repo}/data/maps/maps.asm`).matchAll(/map (\w+), \w+, \w+, LANDMARK_(\w+)/g)) landmark.set(m[1], m[2]);
  const LM: Record<string, string> = {MT_MORTAR: 'Mt. Mortar', MT_SILVER: 'Mt. Silver', MT_MOON: 'Mt. Moon', SS_AQUA: 'S.S. Aqua', POKEMON_TOWER: 'Pokémon Tower', TIN_TOWER: 'Tin Tower',
    INDIGO_PLATEAU: 'Indigo Plateau', LAKE_OF_RAGE: 'Lake of Rage', RUINS_OF_ALPH: 'Ruins of Alph', DARK_CAVE: 'Dark Cave', ROCK_TUNNEL: 'Rock Tunnel'};
  const where = new Map<string, string>();
  for (const f of fs.readdirSync(path.join(root, repo, 'maps'))) {
    if (!f.endsWith('.asm')) continue;
    const map = f.replace(/\.asm$/, ''), lm = landmark.get(map); if (!lm) continue;
    for (const m of read(`${repo}/maps/${f}`).matchAll(/(?:trainer|loadtrainer)\s+(\w+),\s*(\w+)/g)) {
      const k = `${m[1]}|${m[2]}`; if (!where.has(k)) where.set(k, /^TeamRocketBase/.test(map) ? 'Rocket Hideout' : LM[lm] || title(lm));
    }
  }
  const trainers: T[] = [];
  // Same-named trainers are numbered by fight, in game order (the rival's three starter versions share a number).
  const fights = new Map<string, string[]>();
  const fightNo = (label: string, key: string) => { const l = fights.get(label) || fights.set(label, []).get(label)!; if (!l.includes(key)) l.push(key); return l.indexOf(key) + 1; };
  const allNames = new Map<string, number>();
  ptr.forEach((grp, ci) => { for (const p of groups.get(grp) || []) allNames.set(`${ci}|${p.name}`, (allNames.get(`${ci}|${p.name}`) || 0) + 1); });
  ptr.forEach((grp, ci) => {
    const list = groups.get(grp) || [];
    const cname = title((classNames[ci] || grp).replace('<PKMN>', 'PKMN').replace('#MON', 'POKéMON').replace(/^#/, 'POKé')).replace(/^Pkmn/, 'PKMN').replace(/Pokémon Prof\./i, 'Prof.');
    const [a, d, s, c] = dvs[ci] || [9, 8, 8, 8];
    const iv = dvIVs(a, d, s, c);
    list.forEach((p, pi) => {
      // Class 0 is TRAINER_NONE; the pointer, name and DV tables start at class 1.
      const k = trConsts[ci + 1]?.[pi] || '';
      const place = where.get(`${classConsts[ci + 1]}|${k}`);
      const nm = p.name === '?' ? 'Silver' : title(p.name);
      const base = `${cname} ${nm}`.replace(/\s+/g, ' ');
      const rival = /^RIVAL/.test(classConsts[ci + 1] || '');
      const same = rival || (allNames.get(`${ci}|${p.name}`) || 0) > 1;
      const n = fightNo(base, `${classConsts[ci + 1]}|${k.replace(/_(CHIKORITA|CYNDAQUIL|TOTODILE)$/, '')}`);
      const label = same ? `${base} ${n}` : base;
      // Phone rematches (JOEY2... after JOEY1) stay in the calc, but the Nuzlocke page lists only the first fight.
      const rematch = /^[A-Z]+[2-9]$/.test(k) && (trConsts[ci + 1] || []).includes(k.replace(/\d$/, '1'));
      trainers.push({id: trainers.length + 1, name: `${label}${place ? ` · ${place}` : ''}`, battle: 'Singles', ...(place && !rematch ? {ar: place} : place ? {} : {x: 1}),
        mons: p.mons.map(m => ({s: N.sp(m.s), l: m.l, n: 'Hardy', a: '', it: N.it(m.it || ''), m: m.m.map(N.mv), iv, ev: ZERO}))});
    });
  });
  return {trainers, N};
}

// ---------- Gen 3 ----------
function gen3(repo: string) {
  const N = namers(3);
  const rs = readGen3(path.join(root, repo));
  const cn = Object.fromEntries([...(has(`${repo}/src/data/text/trainer_class_names_en.h`) ? read(`${repo}/src/data/text/trainer_class_names_en.h`) : read(`${repo}/src/data/text/trainer_class_names.h`))
    .matchAll(/\[TRAINER_CLASS_(\w+)\]\s*=\s*_\("([^"]*)"\)/g)].map(m => [m[1], m[2]]));
  // The map each trainer is battled on: its region map section (as in import-pret-parties.mjs).
  const areaOf = new Map<string, string>(), used = new Set<string>();
  const shared = new Map<string, string>();
  if (has(`${repo}/data/scripts/trainers.inc`)) {
    let map = '';
    for (const line of read(`${repo}/data/scripts/trainers.inc`).split('\n')) { const l = line.match(/^(\w+?)_EventScript_\w*::/); if (l) map = l[1]; if (map && /trainerbattle/.test(line)) shared.set(map, (shared.get(map) || '') + line + '\n'); }
  }
  const walk = (d: string) => { for (const f of fs.readdirSync(d, {withFileTypes: true})) { const p = `${d}/${f.name}`; if (f.isDirectory()) walk(p); else if (f.name.endsWith('.inc')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/TRAINER_[A-Z0-9_]+/g)) used.add(m[0]); } };
  for (const d of ['data/maps', 'data/scripts']) if (has(`${repo}/${d}`)) walk(path.join(root, repo, d));
  // Ruby/Sapphire scripts battle version-dependent names (TRAINER_MT_CHIMNEY_GRUNT_1 is Matt in Sapphire, Tabitha in Ruby): Ruby's.
  const alias = new Map<string, string>();
  if (has(`${repo}/constants/version.inc`)) {
    let sapph = false;
    for (const line of read(`${repo}/constants/version.inc`).split('\n')) {
      if (/\.ifdef SAPPHIRE/.test(line)) sapph = true; else if (/\.else|\.endif/.test(line)) sapph = false;
      const m = line.match(/\.set (TRAINER_\w+),\s*(TRAINER_\w+)/); if (m && !sapph) alias.set(m[1], m[2]);
    }
  }
  for (const map of fs.readdirSync(path.join(root, repo, 'data/maps'))) {
    const f = `${repo}/data/maps/${map}/map.json`; if (!has(f)) continue;
    const sec = JSON.parse(read(f)).region_map_section?.replace(/^MAPSEC_/, ''); if (!sec || /^(NONE|DYNAMIC)$/.test(sec)) continue;
    const text = (has(`${repo}/data/maps/${map}/scripts.inc`) ? read(`${repo}/data/maps/${map}/scripts.inc`) : '') + (shared.get(map) || '');
    for (const m of text.matchAll(/trainerbattle\w*\s+(TRAINER_[A-Z0-9_]+)/g)) { const k = alias.get(m[1]) || m[1]; if (!areaOf.has(k)) areaOf.set(k, title(sec).replace(/^Mt /, 'Mt. ').replace(/Pokemon/, 'Pokémon')); }
  }
  const counts = new Map<string, number>();
  const trainers: T[] = rs.map((t: any, i: number) => {
    const cls = title((cn[t.cls] || t.cls || '').replace(/\{PKMN\}/g, 'PKMN').replace(/_\d+$/, '')).replace(/^(Pkmn|Pokemon) /i, 'PKMN ').replace(/Pokémaniac|Pokemaniac/i, 'PokéManiac');
    const num = t.key.match(/_(\d+)$/)?.[1];
    const base = `${cls} ${title(t.name)}`; counts.set(base, (counts.get(base) || 0) + 1);
    const ar = areaOf.get(t.key) || (num && num !== '1' ? areaOf.get(t.key.replace(/_\d+$/, '_1')) : undefined);
    return {id: i + 1, name: `${base}${num && num !== '1' ? ' ' + num : ''}${ar ? ` · ${ar}` : ''}`, battle: t.dbl ? 'Doubles' : 'Singles',
      mons: t.mons.map((m: any) => ({s: N.sp(m.species), l: m.lvl, n: m.nature, a: '', it: N.it(m.item || ''), m: m.moves.map(N.mv), iv: Array(6).fill(m.ivs), ev: ZERO})),
      ...(areaOf.has(t.key) ? {ar} : {}), ...(!used.has(t.key) && !/_\d+$/.test(t.key) ? {x: 1} : {})};
  });
  return {trainers, N};
}

// ---------- Gen 4 ----------
function gen4(repo: string) {
  const N = namers(4);
  const d = JSON.parse(read(`${repo}/files/poketool/trainer/trdata.json`)).trdata;
  const classIdx = Object.fromEntries([...read(`${repo}/include/constants/trainer_classes.h`).matchAll(/#define (TRAINER_CLASS_\w+)\s+(\d+)/g)].map(m => [m[1], +m[2]]));
  const genderTbl = [...read(`${repo}/arm9/src/trainer_data.c`).matchAll(/\/\*(TRAINER_CLASS_\w+)\*\/\s*(\d+)/g)];
  const female = Object.fromEntries(genderTbl.map(m => [m[1], +m[2] === 1]));
  const nums = Object.fromEntries([...read(`${repo}/include/constants/species.h`).matchAll(/#define (SPECIES_\w+)\s+(\d+)/g)].map(m => [m[1], +m[2]]));
  const lcrng = (s: number) => (Math.imul(s, 0x41C64E6D) + 0x6073) >>> 0;
  const trainers: T[] = d.filter((t: any) => t.index > 0 && t.party?.length).map((t: any) => {
    const cls = t.class.replace(/^TRAINER_CLASS_/, '');
    const ci = classIdx[t.class] ?? 0;
    const cname = /^LEADER_/.test(cls) ? 'Leader' : /^ELITE_FOUR_/.test(cls) ? 'Elite Four' : /^CHAMPION/.test(cls) ? 'Champion'
      : /^COMMANDER_/.test(cls) ? 'Commander' : title(cls.replace(/_(M|F|MF)$/, '').replace(/^PKMN_TRAINER.*/, 'PKMN TRAINER').replace(/__\w+$/, '')).replace(/^Pkmn/, 'PKMN');
    let name = String(t.name).replace(/\{[^}]*\}/g, '').trim();
    // Classes named for one person: the rival (whose name the player picks, "Barry" by default), the commanders, the boss.
    const own = cls.match(/^(?:PKMN_TRAINER|COMMANDER)_(\w+)$/)?.[1];
    if (own && !/^(M|F|MF)$/.test(own)) name = title(own);
    const mons = t.party.map((m: any) => {
      const sp = N.sp(m.species);
      let seed = (m.difficulty + m.level + (nums[m.species] ?? 0) + t.index) >>> 0;
      for (let j = 0; j < ci; j++) { seed = lcrng(seed); }
      const r = ci ? (seed >>> 16) : seed;
      const pid = ((r * 256) % 4294967296 + (female[t.class] ? 0x78 : 0x88)) % 4294967296;
      const ivv = Math.floor(m.difficulty * 31 / 255);
      return {s: sp, l: m.level, n: NATURES[pid % 25], a: '', it: N.it(m.item || ''), m: (m.moves || []).filter((x: string) => x !== 'MOVE_NONE').map(N.mv), iv: Array(6).fill(ivv), ev: ZERO};
    });
    return {id: t.index, name: `${cname} ${name}`.trim(), battle: t.doubleBattle ? 'Doubles' : 'Singles', mons};
  });
  return {trainers, N};
}

const GAMES: [id: string, title: string, gen: number, maxNum: number, repo: string, build: () => {trainers: T[]; N: any}][] = [
  ['rb', 'Red/Blue', 1, 151, 'pokered', () => gen1('pokered', 'Red/Blue')],
  ['yel', 'Yellow', 1, 151, 'pokeyellow', () => gen1('pokeyellow', 'Yellow')],
  ['gs', 'Gold/Silver', 2, 251, 'pokegold', () => gen2('pokegold')],
  ['crys', 'Crystal', 2, 251, 'pokecrystal', () => gen2('pokecrystal')],
  ['rs', 'Ruby/Sapphire', 3, 386, 'pokeruby', () => gen3('pokeruby')],
  ['dp', 'Diamond/Pearl', 4, 493, 'pokediamond', () => gen4('pokediamond')],
];
const only = process.argv.slice(3);
const index = JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8'));
for (const [id, name, gen, maxNum, repo, build] of GAMES) {
  if (only.length && !only.includes(id)) continue;
  if (!has(repo)) { console.warn(`skip ${id}: no ${repo}`); continue; }
  const {trainers, N} = build();
  const {species, moves} = tables(gen, maxNum);
  const pack = {id, title: name, gen, source: `pret/${repo} (github.com/pret/${repo})`, species, moves, trainers};
  fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify(pack));
  const i = index.findIndex((x: any) => x.id === id), entry = {id, title: name, gen, species: Object.keys(species).length, moves: Object.keys(moves).length, trainers: trainers.length};
  if (i >= 0) index[i] = entry; else index.push(entry);
  console.log(`${id}: ${trainers.length} trainers, ${trainers.filter(t => t.ar).length} placed, ${trainers.filter(t => t.x).length} unused${N.missing.size ? `; unknown names: ${[...N.missing].join(' ')}` : ''}`);
}
index.sort((a: any, b: any) => a.gen - b.gen);
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
