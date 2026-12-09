// Emerald Kaizo's documentation, read into JSON: the EK Mastersheet (every area in play order, with its wild Pokémon
// and its trainers in battle order) and Rival Teams (each rival fight for all six player/starter choices).
// and EK Learnsets (the abilities the hack changed).
// Usage: node scripts/ek-docs.mjs "EK Mastersheet.txt" "Rival Teams.txt" "EK Learnsets.txt" > scripts/data/ek-docs.json
import fs from 'node:fs';
const lines = f => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
const dash = s => /^-{3,}\s*$/.test(s), arrows = s => /^(>{3,}|~)\s*$/.test(s);
// "Nidorina(f) Lv.16 @Silk Scarf: Toxic, Secret Power, Drill Run, Protect [0|Naughty]"
function mon(s) {
  s = s.replace(/\s+\+\d+\s*$/, '');  // the Mastersheet's trailing score ("+2152")
  const m = s.match(/^(.+?)(?:\((m|f)\))?:?\s+Lv\.?\s*(\d+)(?:\((?:m|f)\))?\s*[:;]?\s*(?:@\s*([^:]+?)\s*:)?\s*(.*?)\s*(?:\[([^\]]*)\])?\s*$/);
  if (!m) return null;
  const tag = (m[6] || '').split('|').map(x => x.trim()).filter(Boolean);
  const iv = tag.find(x => /^\d+$/.test(x)), nature = tag.find(x => /^[A-Za-z]+$/.test(x));
  return {s: m[1].trim(), g: m[2] || '', l: +m[3], it: m[4] ? m[4].trim() : '', m: m[5].split(',').map(x => x.trim()).filter(x => x && !/^-+$/.test(x)),
    ...(iv != null ? {iv: +iv} : {}), ...(nature ? {n: nature} : {})};
}
const METHOD = {grass: 'walking', surfing: 'surfing', 'old rod': 'old-rod', 'good rod': 'good-rod', 'super rod': 'super-rod', 'rock smash': 'rock', underwater: 'underwater', diving: 'underwater'};
function master(file) {
  const L = lines(file), areas = []; let area = null, note = '', place = '';
  for (let i = 0; i < L.length; i++) {
    const s = L[i].trim();
    // An area: its name between two dashed lines.
    if (dash(s) && L[i + 2] != null && dash(L[i + 2].trim()) && L[i + 1].trim() && !L[i + 1].trim().startsWith('*')) {
      area = {a: L[i + 1].trim(), enc: [], trainers: []}; areas.push(area); i += 2; note = ''; place = ''; continue;
    }
    // A place inside the area, between two arrow lines ("Mauville Gym", "Elite Four").
    if (arrows(s) && L[i + 1] && L[i + 1].trim() && L[i + 2] != null && arrows(L[i + 2].trim())) { place = L[i + 1].trim(); i += 2; continue; }
    if (s.startsWith('*')) { note = s.slice(1).trim(); continue; }
    // Wild Pokémon: "Grass (4): 20% Sunkern, ...", "Cave [B1F] (15): ...", "Gift (25): Castform".
    const e = s.match(/^([A-Za-z][A-Za-z ]*?)\s*(?:\[([^\]]*)\])?\s*\(([^)]*)\)\s*:\s*(.*)$/);
    const how = e && (METHOD[e[1].toLowerCase()] || (/^(cave|tower|desert|field|room|floor)/i.test(e[1]) ? 'walking' : /^gift/i.test(e[1]) ? 'gift' : null));
    if (e && how && area) {
      const [lo, hi] = (e[3].match(/\d+/g) || ['0']).map(Number);
      // (One list misses a comma: "4% Houndour 1% Duskull".)
      for (const p of e[4].split(',').flatMap(x => /^\s*\d+%/.test(x) ? x.trim().match(/\d+%\s*.+?(?=\s+\d+%|$)/g) : [x])) {
        // "20% Sunkern", or "Elekid 20%" (Mauville City).
        const q = p.trim().match(/^(?:(\d+)%\s*)?(.+?)(?:\s+(\d+)%)?$/);
        if (q && q[2]) area.enc.push({how, pct: q[1] ? +q[1] : q[3] ? +q[3] : 100, s: q[2].trim(), lo, hi: hi || lo, ...(e[2] ? {at: e[2]} : {})});
      }
      continue;
    }
    // A trainer: a name line followed by its Pokémon.
    const next = (L[i + 1] || '').trim();
    if (s && !arrows(s) && !dash(s) && !mon(s) && next && mon(next)) {
      const mons = []; let j = i + 1;
      for (; j < L.length && L[j].trim(); j++) { const m = mon(L[j].trim()); if (m) mons.push(m); else break; }
      if (area) { area.trainers.push({name: s, mons, ...(place ? {place} : {}), ...(note ? {note} : {})}); note = ''; }
      i = j - 1;
    }
  }
  return areas;
}
function rivals(file) {
  const L = lines(file), out = []; let place = '', who = '';
  for (let i = 0; i < L.length; i++) {
    const s = L[i].trim();
    if (dash(s) && L[i + 2] != null && dash(L[i + 2].trim())) { place = L[i + 1].trim(); i += 2; continue; }
    const w = s.match(/^(Male|Female),\s*(\w+)$/); if (w) { who = {player: w[1], starter: w[2]}; out.push({place, ...who, mons: []}); continue; }
    const m = s && mon(s); if (m && out.length) out.at(-1).mons.push(m);
  }
  return out;
}
// EK Learnsets: the abilities the hack gives each species, where it says ("Ability: Pressure", "Ability 1: Intimidate").
function abilities(file) {
  const out = {}; let sp = '';
  for (const s of file ? lines(file) : []) {
    const h = s.match(/^\d+\.\s+(.+?)\s*$/); if (h) { sp = h[1]; continue; }
    const a = s.match(/^Ability(?:\s*(\d))?:\s*(.+?)\s*$/); if (a && sp) (out[sp] ||= [])[a[1] ? +a[1] - 1 : 0] = a[2];
  }
  return out;
}
process.stdout.write(JSON.stringify({areas: master(process.argv[2]), rivals: rivals(process.argv[3]), abilities: abilities(process.argv[4])}));
