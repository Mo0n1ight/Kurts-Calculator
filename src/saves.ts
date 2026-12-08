// Reads Pokémon from Gen 3 (Ruby/Sapphire/Emerald/FireRed/LeafGreen) and Gen 4 (Diamond/Pearl/Platinum/HeartGold/SoulSilver)
// battery saves (.sav), including ROM hacks that keep the original save layout (Storm Silver, Platinum Kaizo, ...).
// Formats follow Bulbapedia's save data structure pages and PKHeX's documented layouts.
import data from './data/savedata.json';

const D = data as unknown as {
  species: Record<string, [string, number]>; exp: Record<string, number[]>; moves: Record<string, string>;
  abilities: Record<string, string>; items2: Record<string, string>; items3: Record<string, string>; items4: Record<string, string>; items5: Record<string, string>;
  items7: Record<string, string>; g1species: Record<string, number>; g3species: Record<string, number>;
};

export interface SaveMon {
  dex: number; species: string; nickname: string; level: number; nature: string; item: string;
  moves: string[]; ivs: number[]; evs: number[]; // hp atk def spa spd spe
  ability: string; abilitySlot: number; form: number; female: boolean; pid: number;
  met?: number; metLevel?: number; // the game's own number for where it was caught, and its level then
}
/** Index tables for ROM hacks that renumber species, moves or items (from Dynamic Calc's data). */
export interface SaveTables {
  format: 'tables' | 'expansion'; poks: string[]; moves: string[]; abilities?: string[]; items?: string[];
  growths: number[] | Record<string, number>; shift?: {above: number; add: number};
}
// The games' growth-rate order -> PokeAPI growth rate ids
const GAME_GROWTH = [2, 5, 6, 4, 3, 1];
const tableName = (n: string) => n.replace(/_(\w)/g, (_, c) => '-' + c.toUpperCase()).trim();
/** How a Gen 4-5 save's numbers become names: official numbering, or a hack's own tables. */
interface Names { species(i: number): {name: string; growth?: number} | null; move(i: number): string; item(i: number): string; ability(i: number): string }
const officialNames = (gen: 4 | 5): Names => ({
  species: i => (i > 0 && i <= (gen === 4 ? 493 : 649) && D.species[i] ? {name: D.species[i][0]} : null),
  move: i => D.moves[i] || '', item: i => (gen === 4 ? D.items4 : D.items5)[i] || '', ability: i => D.abilities[i] || '',
});
const tableNames = (t: SaveTables): Names => ({
  species: i => { const n = t.poks[i]; return n && !/^(-+|None|Egg|Bad Egg|\s*)$/.test(n) ? {name: tableName(n), growth: GAME_GROWTH[(t.growths as number[])[i] ?? 0]} : null; },
  move: i => (i && t.moves[i] && t.moves[i] !== '-' ? t.moves[i] : ''), item: i => (i && t.items?.[i]) || '', ability: i => (i && t.abilities?.[i]) || '',
});

export interface SaveBox { name: string; mons: (SaveMon | null)[] }
export interface SaveFile { gen: number; game: string; trainer: string; tid: number; party: SaveMon[]; boxes: SaveBox[] }

export const NATURE_ORDER = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty',
  'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
// Which of the four 12/32-byte blocks sits at each position, indexed by the shuffle value (same table in Gens 3 and 4).
const ORDERS = ['ABCD', 'ABDC', 'ACBD', 'ACDB', 'ADBC', 'ADCB', 'BACD', 'BADC', 'BCAD', 'BCDA', 'BDAC', 'BDCA',
  'CABD', 'CADB', 'CBAD', 'CBDA', 'CDAB', 'CDBA', 'DABC', 'DACB', 'DBAC', 'DBCA', 'DCAB', 'DCBA'];

const levelFromExp = (dex: number, exp: number, growthId?: number) => {
  const table = D.exp[String(growthId ?? D.species[dex]?.[1] ?? 2)] || [];
  let lv = 1;
  while (lv < 100 && exp >= table[lv]) lv++;
  return lv;
};
// Stored stat order is HP, Atk, Def, Spe, SpA, SpD; the app uses HP, Atk, Def, SpA, SpD, Spe.
const reorder = (a: number[]) => [a[0], a[1], a[2], a[4], a[5], a[3]];
const ivList = (iv: number) => reorder([0, 1, 2, 3, 4, 5].map(i => (iv >>> (5 * i)) & 31));

