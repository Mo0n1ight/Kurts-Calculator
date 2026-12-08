// Save reader checks: synthetic saves for the formats we have no real file for (Gen 5, HG-Engine hacks,
// pokeemerald-expansion), plus any real saves found in tests/saves/ (not committed; personal files).
import assert from 'node:assert';
import fs from 'node:fs';
import {parseSave, SaveTables} from '../src/saves';
import gg from '../src/savetables/garbgold.json';
import inc from '../src/savetables/inc.json';

let n = 0;
const ok = (c: unknown, m: string) => { assert.ok(c, m); n++; };
const ORDERS = ['ABCD', 'ABDC', 'ACBD', 'ACDB', 'ADBC', 'ADCB', 'BACD', 'BADC', 'BCAD', 'BCDA', 'BDAC', 'BDCA',
  'CABD', 'CADB', 'CBAD', 'CBDA', 'CDAB', 'CDBA', 'DABC', 'DACB', 'DBAC', 'DBCA', 'DCAB', 'DCBA'];
const rng = (seed: number) => () => (seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0) >>> 16;

/** A Gen 4/5 Pokémon, encrypted the way the games store it. */
function pk45(o: {pid: number; species: number; item?: number; moves: number[]; ivs: number; evs: number[]; ability: number; nature?: number; nick: string; level?: number; exp?: number}, party: number) {
  const plain = new DataView(new ArrayBuffer(party || 136));
  plain.setUint32(0, o.pid, true);
  plain.setUint16(0x08, o.species, true); plain.setUint16(0x0A, o.item || 0, true); plain.setUint32(0x10, o.exp || 0, true);
  plain.setUint8(0x15, o.ability); o.evs.forEach((e, i) => plain.setUint8(0x18 + i, e));
  o.moves.forEach((m, i) => plain.setUint16(0x28 + 2 * i, m, true)); plain.setUint32(0x38, o.ivs, true);
  if (o.nature !== undefined) plain.setUint8(0x41, o.nature);
  [...o.nick].forEach((c, i) => plain.setUint16(0x48 + 2 * i, c.charCodeAt(0), true)); plain.setUint16(0x48 + 2 * o.nick.length, 0xFFFF, true);
  if (party) plain.setUint8(0x8C, o.level || 1);
  let sum = 0; for (let i = 8; i < 136; i += 2) sum = (sum + plain.getUint16(i, true)) & 0xFFFF;
  const out = new DataView(new ArrayBuffer(party || 136));
  out.setUint32(0, o.pid, true); out.setUint16(6, sum, true);
  const order = ORDERS[((o.pid & 0x3E000) >>> 13) % 24];
  const shuffled = new DataView(new ArrayBuffer(136));
  for (let p = 0; p < 4; p++) for (let i = 0; i < 32; i++) shuffled.setUint8(8 + p * 32 + i, plain.getUint8(8 + 'ABCD'.indexOf(order[p]) * 32 + i));
  let r = rng(sum); for (let i = 8; i < 136; i += 2) out.setUint16(i, shuffled.getUint16(i, true) ^ r(), true);
  r = rng(o.pid); for (let i = 136; i < (party || 136); i += 2) out.setUint16(i, plain.getUint16(i, true) ^ r(), true);
  return new Uint8Array(out.buffer);
}
const ivs = (a: number[]) => a.reduce((w, v, i) => w | (v << (5 * i)), 0) >>> 0; // hp atk def spe spa spd

// ---- Gen 5: Black 2/White 2 layout, official numbering ----
{
  const save = new Uint8Array(0x80000);
  save[0x18E04] = 1;
  save.set(pk45({pid: 0x12345678, species: 635, item: 234, moves: [406, 399, 0, 0], ivs: ivs([31, 0, 31, 30, 31, 29]), evs: [4, 0, 0, 252, 252, 0], ability: 26, nature: 15, nick: 'Hydra', level: 64}, 220), 0x18E08);
  save.set(pk45({pid: 0x0BADBEEF, species: 530, moves: [89], ivs: ivs([31, 31, 31, 31, 31, 31]), evs: [0, 0, 0, 0, 0, 0], ability: 159, nature: 13, nick: 'Drill', exp: 125000}, 0), 0x400 + 0x1000 + 5 * 136);
  const s = parseSave(save.buffer)!;
  ok(s?.gen === 5, 'Gen 5 save recognised');
  const h = s.party[0];
  ok(h.species === 'hydreigon' && h.nickname === 'Hydra' && h.level === 64 && h.nature === 'Modest', `Gen 5 party mon: ${JSON.stringify(h)}`);
  ok(h.item === 'leftovers' && h.moves.join() === 'dragon-pulse,dark-pulse' && h.ability === 'levitate', 'Gen 5 item, moves, ability');
  ok(h.ivs.join() === '31,0,31,31,29,30' && h.evs.join() === '4,0,0,252,0,252', `Gen 5 IVs/EVs reordered: ${h.ivs} ${h.evs}`);
  const d = s.boxes[1].mons[5]!;
  ok(d?.species === 'excadrill' && d.nature === 'Jolly' && d.level === 50, `Gen 5 box mon: ${JSON.stringify(d)}`);
}

