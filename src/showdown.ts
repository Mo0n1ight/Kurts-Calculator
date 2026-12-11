// Pokémon Showdown's team text (Teambuilder → Import/Export), in and out:
//   Gardevoir-Mega @ Gardevoirite
//   Ability: Pixilate
//   Level: 50
//   EVs: 32 HP / 2 Def / 32 SpA
//   Quiet Nature
//   - Hyper Voice
// In Champions mode the "EVs" are stat points (32 a stat, 66 in all), the way Showdown's Champions formats write them.
import {MonSet, SP, STATS, MODE, emptySet, emptySP, getSpecies, MOVE_NAMES, ITEM_NAMES, ABILITY_NAMES, NATURES, MAX_SP_STAT, MAX_SP_TOTAL} from './engine';

const id = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const STAT_OF: Record<string, keyof SP> = {hp: 'hp', atk: 'atk', def: 'def', spa: 'spa', spd: 'spd', spe: 'spe'};
const LABEL: Record<keyof SP, string> = {hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe'};
/** The game's own spelling of a name ("u-turn" → "U-turn"), or the text as written when the game doesn't know it. */
const canon = (names: string[], s: string) => { const k = id(s); return names.find(n => id(n) === k) || s.trim(); };

function spread(text: string): Partial<SP> {
  const out: Partial<SP> = {};
  for (const part of text.split('/')) {
    const m = part.trim().match(/^(\d+)\s+(\w+)$/); const st = m && STAT_OF[m[2].toLowerCase()];
    if (m && st) out[st] = +m[1];
  }
  return out;
}

export interface Parsed { sets: MonSet[]; problems: string[] }

/** One set per block of lines; blank lines separate them. Unknown species, moves or items are kept as written and listed. */
export function parseShowdown(text: string): Parsed {
  const sets: MonSet[] = [], problems: string[] = [];
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.split('\n').map(l => l.trim()).filter(l => l && !/^===/.test(l)))
    .filter(b => b.length);
  for (const lines of blocks) {
    // "Nickname (Species) (F) @ Item", "Species (M) @ Item", "Species @ Item" or just "Species".
    const [head, item = ''] = lines[0].split(/\s+@\s+/);
    const parens = [...head.matchAll(/\(([^)]+)\)/g)].map(m => m[1]).filter(x => !/^[MF]$/.test(x));
    const name = (parens[0] || head.replace(/\([^)]*\)/g, '')).trim();
    const sp = getSpecies(name);
    if (!sp) problems.push(`${name}: not a Pokémon in this game`);
    const set: MonSet = {...emptySet(), species: sp?.name || name, item: item ? canon(ITEM_NAMES, item) : ''};
    const moves: string[] = [];
    let evs: Partial<SP> | null = null, ivs: Partial<SP> | null = null;
    for (const l of lines.slice(1)) {
      let m: RegExpMatchArray | null;
      if ((m = l.match(/^Ability:\s*(.+)$/i))) set.ability = canon(ABILITY_NAMES, m[1]);
      else if ((m = l.match(/^Level:\s*(\d+)/i))) set.level = +m[1];
      else if ((m = l.match(/^EVs:\s*(.+)$/i))) evs = spread(m[1]);
      else if ((m = l.match(/^IVs:\s*(.+)$/i))) ivs = spread(m[1]);
      else if ((m = l.match(/^(\w+)\s+Nature$/i))) set.nature = NATURES.find(n => id(n.name) === id(m![1]))?.name || set.nature;
      else if ((m = l.match(/^[-~]\s*(.+)$/))) {
        const mv = canon(MOVE_NAMES, m[1].replace(/\s*\[[^\]]*\]$/, '')); // "Hidden Power [Fire]"
        if (!MOVE_NAMES.some(n => n === mv)) problems.push(`${set.species}: ${mv} isn't a move in this game`);
        moves.push(mv);
      }
    }
    set.moves = [...moves, '', '', '', ''].slice(0, 4);
    if (MODE === 'champions') {
      // Stat points. A spread written as real EVs (252 / 252 / 4) is scaled down: 8 EVs to a point.
      const raw = {...emptySP(), ...(evs || {})}, big = STATS.some(s => raw[s] > MAX_SP_STAT);
      for (const s of STATS) set.sp[s] = Math.min(MAX_SP_STAT, big ? Math.round(raw[s] / 8) : raw[s]);
      const total = STATS.reduce((a, s) => a + set.sp[s], 0);
      if (total > MAX_SP_TOTAL) problems.push(`${set.species}: ${total} stat points, over the ${MAX_SP_TOTAL} allowed`);
      delete set.level;
    } else {
      set.evs = {...emptySP(), ...(evs || {})};
      set.ivs = {hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...(ivs || {})};
      set.level = set.level || 100;
    }
    sets.push(set);
  }
  return {sets, problems};
}

/** The team as Showdown text, ready to paste into its Teambuilder. Empty slots are left out. */
export function toShowdown(team: MonSet[]): string {
  return team.filter(s => s.species).map(s => {
    const lines = [s.item ? `${s.species} @ ${s.item}` : s.species];
    if (s.ability) lines.push(`Ability: ${s.ability}`);
    lines.push(`Level: ${MODE === 'champions' ? 50 : s.level || 100}`);
    const pts = MODE === 'champions' ? s.sp : s.evs || emptySP();
    const ev = STATS.filter(x => pts[x]).map(x => `${pts[x]} ${LABEL[x]}`).join(' / ');
    if (ev) lines.push(`EVs: ${ev}`);
    if (s.nature) lines.push(`${s.nature} Nature`);
    if (MODE !== 'champions' && s.ivs) { const iv = STATS.filter(x => s.ivs![x] !== 31).map(x => `${s.ivs![x]} ${LABEL[x]}`).join(' / '); if (iv) lines.push(`IVs: ${iv}`); }
    for (const m of s.moves) if (m) lines.push(`- ${m}`);
    return lines.join('\n');
  }).join('\n\n');
}