// ---------------- Gen 3 ----------------
const G3_CHARS: Record<number, string> = {0x00: ' ', 0xAB: '!', 0xAC: '?', 0xAD: '.', 0xAE: '-', 0xB0: '…', 0xB1: '“', 0xB2: '”', 0xB3: '‘', 0xB4: '’',
  0xB5: '♂', 0xB6: '♀', 0xB8: ',', 0xBA: '/'};
for (let i = 0; i < 10; i++) G3_CHARS[0xA1 + i] = String(i);
for (let i = 0; i < 26; i++) { G3_CHARS[0xBB + i] = String.fromCharCode(65 + i); G3_CHARS[0xD5 + i] = String.fromCharCode(97 + i); }
const g3text = (b: Uint8Array, off: number, len: number) => {
  let s = '';
  for (let i = 0; i < len && b[off + i] !== 0xFF; i++) s += G3_CHARS[b[off + i]] ?? '';
  return s.trim();
};

function readG3Mon(b: Uint8Array, off: number, party: boolean): SaveMon | null {
  const v = new DataView(b.buffer, b.byteOffset + off, party ? 100 : 80);
  const pid = v.getUint32(0, true), otid = v.getUint32(4, true);
  if (!pid && !otid) return null;
  const key = (pid ^ otid) >>> 0;
  const dec = new DataView(new ArrayBuffer(48));
  for (let i = 0; i < 48; i += 4) dec.setUint32(i, (v.getUint32(32 + i, true) ^ key) >>> 0, true);
  let sum = 0;
  for (let i = 0; i < 48; i += 2) sum = (sum + dec.getUint16(i, true)) & 0xFFFF;
  if (sum !== v.getUint16(28, true)) return null;
  const order = ORDERS[pid % 24];
  const at = (blk: string) => order.indexOf(blk) * 12; // A growth, B attacks, C EVs, D misc
  const g = at('A'), a = at('B'), e = at('C'), m = at('D');
  const index = dec.getUint16(g, true);
  const dex = D.g3species[index];
  const ivw = dec.getUint32(m + 4, true);
  if (!dex || ivw & (1 << 30)) return null; // empty slot or egg
  const exp = dec.getUint32(g + 4, true);
  return {
    dex, species: D.species[dex][0], nickname: g3text(b, off + 8, 10),
    level: party ? v.getUint8(84) : levelFromExp(dex, exp), nature: NATURE_ORDER[pid % 25],
    item: D.items3[dec.getUint16(g + 2, true)] || '',
    moves: [0, 1, 2, 3].map(i => D.moves[dec.getUint16(a + 2 * i, true)] || '').filter(Boolean),
    ivs: ivList(ivw), evs: reorder([0, 1, 2, 3, 4, 5].map(i => dec.getUint8(e + i))),
    ability: '', abilitySlot: ivw >>> 31, form: 0, female: false, pid,
    met: dec.getUint8(m + 1), metLevel: dec.getUint16(m + 2, true) & 0x7F,
  };
}

function parseGen3(b: Uint8Array): SaveFile | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const slots = [0, 0xE000].map(base => {
    const sec: Record<number, number> = {};
    let idx = -1;
    for (let i = 0; i < 14; i++) {
      const o = base + i * 0x1000;
      if (view.getUint32(o + 0xFF8, true) !== 0x08012025) return null;
      sec[view.getUint16(o + 0xFF4, true)] = o;
      idx = view.getUint32(o + 0xFFC, true);
    }
    return Object.keys(sec).length === 14 ? {sec, idx} : null;
  }).filter(Boolean) as {sec: Record<number, number>; idx: number}[];
  if (!slots.length) return null;
  const {sec} = slots.sort((x, y) => y.idx - x.idx)[0];
  const code = view.getUint32(sec[0] + 0xAC, true);
  const frlg = code === 1;
  const game = frlg ? 'FireRed / LeafGreen' : code === 0 ? 'Ruby / Sapphire' : 'Emerald';
  const count = Math.min(6, view.getUint32(sec[1] + (frlg ? 0x34 : 0x234), true));
  const party: SaveMon[] = [];
  for (let i = 0; i < count; i++) { const mon = readG3Mon(b, sec[1] + (frlg ? 0x38 : 0x238) + i * 100, true); if (mon) party.push(mon); }
  // PC: sections 5-13 joined (3968 bytes each, the last one 2000)
  const pc = new Uint8Array(3968 * 9);
  for (let i = 5; i <= 13; i++) pc.set(b.subarray(sec[i], sec[i] + (i === 13 ? 2000 : 3968)), (i - 5) * 3968);
  const boxes: SaveBox[] = [];
  for (let bx = 0; bx < 14; bx++) {
    const mons: (SaveMon | null)[] = [];
    for (let s = 0; s < 30; s++) mons.push(readG3Mon(pc, 4 + (bx * 30 + s) * 80, false));
    const name = g3text(pc, 4 + 420 * 80 + bx * 9, 9) || `Box ${bx + 1}`;
    boxes.push({name, mons});
  }
  return {gen: 3, game, trainer: g3text(b, sec[0], 7), tid: view.getUint16(sec[0] + 0xA, true), party, boxes};
}