// ---- HG-Engine hack (Garbage Gold Deluxe): bigger general block, storage at 0x10000, its own species numbering ----
{
  const T = gg as unknown as SaveTables;
  const sylveon = T.poks.findIndex(p => p === 'Sylveon');
  const save = new Uint8Array(0x80000), v = new DataView(save.buffer);
  for (const [start, size] of [[0, 0xFFA0], [0x10000, 0x12310]]) { v.setUint32(start + size - 0x10, 7, true); v.setUint32(start + size - 0x08, 0x20060623, true); }
  save[0x94] = 1;
  save.set(pk45({pid: 0x2222, species: sylveon, moves: [T.moves.indexOf('Moonblast'), T.moves.indexOf('Hyper Voice')], ivs: ivs([31, 31, 31, 31, 31, 31]), evs: [0, 0, 0, 0, 0, 0], ability: T.abilities!.indexOf('Pixilate'), nick: '', level: 40}, 236), 0x98);
  const s = parseSave(save.buffer, T)!;
  const m = s?.party[0];
  ok(sylveon > 493 && m?.species === 'Sylveon' && m.moves.join() === 'Moonblast,Hyper Voice' && m.ability === 'Pixilate' && m.level === 40,
    `HG-Engine save with hack numbering: ${JSON.stringify(m)}`);
}

// ---- Inclement Emerald (pokeemerald-expansion bitfields) ----
{
  const T = inc as unknown as SaveTables;
  const save = new Uint8Array(0x20000), v = new DataView(save.buffer);
  const species = T.poks.indexOf('Dragapult');
  const stored = species > T.shift!.above ? species - T.shift!.add : species;
  const off = 0x1000 + 0x238; // sector 1 of slot A: the party
  v.setUint16(0x1000 + 0xFF4, 1, true);
  const pid = 0x31337, otid = 0x55AA, key = (pid ^ otid) >>> 0;
  const plain = new DataView(new ArrayBuffer(48));
  const order = 'ABCD', perm = ['ABCD', 'ABDC', 'ACBD', 'ACDB', 'ADBC', 'ADCB', 'BACD', 'BADC', 'BCAD', 'BCDA', 'BDAC', 'BDCA', 'CABD', 'CADB', 'CBAD', 'CBDA', 'CDAB', 'CDBA', 'DABC', 'DACB', 'DBAC', 'DBCA', 'DCAB', 'DCBA'][pid % 24];
  const at = (blk: string) => perm.indexOf(blk) * 12; void order;
  plain.setUint32(at('A'), stored, true); plain.setUint32(at("A") + 4, 1250000, true);
  plain.setUint32(at('B'), T.moves.indexOf('Dragon Darts') | (T.moves.indexOf('Phantom Force') << 16), true);
  plain.setUint32(at('D'), 3 << 26, true); plain.setUint32(at('D') + 4, ivs([31, 31, 31, 31, 31, 31]), true); plain.setUint32(at('D') + 8, 1 << 5, true);
  let sum = 0; for (let i = 0; i < 48; i += 2) sum = (sum + plain.getUint16(i, true)) & 0xFFFF;
  v.setUint32(off, pid, true); v.setUint32(off + 4, otid, true); v.setUint16(off + 18, 0x0202, true); v.setUint16(off + 28, sum, true);
  for (let i = 0; i < 48; i += 4) v.setUint32(off + 32 + i, (plain.getUint32(i, true) ^ key) >>> 0, true);
  const s = parseSave(save.buffer, T)!;
  const m = s?.party[0];
  ok(m?.species === 'Dragapult' && m.moves.join() === 'Dragon Darts,Phantom Force' && m.nature === 'Adamant' && m.abilitySlot === 1 && m.level === 100,
    `Inclement Emerald mon: ${JSON.stringify(m)}`);
}

// ---- Real saves, when present locally ----
const dir = new URL('./saves/', import.meta.url);
if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) {
  const buf = fs.readFileSync(new URL(f, dir));
  const s = parseSave(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  if (buf.some(x => x)) ok(s && s.party.length, `${f} reads`);
}
console.log(`saves: ${n} checks passed`);
