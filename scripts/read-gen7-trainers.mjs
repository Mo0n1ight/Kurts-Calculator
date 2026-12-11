// Every trainer of Sun/Moon or Ultra Sun/Ultra Moon, read from a RomFS the player dumped from their own game
// (Citra: right-click the game → Dump RomFS). Only four archives are read: trainer data, trainer Pokémon, the English
// game text and the personal (species) table. Writes plain JSON:
//   node scripts/read-gen7-trainers.mjs sm   <romfs> scripts/data/sm-trainers.json
//   node scripts/read-gen7-trainers.mjs usum <romfs> scripts/data/usum-trainers.json
// Layouts as pk3DS documents them (GARC.cs, TextFile.cs, TrainerData7.cs, TrainerPoke7.cs): Gen 7 trainer Pokémon
// carry their own nature, EVs and per-stat IVs.
import fs from 'node:fs';
import path from 'node:path';
const [game, romfs, out] = process.argv.slice(2);
const G = {
  sm: {trdata: 'a/1/0/5', trpoke: 'a/1/0/6', T: [105, 106, 55, 113, 36, 96, 87]},
  usum: {trdata: 'a/1/0/6', trpoke: 'a/1/0/7', T: [110, 111, 60, 118, 40, 101, 92]},
}[game];
if (!G || !romfs || !out) { console.error('usage: node scripts/read-gen7-trainers.mjs sm|usum <romfs> <out.json>'); process.exit(1); }
const u16 = (b, o) => b.readUInt16LE(o), u32 = (b, o) => b.readUInt32LE(o);
// A GARC archive: the first sub-entry of each entry.
function garc(file) {
  const d = fs.readFileSync(path.join(romfs, file));
  if (d.toString('latin1', 0, 4) !== 'CRAG') throw new Error(`${file}: not a GARC`);
  const dataOff = u32(d, 0x10);
  let p = u32(d, 4);
  if (d.toString('latin1', p, p + 4) !== 'OTAF') throw new Error(`${file}: no FATO`);
  p += u32(d, p + 4);
  if (d.toString('latin1', p, p + 4) !== 'BTAF') throw new Error(`${file}: no FATB`);
  const n = u32(d, p + 8); let q = p + 12; const outs = [];
  for (let i = 0; i < n; i++) {
    const vec = u32(d, q); q += 4; let first = null;
    for (let bit = 0; bit < 32; bit++) if (vec >>> bit & 1) { const s = u32(d, q), e = u32(d, q + 4); q += 12; first ??= d.subarray(dataOff + s, dataOff + e); }
    outs.push(first || Buffer.alloc(0));
  }
  return outs;
}
function lz11(d) {
  let size = d[1] | d[2] << 8 | d[3] << 16, p = 4;
  if (!size) { size = u32(d, 4); p = 8; }
  const o = Buffer.alloc(size); let n = 0;
  while (n < size) {
    const flags = d[p++];
    for (let bit = 7; bit >= 0 && n < size; bit--) {
      if (!(flags >> bit & 1)) { o[n++] = d[p++]; continue; }
      const b1 = d[p], ind = b1 >> 4; let len, disp;
      if (ind === 0) { len = ((b1 & 15) << 4 | d[p + 1] >> 4) + 0x11; disp = ((d[p + 1] & 15) << 8 | d[p + 2]) + 1; p += 3; }
      else if (ind === 1) { len = ((b1 & 15) << 12 | d[p + 1] << 4 | d[p + 2] >> 4) + 0x111; disp = ((d[p + 2] & 15) << 8 | d[p + 3]) + 1; p += 4; }
      else { len = ind + 1; disp = ((b1 & 15) << 8 | d[p + 1]) + 1; p += 2; }
      for (let k = 0; k < len; k++, n++) o[n] = o[n - disp];
    }
  }
  return o;
}
const entry = d => (d[0] === 0x11 && d.length > 4 ? (() => { try { return lz11(d); } catch { return d; } })() : d);
const SPECIAL = {0xE08D: '…', 0xE08E: '♂', 0xE08F: '♀', 0xE07F: ' ', 0x2019: "'", 0xFFFD: 'é'};
// A Gen 6/7 text file: each line's characters XORed with a rolling key.
function text(d) {
  const lines = u16(d, 2), sec = u32(d, 0xC), outs = []; let key = 0x7C89;
  for (let i = 0; i < lines; i++) {
    const off = u32(d, sec + 4 + i * 8), len = u16(d, sec + 8 + i * 8); let k = key; const cs = [];
    for (let j = 0; j < len; j++) { cs.push(u16(d, sec + off + j * 2) ^ k); k = ((k << 3) | (k >>> 13)) & 0xFFFF; }
    key = (key + 0x2983) & 0xFFFF;
    let s = '';
    for (let j = 0; j < cs.length; j++) {
      const c = cs[j]; if (c === 0) break;
      if (c === 0x10) { const n = cs[j + 1], v = cs[j + 2]; if (v === 0xBDFF) { j += 3; continue; } s += `[VAR ${v.toString(16)}]`; j += 1 + n; continue; }
      s += c === 0xBE00 || c === 0xBE01 || c === 0xBE02 ? '\n' : SPECIAL[c] || String.fromCharCode(c);
    }
    outs.push(s);
  }
  return outs;
}
const trdata = garc(G.trdata), trpoke = garc(G.trpoke), gt = garc('a/0/3/2'), personal = garc('a/0/1/7'), levelup = garc('a/0/1/3');
// A Pokémon given no moves knows the last four it learned by its level: the species' (form's) level-up table, u16 move
// and u16 level pairs ending in 0xFFFFFFFF.
const formIndex = (spec, form) => { const pi = personal[spec], fsi = pi ? u16(pi, 0x1C) : 0; return form && pi && pi[0x20] > form && fsi ? fsi + form - 1 : spec; };
const levelMoves = (spec, form, level) => {
  const d = levelup[formIndex(spec, form)] || levelup[spec], got = [];
  for (let o = 0; o + 4 <= d.length; o += 4) {
    const m = u16(d, o), l = u16(d, o + 2); if (m === 0xFFFF && l === 0xFFFF) break;
    if (l > level) break; if (m && !got.includes(m)) got.push(m); else if (got.includes(m)) { got.splice(got.indexOf(m), 1); got.push(m); }
  }
  return got.slice(-4);
};
const [names, classes, species, moves, items, abilities, natures] = G.T.map(i => text(entry(gt[i])));
// The ability in a slot (0: either of the first two, 1-2: that one, 3: hidden), from the species' (form's) personal entry.
const ability = (spec, form, slot) => {
  let pi = personal[spec]; if (!pi) return `?${spec}`;
  const fsi = u16(pi, 0x1C);
  if (form && pi[0x20] > form && fsi && personal[fsi + form - 1]) pi = personal[fsi + form - 1];
  const a = [pi[0x18], pi[0x19], pi[0x1A]].map(x => abilities[x] || '');
  return slot === 0 ? a[0] : a[slot - 1] ?? a[0];
};
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const trainers = trdata.map((d, id) => {
  if (d.length < 4) return null;
  const p = trpoke[id] || Buffer.alloc(0) /* never compressed: a first byte of 0x11 is a flags byte, not LZ11 */, cls = u16(d, 0), count = d[3];
  const team = [];
  for (let k = 0; k < count && (k + 1) * 0x20 <= p.length; k++) {
    const r = p.subarray(k * 0x20, (k + 1) * 0x20), iv = u32(r, 8), spec = u16(r, 0x10), form = r[0x12], item = u16(r, 0x14);
    team.push({species: species[spec], spec, form, level: r[0xE], nature: natures[r[1]], ability: ability(spec, form, r[0] >> 4 & 3),
      item: item ? items[item] : '', ivs: STATS.map((_, s) => iv >>> (5 * s) & 31), evs: [...r.subarray(2, 8)],
      moves: (ms => (ms.length ? ms : levelMoves(spec, form, r[0xE])))([0, 1, 2, 3].map(j => u16(r, 0x18 + j * 2)).filter(m => m && m !== 0xFFFF)).map(m => moves[m])});
  }
  return {id, name: names[id] || '', class: classes[cls] || '', battle: ['Singles', 'Doubles', 'Multi'][d[2]] || 'Singles', team};
}).filter(t => t && t.team.length);
fs.writeFileSync(out, JSON.stringify(trainers));
console.log(`${game}: ${trainers.length} trainers → ${out}`);