// ---------------- Gen 4 ----------------
const g4text = (v: DataView, off: number, len: number) => {
  let s = '';
  for (let i = 0; i < len; i++) {
    const c = v.getUint16(off + 2 * i, true);
    if (c === 0xFFFF) break;
    if (c >= 0x121 && c <= 0x12A) s += String(c - 0x121);
    else if (c >= 0x12B && c <= 0x144) s += String.fromCharCode(65 + c - 0x12B);
    else if (c >= 0x145 && c <= 0x15E) s += String.fromCharCode(97 + c - 0x145);
    else if (c === 0x1DE) s += ' ';
    else if (c === 0x1AE) s += '.'; else if (c === 0x1BE) s += '-';
    else if (c === 0x1AB) s += '!'; else if (c === 0x1AC) s += '?'; else if (c === 0x1AD) s += ',';
    else if (c === 0x1AF) s += '…'; else if (c === 0x1BB) s += '♂'; else if (c === 0x1BC) s += '♀';
  }
  return s;
};

function readG45Mon(b: Uint8Array, off: number, party: boolean, N: Names, gen5: boolean): SaveMon | null {
  const size = party ? (gen5 ? 220 : 236) : 136;
  if (off + size > b.length) return null;
  const v = new DataView(b.buffer, b.byteOffset + off, size);
  const pid = v.getUint32(0, true), chk = v.getUint16(6, true);
  const dec = new DataView(new ArrayBuffer(size));
  let seed = chk, sum = 0;
  for (let i = 8; i < 136; i += 2) {
    seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0;
    const w = v.getUint16(i, true) ^ (seed >>> 16);
    dec.setUint16(i, w, true);
    sum = (sum + w) & 0xFFFF;
  }
  if (sum !== chk || (!pid && !chk)) return null;
  const order = ORDERS[((pid & 0x3E000) >>> 13) % 24];
  const at = (blk: string) => 8 + order.indexOf(blk) * 32;
  const A = at('A'), B = at('B'), C = at('C'), D4 = at('D');
  const index = dec.getUint16(A, true);
  const sp = N.species(index);
  const ivw = dec.getUint32(B + 0x10, true);
  if (!sp || ivw & (1 << 30)) return null;
  let level = levelFromExp(index, dec.getUint32(A + 8, true), sp.growth);
  if (party) {
    seed = pid;
    for (let i = 136; i < size; i += 2) {
      seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0;
      dec.setUint16(i, v.getUint16(i, true) ^ (seed >>> 16), true);
    }
    level = dec.getUint8(0x8C) || level;
  }
  const flags = dec.getUint8(B + 0x18);
  let nick = '';
  if (gen5) for (let i = 0; i < 11; i++) { const c = dec.getUint16(C + 2 * i, true); if (c === 0xFFFF || !c) break; nick += String.fromCharCode(c); }
  else nick = g4text(dec, C, 11);
  return {
    dex: index, species: sp.name, nickname: nick, level,
    nature: gen5 ? NATURE_ORDER[dec.getUint8(B + 0x19)] || 'Hardy' : NATURE_ORDER[pid % 25],
    item: N.item(dec.getUint16(A + 2, true)),
    moves: [0, 1, 2, 3].map(i => N.move(dec.getUint16(B + 2 * i, true))).filter(Boolean),
    ivs: ivList(ivw), evs: reorder([0, 1, 2, 3, 4, 5].map(i => dec.getUint8(A + 0x10 + i))),
    ability: N.ability(dec.getUint8(A + 0x0D)), abilitySlot: pid & 1, form: flags >>> 3, female: !!(flags & 2), pid,
    // Platinum and HGSS keep their own met location at 0x46, and Diamond/Pearl's at 0x80.
    met: (!gen5 && dec.getUint16(B + 0x1E, true)) || dec.getUint16(D4 + 0x18, true), metLevel: dec.getUint8(D4 + 0x1C) & 0x7F,
  };
}

