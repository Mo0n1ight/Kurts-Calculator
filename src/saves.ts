// Reads Pokémon from Gen 3 (Ruby/Sapphire/Emerald/FireRed/LeafGreen) and Gen 4 (Diamond/Pearl/Platinum/HeartGold/SoulSilver)
// battery saves (.sav), including ROM hacks that keep the original save layout (Storm Silver, Platinum Kaizo, ...).
// Formats follow Bulbapedia's save data structure pages and PKHeX's documented layouts.
import data from './data/savedata.json';

const D = data as unknown as {
  species: Record<string, [string, number]>; exp: Record<string, number[]>; moves: Record<string, string>;
  abilities: Record<string, string>; items3: Record<string, string>; items4: Record<string, string>; g3species: Record<string, number>;
};

export interface SaveMon {
  dex: number; species: string; nickname: string; level: number; nature: string; item: string;
  moves: string[]; ivs: number[]; evs: number[]; // hp atk def spa spd spe
  ability: string; abilitySlot: number; form: number; female: boolean; pid: number;
}
export interface SaveBox { name: string; mons: (SaveMon | null)[] }
export interface SaveFile { gen: 3 | 4; game: string; trainer: string; tid: number; party: SaveMon[]; boxes: SaveBox[] }

export const NATURE_ORDER = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty',
  'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
// Which of the four 12/32-byte blocks sits at each position, indexed by the shuffle value (same table in Gens 3 and 4).
const ORDERS = ['ABCD', 'ABDC', 'ACBD', 'ACDB', 'ADBC', 'ADCB', 'BACD', 'BADC', 'BCAD', 'BCDA', 'BDAC', 'BDCA',
  'CABD', 'CADB', 'CBAD', 'CBDA', 'CDAB', 'CDBA', 'DABC', 'DACB', 'DBAC', 'DBCA', 'DCAB', 'DCBA'];

const levelFromExp = (dex: number, exp: number) => {
  const table = D.exp[String(D.species[dex]?.[1] ?? 2)] || [];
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
  return s;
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
    else if (c === 0x1AE) s += '-'; else if (c === 0x1AE + 0) s += '';
    else if (c === 0x1AB) s += '!'; else if (c === 0x1AC) s += '?'; else if (c === 0x1AD) s += ',';
    else if (c === 0x1AF) s += '.'; else if (c === 0x1BB) s += '♂'; else if (c === 0x1BC) s += '♀';
  }
  return s;
};

function readG4Mon(b: Uint8Array, off: number, party: boolean): SaveMon | null {
  const v = new DataView(b.buffer, b.byteOffset + off, party ? 236 : 136);
  const pid = v.getUint32(0, true), chk = v.getUint16(6, true);
  const dec = new DataView(new ArrayBuffer(party ? 236 : 136));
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
  const A = at('A'), B = at('B'), C = at('C');
  const dex = dec.getUint16(A, true);
  const ivw = dec.getUint32(B + 0x10, true);
  if (!dex || dex > 493 || ivw & (1 << 30)) return null;
  let level = levelFromExp(dex, dec.getUint32(A + 8, true));
  if (party) {
    seed = pid;
    for (let i = 136; i < 236; i += 2) {
      seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0;
      dec.setUint16(i, v.getUint16(i, true) ^ (seed >>> 16), true);
    }
    level = dec.getUint8(0x8C) || level;
  }
  const flags = dec.getUint8(B + 0x18);
  return {
    dex, species: D.species[dex][0], nickname: g4text(dec, C, 11), level, nature: NATURE_ORDER[pid % 25],
    item: D.items4[dec.getUint16(A + 2, true)] || '',
    moves: [0, 1, 2, 3].map(i => D.moves[dec.getUint16(B + 2 * i, true)] || '').filter(Boolean),
    ivs: ivList(ivw), evs: reorder([0, 1, 2, 3, 4, 5].map(i => dec.getUint8(A + 0x10 + i))),
    ability: D.abilities[dec.getUint8(A + 0x0D)] || '', abilitySlot: pid & 1, form: flags >>> 3, female: !!(flags & 2), pid,
  };
}

const G4_LAYOUTS = [
  // general block size, storage start, storage size, party count offset, party offset, trainer name, boxes start, box stride, box names
  {game: 'HeartGold / SoulSilver', gen: 0xF628, st: 0xF700, ss: 0x12310, cnt: 0x94, party: 0x98, name: 0x64, box0: 0, stride: 0x1000, names: 0x12008},
  {game: 'Platinum', gen: 0xCF2C, st: 0xCF2C, ss: 0x121E4, cnt: 0x9C, party: 0xA0, name: 0x68, box0: 4, stride: 0xFF0, names: 0x11EE4},
  {game: 'Diamond / Pearl', gen: 0xC100, st: 0xC100, ss: 0x121E0, cnt: 0x94, party: 0x98, name: 0x64, box0: 4, stride: 0xFF0, names: 0x11EE4},
];

function parseGen4(b: Uint8Array): SaveFile | null {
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
    for (let i = 0; i < count; i++) { const mon = readG4Mon(b, g + L.party + i * 236, true); if (mon) party.push(mon); }
    const boxes: SaveBox[] = [];
    for (let bx = 0; bx < 18; bx++) {
      const mons: (SaveMon | null)[] = [];
      for (let i = 0; i < 30; i++) mons.push(readG4Mon(b, s + L.box0 + bx * L.stride + i * 136, false));
      const name = g4text(view, s + L.names + bx * 40, 20) || `Box ${bx + 1}`;
      boxes.push({name, mons});
    }
    return {gen: 4, game: L.game, trainer: g4text(view, g + L.name, 8), tid: view.getUint16(g + L.name + 0x10, true), party, boxes};
  }
  return null;
}

/** Reads a .sav file. Returns null when the format isn't recognised. */
export function parseSave(buf: ArrayBuffer): SaveFile | null {
  const b = new Uint8Array(buf);
  if (b.length >= 0x20000 && b.length < 0x40000) return parseGen3(b.subarray(0, 0x20000));
  if (b.length >= 0x80000) return parseGen4(b.subarray(0, 0x80000));
  return null;
}
