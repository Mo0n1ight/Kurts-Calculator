// Reads a Gen 3 pret decompilation (pokeruby, pokeemerald): every trainer's party with the game's own natures and IVs.
// Natures: CreateNPCTrainerParty's personality value, (0x88 / 0x78 / 0x80) + (running sum of the trainer's and
// species' names in the game's character set << 8); nature = personality % 25, and the low byte is even, so it's
// always the first ability. IVs: the party's iv (0-255) * 31 / 255 in every stat.
import fs from 'node:fs';
export const NATURES = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious',
  'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
const CH = {' ': 0x00, 'é': 0x1B, '&': 0x2D, '!': 0xAB, '?': 0xAC, '.': 0xAD, '-': 0xAE, '…': 0xB0, '“': 0xB1, '”': 0xB2, '‘': 0xB3, "'": 0xB4, '’': 0xB4, '♂': 0xB5, '♀': 0xB6, ',': 0xB8, '/': 0xBA};
const code = c => CH[c] ?? (/[A-Z]/.test(c) ? 0xBB + c.charCodeAt(0) - 65 : /[a-z]/.test(c) ? 0xD5 + c.charCodeAt(0) - 97 : /[0-9]/.test(c) ? 0xA1 + +c : 0);
const sum = s => [...s.replace(/\{[A-Z_]+\}/g, m => ({'{PKMN}': '\u0001'})[m] || '')].reduce((n, c) => n + (c === '\u0001' ? 0x53 + 0x54 : code(c)), 0);
export function readGen3(root) {
  const read = p => fs.readFileSync(`${root}/${p}`, 'utf8');
  const namesFile = fs.existsSync(`${root}/src/data/text/species_names_en.h`) ? 'src/data/text/species_names_en.h' : 'src/data/text/species_names.h';
  const spName = Object.fromEntries([...read(namesFile).matchAll(/\[SPECIES_(\w+)\]\s*=\s*_\("([^"]*)"\)/g)].map(m => [m[1], m[2]]));
  const parties = new Map();
  for (const [, name, b] of read('src/data/trainer_parties.h').matchAll(/const struct TrainerMon\w*\s+(\w+)\[\]\s*=\s*\{([\s\S]*?)\n\};/g)) {
    parties.set(name, ('\n' + b).split(/\n\s*\{\s*\n|\{\s*\.iv/).slice(1).map(x => {
      const g = k => x.match(new RegExp(`\\.${k}\\s*=\\s*([^,\\n}]+)`))?.[1]?.trim();
      const iv = +(g('iv') ?? x.match(/^\s*=\s*(\d+)/)?.[1] ?? 0);
      return {iv, lvl: +(g('lvl') || g('level')), species: g('species')?.replace(/^SPECIES_/, ''), item: g('heldItem')?.replace(/^ITEM_/, ''),
        moves: (x.match(/\.moves\s*=\s*\{([^}]*)\}/)?.[1] || '').split(',').map(s => s.trim().replace(/^MOVE_/, '')).filter(s => s && s !== 'NONE')};
    }).filter(m => m.species));
  }
  const tfile = fs.existsSync(`${root}/src/data/trainers_en.h`) ? 'src/data/trainers_en.h' : 'src/data/trainers.h';
  const trainers = [];
  for (const m of read(tfile).matchAll(/\[(TRAINER_\w+)\]\s*=\s*\{([\s\S]*?)\n\s{4}\},/g)) {
    const body = m[2], party = body.match(/\.party\s*=\s*(?:\w+\((\w+)\)|\{\s*\.\w+\s*=\s*(\w+)\s*\})/);
    const p = party && parties.get(party[1] || party[2]); if (!p) continue;
    const tname = body.match(/\.trainerName\s*=\s*_\("([^"]*)"\)/)?.[1] || '';
    const female = /F_TRAINER_FEMALE/.test(body), dbl = /\.doubleBattle\s*=\s*TRUE/.test(body);
    let hash = 0;
    const mons = p.map(x => {
      hash += sum(tname); hash += sum(spName[x.species] || '');
      const pid = ((dbl ? 0x80 : female ? 0x78 : 0x88) + (hash << 8)) >>> 0;
      return {...x, nature: NATURES[pid % 25], ivs: Math.floor(x.iv * 31 / 255)};
    });
    trainers.push({key: m[1], cls: body.match(/\.trainerClass\s*=\s*TRAINER_CLASS_(\w+)/)?.[1], name: tname, dbl, mons,
      items: (body.match(/\.items\s*=\s*\{([^}]*)\}/)?.[1] || '').split(',').map(s => s.trim().replace(/^ITEM_/, '')).filter(s => s && s !== 'NONE')});
  }
  return trainers;
}