const G4_LAYOUTS = [
  // general block size, storage start, storage size, party count offset, party offset, trainer name, boxes start, box stride, box names
  {game: 'HeartGold / SoulSilver', gen: 0xF628, st: 0xF700, ss: 0x12310, cnt: 0x94, party: 0x98, name: 0x64, box0: 0, stride: 0x1000, names: 0x12008},
  // HG-Engine hacks (Garbage Gold, Rose Gold, ...): a bigger general block, and storage moved to 0x10000
  {game: 'HeartGold / SoulSilver (HG-Engine)', gen: 0xFFA0, st: 0x10000, ss: 0x12310, cnt: 0x94, party: 0x98, name: 0x64, box0: 0, stride: 0x1000, names: 0x12008},
  {game: 'HeartGold / SoulSilver (expanded save)', gen: 0xF628, st: 0x10000, ss: 0x12310, cnt: 0x94, party: 0x98, name: 0x64, box0: 0, stride: 0x1000, names: 0x12008},
  {game: 'Platinum', gen: 0xCF2C, st: 0xCF2C, ss: 0x121E4, cnt: 0x9C, party: 0xA0, name: 0x68, box0: 4, stride: 0xFF0, names: 0x11EE4},
  {game: 'Diamond / Pearl', gen: 0xC100, st: 0xC100, ss: 0x121E0, cnt: 0x94, party: 0x98, name: 0x64, box0: 4, stride: 0xFF0, names: 0x11EE4},
];

function parseGen4(b: Uint8Array, N: Names): SaveFile | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (const L of G4_LAYOUTS) {
    const valid = (start: number, size: number) => start + size <= b.length && view.getUint32(start + size - 0x08, true) === 0x20060623;
    // Two copies of each block: pick the one with the higher save counter.
    const pick = (start: number, size: number) => {
      const c = [0, 0x40000].map(base => base + start).filter(o => valid(o, size));
      return c.sort((x, y) => view.getUint32(y + size - 0x10, true) - view.getUint32(x + size - 0x10, true))[0];
    };
    const g = pick(0, L.gen), s = pick(L.st, L.ss);
    if (g === undefined || s === undefined) continue;
    const count = Math.min(6, view.getUint8(g + L.cnt));
    const party: SaveMon[] = [];
    for (let i = 0; i < count; i++) { const mon = readG45Mon(b, g + L.party + i * 236, true, N, false); if (mon) party.push(mon); }
    const boxes: SaveBox[] = [];
    for (let bx = 0; bx < 18; bx++) {
      const mons: (SaveMon | null)[] = [];
      for (let i = 0; i < 30; i++) mons.push(readG45Mon(b, s + L.box0 + bx * L.stride + i * 136, false, N, false));
      const name = g4text(view, s + L.names + bx * 40, 20) || `Box ${bx + 1}`;
      boxes.push({name, mons});
    }
    return {gen: 4, game: L.game, trainer: g4text(view, g + L.name, 8), tid: view.getUint16(g + L.name + 0x10, true), party, boxes};
  }
  return null;
}


// ---------------- Gen 5 (Black/White, Black 2/White 2) ----------------
function parseGen5(b: Uint8Array, N: Names): SaveFile | null {
  const count = b[0x18E04];
  if (count < 1 || count > 6) return null;
  const party: SaveMon[] = [];
  for (let i = 0; i < count; i++) { const m = readG45Mon(b, 0x18E08 + i * 220, true, N, true); if (m) party.push(m); }
  if (!party.length) return null;
  const boxes: SaveBox[] = [];
  for (let bx = 0; bx < 24; bx++) {
    const mons: (SaveMon | null)[] = [];
    for (let i = 0; i < 30; i++) mons.push(readG45Mon(b, 0x400 + bx * 0x1000 + i * 136, false, N, true));
    boxes.push({name: `Box ${bx + 1}`, mons});
  }
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let trainer = '';
  for (let i = 0; i < 8; i++) { const c = v.getUint16(0x19404 + 2 * i, true); if (c === 0xFFFF || !c) break; trainer += String.fromCharCode(c); }
  return {gen: 5, game: 'Black / White / Black 2 / White 2', trainer, tid: v.getUint16(0x19414, true), party, boxes};
}

