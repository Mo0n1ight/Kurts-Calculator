// "Meta Top 10": the most used Pokémon in the current Champions VGC format, each with its most common build,
// read from Pikalytics' AI markdown pages (text only; nothing downloaded is ever run).
// The desktop app fetches them live through the main process; otherwise (or offline) the snapshot below is used.
import {MonSet, emptySP, getSpecies, SP} from './engine';
import type {StatID} from '../vendor/smogon-calc/entry';

export const META_FORMAT = 'gen9championsvgc2026regmd';
export const META_FORMAT_LABEL = 'VGC 2026 Reg M-D';
const BASE = 'https://www.pikalytics.com/ai/pokedex/';

export interface MetaMon {name: string; usage: number; nature: string; sp: Partial<SP>; item: string; ability: string; moves: string[]}
export interface MetaResult {format: string; updated: string; mons: MetaMon[]; live: boolean}

/** Snapshot taken 2026-12-11, used when Pikalytics can't be reached. */
export const META_SNAPSHOT: MetaResult = {format: META_FORMAT, updated: '2026-12-11', live: false, mons: [
  {name: 'Rillaboom', usage: 50.16, nature: 'Adamant', sp: {hp: 32, atk: 32, spe: 2}, item: 'Assault Vest', ability: 'Grassy Surge', moves: ['Grassy Glide', 'Fake Out', 'Wood Hammer', 'High Horsepower']},
  {name: 'Sneasler', usage: 33.19, nature: 'Adamant', sp: {hp: 2, atk: 32, spe: 32}, item: 'White Herb', ability: 'Unburden', moves: ['Close Combat', 'Protect', 'Dire Claw', 'Fake Out']},
  {name: 'Heatran', usage: 32.99, nature: 'Modest', sp: {hp: 32, spa: 32, spe: 2}, item: 'Shuca Berry', ability: 'Flash Fire', moves: ['Earth Power', 'Protect', 'Heat Wave', 'Flash Cannon']},
  {name: 'Regidrago', usage: 23.66, nature: 'Timid', sp: {hp: 2, spa: 32, spe: 32}, item: 'Life Orb', ability: "Dragon's Maw", moves: ['Dragon Energy', 'Earth Power', 'Draco Meteor', 'Protect']},
  {name: 'Whimsicott', usage: 22.91, nature: 'Timid', sp: {hp: 2, spa: 32, spe: 32}, item: 'Focus Sash', ability: 'Prankster', moves: ['Tailwind', 'Moonblast', 'Protect', 'Encore']},
  {name: 'Basculegion', usage: 22.17, nature: 'Adamant', sp: {hp: 2, atk: 32, spe: 32}, item: 'Choice Scarf', ability: 'Adaptability', moves: ['Last Respects', 'Aqua Jet', 'Wave Crash', 'Flip Turn']},
  {name: 'Incineroar', usage: 20.27, nature: 'Careful', sp: {hp: 32, def: 14, spd: 20}, item: 'Sitrus Berry', ability: 'Intimidate', moves: ['Fake Out', 'Flare Blitz', 'Parting Shot', 'Throat Chop']},
  {name: 'Garchomp', usage: 19.97, nature: 'Jolly', sp: {hp: 2, atk: 32, spe: 32}, item: 'Life Orb', ability: 'Rough Skin', moves: ['Dragon Claw', 'Rock Slide', 'Stomping Tantrum', 'Protect']},
  {name: 'Froslass', usage: 18.99, nature: 'Timid', sp: {hp: 2, spa: 32, spe: 32}, item: 'Froslassite', ability: 'Cursed Body', moves: ['Blizzard', 'Shadow Ball', 'Protect', 'Aurora Veil']},
  {name: 'Regieleki', usage: 18.83, nature: 'Timid', sp: {hp: 2, spa: 32, spe: 32}, item: 'Focus Sash', ability: 'Transistor', moves: ['Volt Switch', 'Electroweb', 'Thunderbolt', 'Protect']},
]};

const STAT_WORD: Record<string, StatID> = {hp: 'hp', atk: 'atk', def: 'def', spa: 'spa', spd: 'spd', spe: 'spe'};