// ---------------- Emerald on pokeemerald-expansion (Inclement Emerald) ----------------
// The box struct keeps Gen 3's size and encryption but packs species (11 bits), item, 21-bit experience,
// 11-bit moves and a separate nature field into the substructures. Mons are found by their language/flags
// bytes and checked with the usual checksum, as Dynamic Calc's reader does.
function parseExpansion(b: Uint8Array, T: SaveTables): SaveFile | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const idxA = view.getUint32(0xFFC, true), idxB = view.getUint32(0xE000 + 0xFFC, true);
  const base = idxB > idxA && idxB !== 0xFFFFFFFF ? 0xE000 : 0;
  const growths = T.growths as Record<string, number>;
  const party: SaveMon[] = [], found: SaveMon[] = [];
  const seen = new Set<number>();
  for (let o = base + 18; o < base + 0xE000 - 62; o += 2) {
    if (view.getUint16(o, true) !== 0x0202) continue;
    const off = o - 18, pid = view.getUint32(off, true), key = (pid ^ view.getUint32(off + 4, true)) >>> 0;
    const d = new DataView(new ArrayBuffer(48));
    let sum = 0;
    for (let i = 0; i < 48; i += 4) d.setUint32(i, (view.getUint32(off + 32 + i, true) ^ key) >>> 0, true);
    for (let i = 0; i < 48; i += 2) sum = (sum + d.getUint16(i, true)) & 0xFFFF;
    if (sum !== view.getUint16(off + 28, true)) continue;
    const order = ORDERS[pid % 24], at = (blk: string) => order.indexOf(blk) * 12;
    const g = at('A'), mv = at('B'), e = at('C'), m = at('D');
    let sid = d.getUint32(g, true) & 0x7FF;
    if (T.shift && sid > T.shift.above) sid += T.shift.add;
    const raw = T.poks[sid];
    if (!raw || /^(-+|None)$/.test(raw) || seen.has(off)) continue;
    const ivw = d.getUint32(m + 4, true);
    if (ivw & (1 << 30)) continue;
    seen.add(off);
    const name = tableName(raw);
    const w0 = d.getUint32(mv, true), w1 = d.getUint32(mv + 4, true);
    const moves = [w0 & 0x7FF, (w0 >>> 16) & 0x7FF, w1 & 0x7FF, (w1 >>> 16) & 0x7FF].map(i => (i ? T.moves[i] || '' : '')).filter(Boolean);
    const sec = Math.floor((off - base) / 0x1000), secId = view.getUint16(base + sec * 0x1000 + 0xFF4, true);
    const mon: SaveMon = {
      dex: sid, species: name, nickname: g3text(b, off + 8, 10),
      level: levelFromExp(sid, d.getUint32(g + 4, true) & 0x1FFFFF, GAME_GROWTH[growths[raw] ?? growths[name] ?? 0]),
      nature: NATURE_ORDER[(d.getUint32(m, true) >>> 26) & 0x1F] || NATURE_ORDER[pid % 25],
      item: '', moves, ivs: ivList(ivw), evs: reorder([0, 1, 2, 3, 4, 5].map(i => d.getUint8(e + i))),
      ability: '', abilitySlot: (d.getUint32(m + 8, true) >>> 5) & 3, form: 0, female: false, pid,
      met: d.getUint8(m + 1), metLevel: d.getUint16(m + 2, true) & 0x7F,
    };
    if (secId === 1 && party.length < 6) party.push(mon); else found.push(mon);
  }
  if (!party.length && !found.length) return null;
  const boxes: SaveBox[] = [];
  for (let i = 0; i < found.length; i += 30) boxes.push({name: `PC ${i / 30 + 1}`, mons: found.slice(i, i + 30)});
  return {gen: 3, game: 'Emerald (expansion engine)', trainer: g3text(b, base + 0, 7), tid: 0, party, boxes};
}

// ---------------- Gens 1 and 2 (Game Boy) ----------------
const GB_CHARS: Record<number, string> = {0x7F: ' ', 0xE0: '’', 0xE3: '-', 0xE6: '?', 0xE7: '!', 0xE8: '.', 0xEF: '♂', 0xF5: '♀', 0xF4: ','};
for (let i = 0; i < 26; i++) { GB_CHARS[0x80 + i] = String.fromCharCode(65 + i); GB_CHARS[0xA0 + i] = String.fromCharCode(97 + i); }
for (let i = 0; i < 10; i++) GB_CHARS[0xF6 + i] = String(i);
const gbtext = (b: Uint8Array, off: number, len: number) => {
  let s = '';
  for (let i = 0; i < len && b[off + i] !== 0x50; i++) s += GB_CHARS[b[off + i]] ?? '';
  return s;
};
const be16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const be24 = (b: Uint8Array, o: number) => (b[o] << 16) | (b[o + 1] << 8) | b[o + 2];
/** Gen 1-2 mons as the calc stores them: DV d becomes IV 2d+1, stat experience becomes EVs (ceil of the square root, max 252). */
function gbMon(b: Uint8Array, o: number, dex: number, g2: boolean, nick: string, partyLevel?: number): SaveMon {
  // Gen 1 box struct: species, hp(2), level, status, types(2), catch rate/item, moves(4) @8, OT @12, exp @14, stat exp @17, DVs @27
  // Gen 2 box struct: species, item, moves(4) @2, OT @6, exp @8, stat exp @11, DVs @21, ..., level @31
  const mv = g2 ? 2 : 8, ex = g2 ? 8 : 14, se = g2 ? 11 : 17, dv = g2 ? 21 : 27;
  const dvs = [b[o + dv] >> 4, b[o + dv] & 15, b[o + dv + 1] >> 4, b[o + dv + 1] & 15]; // atk def spe spc
  const hpDV = ((dvs[0] & 1) << 3) | ((dvs[1] & 1) << 2) | ((dvs[2] & 1) << 1) | (dvs[3] & 1);
  const sexp = [0, 1, 2, 3, 4].map(i => Math.min(252, Math.ceil(Math.sqrt(be16(b, o + se + 2 * i))))); // hp atk def spe spc
  const iv = (d: number) => d * 2 + 1;
  const level = (partyLevel ?? (g2 ? b[o + 31] : 0)) || levelFromExp(dex, be24(b, o + ex));
  return {
    dex, species: D.species[dex][0], nickname: nick, level, nature: 'Hardy',
    item: g2 ? D.items2[b[o + 1]] || '' : '',
    moves: [0, 1, 2, 3].map(i => D.moves[b[o + mv + i]] || '').filter(Boolean),
    ivs: [iv(hpDV), iv(dvs[0]), iv(dvs[1]), iv(dvs[3]), iv(dvs[3]), iv(dvs[2])],
    evs: [sexp[0], sexp[1], sexp[2], sexp[4], sexp[4], sexp[3]],
    // No personality value before Gen 3: the DVs stand in for it, so marks on a Pokémon follow it between saves.
    ability: '', abilitySlot: 0, form: 0, female: false, pid: (b[o + dv] << 8) | b[o + dv + 1],
    // Crystal records where a Pokémon was caught; Gold and Silver leave this blank.
    ...(g2 ? {met: b[o + 30] & 0x7F, metLevel: b[o + 29] & 0x3F} : {}),
  };
}
/** A Gen 1-2 Pokémon list: count, species list, mons, OT names, nicknames. */
function gbList(b: Uint8Array, o: number, cap: number, size: number, g2: boolean, party: boolean): SaveMon[] {
  const count = b[o];
  if (count > cap) return [];
  const monsAt = o + 2 + cap, otAt = monsAt + cap * size, nickAt = otAt + cap * 11;
  const out: SaveMon[] = [];
  for (let i = 0; i < count; i++) {
    const key = b[o + 1 + i];
    if (g2 && key === 0xFD) continue; // egg
    const dex = g2 ? key : D.g1species[key];
    if (!dex || dex > 251 || !D.species[dex]) continue;
    const mo = monsAt + i * size;
    out.push(gbMon(b, mo, dex, g2, gbtext(b, nickAt + i * 11, 11), party ? b[mo + (g2 ? 31 : 33)] : undefined));
  }
  return out;
}
const sumBytes = (b: Uint8Array, from: number, to: number) => { let s = 0; for (let i = from; i <= to; i++) s += b[i]; return s; };