/** Names and usage from the format page's "Best 50 Pokemon by Usage" table. */
export function parseUsage(md: string): {name: string; usage: number}[] {
  const at = md.search(/^##\s+Best \d+ Pokemon by Usage/m);
  if (at < 0) return [];
  const out: {name: string; usage: number}[] = [];
  for (const line of md.slice(at).split('\n').slice(1)) {
    if (/^##\s/.test(line)) break;
    const m = line.match(/^\|\s*\d+\s*\|\s*\*\*([^*|]+)\*\*\s*\|\s*([\d.]+)%/);
    if (m) out.push({name: m[1].trim(), usage: +m[2]});
  }
  return out;
}

/** The most common build from a Pokémon page: the ladder's top nature and SP spread, and Build 1's set. */
export function parseMon(md: string, name: string, usage = 0): MetaMon | null {
  const top = md.match(/\*\*Top on ladder\*\*:\s*([A-Za-z]+) nature[^,]*,\s*([^()]*?)\s*SP spread/);
  const sp: Partial<SP> = {};
  if (top) for (const part of top[2].split('/')) {
    const m = part.trim().match(/^(\d+)\s+([A-Za-z]+)$/);
    const k = m && STAT_WORD[m[2].toLowerCase()];
    if (k) sp[k] = Math.min(32, +m![1]);
  }
  // Build 1: the first "### Build" section; prefer its Showdown set block, fall back to its bullets.
  const b = md.search(/^###\s+Build 1\b/m);
  const rest = b < 0 ? '' : md.slice(b), nl = rest.indexOf('\n') + 1, end = nl ? rest.slice(nl).search(/^#{2,3}\s/m) : -1;
  const sec = end < 0 ? rest : rest.slice(0, nl + end);
  const block = sec.match(/```[^\n]*\n([\s\S]*?)```/)?.[1] || '';
  const item = block.match(/@\s*(.+)/)?.[1].trim() || sec.match(/\*\*Item\*\*:\s*(.+)/)?.[1].trim() || '';
  const ability = block.match(/^Ability:\s*(.+)$/m)?.[1].trim() || sec.match(/\*\*Ability\*\*:\s*(.+)/)?.[1].trim() || '';
  let moves = [...block.matchAll(/^-\s*(.+)$/gm)].map(m => m[1].trim());
  if (!moves.length) moves = (sec.match(/\*\*Moves\*\*:\s*(.+)/)?.[1] || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!item && !moves.length) return null;
  return {name, usage, nature: top?.[1] || 'Hardy', sp, item, ability, moves: moves.slice(0, 4)};
}

/** The species to load: the Mega form when the build holds that Pokémon's Mega Stone. */
export function metaSpecies(m: MetaMon) {
  const stone = m.item.match(/ite(?:\s+([XYZ]))?$/);
  if (stone && !/^(Eviolite|White Herb)$/.test(m.item)) {
    for (const s of [stone[1] ? `${m.name}-Mega-${stone[1]}` : '', `${m.name}-Mega`]) if (s && getSpecies(s)) return s;
  }
  return m.name;
}

export const metaToSet = (m: MetaMon): MonSet => ({species: metaSpecies(m), nature: m.nature, ability: m.ability, item: m.item,
  sp: {...emptySP(), ...m.sp}, moves: [...m.moves, '', '', '', ''].slice(0, 4), status: ''});

/** Live top 10 through the desktop app; null when that isn't possible (browser build, offline, page changed). */
export async function fetchMeta(n = 10): Promise<MetaResult | null> {
  const get = window.kurtMeta?.fetch;
  if (!get) return null;
  try {
    const list = await get(BASE + META_FORMAT);
    const usage = parseUsage(list).slice(0, n);
    if (usage.length < n) return null;
    const updated = list.match(/Data Updated[^0-9]*(\d{4}-\d{2}-\d{2})/i)?.[1] || '';
    const mons = await Promise.all(usage.map(async u => parseMon(await get(BASE + META_FORMAT + '/' + encodeURIComponent(u.name)), u.name, u.usage)));
    if (mons.some(m => !m)) return null;
    return {format: META_FORMAT, updated, mons: mons as MetaMon[], live: true};
  } catch { return null; }
}