function parseGB(b: Uint8Array): SaveFile | null {
  // Gen 2: Crystal and Gold/Silver have different layouts; the checksum tells them apart.
  const crystal = (sumBytes(b, 0x2009, 0x2B82) & 0xFFFF) === (b[0x2D0D] | (b[0x2D0E] << 8));
  const gs = (sumBytes(b, 0x2009, 0x2D68) & 0xFFFF) === (b[0x2D69] | (b[0x2D6A] << 8));
  if (crystal || gs) {
    const L = crystal ? {party: 0x2865, cur: 0x2D10, curNo: 0x2700, names: 0x2703, game: 'Crystal'}
      : {party: 0x288A, cur: 0x2D6C, curNo: 0x2724, names: 0x2727, game: 'Gold / Silver'};
    const curNo = b[L.curNo] & 0x0F;
    const boxes: SaveBox[] = [];
    for (let i = 0; i < 14; i++) {
      const at = i === curNo ? L.cur : (i < 7 ? 0x4000 : 0x6000) + (i % 7) * 0x450;
      const mons = gbList(b, at, 20, 32, true, false);
      boxes.push({name: gbtext(b, L.names + i * 9, 9) || `Box ${i + 1}`, mons: Array.from({length: 20}, (_, k) => mons[k] || null)});
    }
    return {gen: 2, game: L.game, trainer: gbtext(b, 0x200B, 11), tid: be16(b, 0x2009), party: gbList(b, L.party, 6, 48, true, true), boxes};
  }
  // Gen 1
  if (((~sumBytes(b, 0x2598, 0x3522)) & 0xFF) !== b[0x3523]) return null;
  const curNo = b[0x284C] & 0x7F;
  const boxes: SaveBox[] = [];
  for (let i = 0; i < 12; i++) {
    const at = i === curNo ? 0x30C0 : (i < 6 ? 0x4000 : 0x6000) + (i % 6) * 0x462;
    const mons = gbList(b, at, 20, 33, false, false);
    boxes.push({name: `Box ${i + 1}`, mons: Array.from({length: 20}, (_, k) => mons[k] || null)});
  }
  return {gen: 1, game: 'Red / Blue / Yellow', trainer: gbtext(b, 0x2598, 11), tid: be16(b, 0x2605), party: gbList(b, 0x2F2C, 6, 44, false, true), boxes};
}

// ---------------- Gens 6 and 7 (3DS) ----------------
const ALOLA = new Set(['rattata', 'raticate', 'raichu', 'sandshrew', 'sandslash', 'vulpix', 'ninetales', 'diglett', 'dugtrio', 'meowth', 'persian',
  'geodude', 'graveler', 'golem', 'grimer', 'muk', 'exeggutor', 'marowak']);
function read3DSMon(b: Uint8Array, off: number, party: boolean): SaveMon | null {
  const v = new DataView(b.buffer, b.byteOffset + off, party ? 260 : 232);
  const ec = v.getUint32(0, true), chk = v.getUint16(6, true);
  if (!ec && !chk) return null;
  const raw = new DataView(new ArrayBuffer(260));
  let seed = ec, sum = 0;
  for (let i = 8; i < 232; i += 2) {
    seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0;
    const w = v.getUint16(i, true) ^ (seed >>> 16);
    raw.setUint16(i, w, true); sum = (sum + w) & 0xFFFF;
  }
  if (sum !== chk) return null;
  let level = 0;
  if (party) {
    seed = ec;
    for (let i = 232; i < 260; i += 2) { seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0; raw.setUint16(i, v.getUint16(i, true) ^ (seed >>> 16), true); }
    level = raw.getUint8(0xEC);
  }
  // Unshuffle the four 56-byte blocks.
  const order = ORDERS[((ec >>> 13) & 31) % 24];
  const d = new DataView(new ArrayBuffer(232));
  for (const blk of 'ABCD') {
    const from = 8 + order.indexOf(blk) * 56, to = 8 + 'ABCD'.indexOf(blk) * 56;
    for (let i = 0; i < 56; i++) d.setUint8(to + i, raw.getUint8(from + i));
  }
  const dex = d.getUint16(0x08, true), ivw = d.getUint32(0x74, true);
  if (!dex || dex > 809 || !D.species[dex] || ivw & (1 << 30)) return null;
  let nick = '';
  for (let i = 0; i < 12; i++) { const c = d.getUint16(0x40 + 2 * i, true); if (!c) break; nick += String.fromCharCode(c); }
  const flags = d.getUint8(0x1D), form = flags >>> 3, name = D.species[dex][0];
  return {
    dex, species: ALOLA.has(name) && form === 1 ? `${name}-alola` : name, nickname: nick,
    level: level || levelFromExp(dex, d.getUint32(0x10, true)), nature: NATURE_ORDER[d.getUint8(0x1C)] || 'Hardy',
    item: D.items7[d.getUint16(0x0A, true)] || '',
    moves: [0, 1, 2, 3].map(i => D.moves[d.getUint16(0x5A + 2 * i, true)] || '').filter(Boolean),
    ivs: ivList(ivw), evs: reorder([0, 1, 2, 3, 4, 5].map(i => d.getUint8(0x1E + i))),
    ability: D.abilities[d.getUint8(0x14)] || '', abilitySlot: 0, form, female: (flags & 6) === 2, pid: d.getUint32(0x18, true),
    met: d.getUint16(0xDA, true), metLevel: d.getUint8(0xDD) & 0x7F,
  };
}
const LAYOUTS_3DS: Record<number, {game: string; gen: number; party: number; box: number; boxes: number; me: number; name: number}> = {
  0x65600: {game: 'X / Y', gen: 6, party: 0x14200, box: 0x22600, boxes: 31, me: 0x14000, name: 0x48},
  0x76000: {game: 'Omega Ruby / Alpha Sapphire', gen: 6, party: 0x14200, box: 0x33000, boxes: 31, me: 0x14000, name: 0x48},
  0x6BE00: {game: 'Sun / Moon', gen: 7, party: 0x01400, box: 0x04E00, boxes: 32, me: 0x01200, name: 0x38},
  0x6CC00: {game: 'Ultra Sun / Ultra Moon', gen: 7, party: 0x01600, box: 0x05200, boxes: 32, me: 0x01400, name: 0x38},
};
function parse3DS(b: Uint8Array): SaveFile | null {
  const L = LAYOUTS_3DS[b.length];
  if (!L) return null;
  const count = Math.min(6, b[L.party + 6 * 260]);
  const party: SaveMon[] = [];
  for (let i = 0; i < count; i++) { const m = read3DSMon(b, L.party + i * 260, true); if (m) party.push(m); }
  const boxes: SaveBox[] = [];
  for (let bx = 0; bx < L.boxes; bx++) {
    const mons: (SaveMon | null)[] = [];
    for (let i = 0; i < 30; i++) mons.push(read3DSMon(b, L.box + (bx * 30 + i) * 232, false));
    boxes.push({name: `Box ${bx + 1}`, mons});
  }
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let trainer = '';
  for (let i = 0; i < 13; i++) { const c = v.getUint16(L.me + L.name + 2 * i, true); if (!c) break; trainer += String.fromCharCode(c); }
  return {gen: L.gen, game: L.game, trainer, tid: v.getUint16(L.me, true), party, boxes};
}

/** Reads a .sav file. Returns null when the format isn't recognised.
 *  `tables` are the current ROM hack's own index tables, when it renumbers species, moves or items. */
export function parseSave(buf: ArrayBuffer, tables?: SaveTables | null): SaveFile | null {
  const b = new Uint8Array(buf);
  if (b.length >= 0x8000 && b.length < 0x10000) return parseGB(b.subarray(0, 0x8000));
  if (LAYOUTS_3DS[b.length]) return parse3DS(b);
  if (b.length >= 0x20000 && b.length < 0x40000) {
    const g3 = b.subarray(0, 0x20000);
    return tables?.format === 'expansion' ? parseExpansion(g3, tables) || parseGen3(g3) : parseGen3(g3);
  }
  if (b.length >= 0x80000) {
    const g45 = b.subarray(0, 0x80000);
    const custom = tables?.format === 'tables' ? tableNames(tables) : null;
    return parseGen4(g45, custom || officialNames(4)) || parseGen5(g45, custom || officialNames(5));
  }
  return null;
}
