// "Meta Top 10": the most used Pokémon in the current Champions VGC format, each with its most common build,
// read from Pikalytics' AI markdown pages (text only; nothing downloaded is ever run).
// The desktop app fetches them live through the main process; otherwise (or offline) the snapshot below is used.
import {MonSet, emptySP, getSpecies, SP, statValue} from './engine';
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

// ---- Builds popup: one Pokémon's builds, natures and stat point spreads, loaded when asked for ----
export interface MetaBuild {item: string; ability: string; moves: string[]; usage: number; teams: string; win: number | null; record: string}
export interface MetaBuilds {name: string; builds: MetaBuild[]; natures: {name: string; pct: number}[]; spreads: {sp: Partial<SP>; pct: number}[]}

/** Every "### Build N" section of a Pokémon's AI page: item, ability, moves, share of teams and tournament win rate. */
export function parseBuilds(md: string): MetaBuild[] {
  const out: MetaBuild[] = [];
  const re = /^###\s+Build \d+\b(.*)$/gm;
  const heads = [...md.matchAll(re)];
  heads.forEach((h, i) => {
    const start = h.index! + h[0].length;
    let end = i + 1 < heads.length ? heads[i + 1].index! : md.length;
    const next = md.slice(start, end).search(/^##\s/m); if (next >= 0) end = start + next;
    const sec = md.slice(start, end);
    const block = sec.match(/```[^\n]*\n([\s\S]*?)```/)?.[1] || '';
    const item = block.match(/@\s*(.+)/)?.[1].trim() || sec.match(/\*\*Item\*\*:\s*(.+)/)?.[1].trim() || '';
    const ability = block.match(/^Ability:\s*(.+)$/m)?.[1].trim() || sec.match(/\*\*Ability\*\*:\s*(.+)/)?.[1].trim() || '';
    let moves = [...block.matchAll(/^-\s*(.+)$/gm)].map(m => m[1].trim());
    if (!moves.length) moves = (sec.match(/\*\*Moves\*\*:\s*(.+)/)?.[1] || '').split(',').map(s => s.trim()).filter(Boolean);
    const pct = h[1].match(/\(([\d.]+)%\)/), teams = h[1].match(/\d+\s+of\s+\d+\s+teams/)?.[0] || '';
    const win = sec.match(/Win Rate\*{0,2}:?\*{0,2}\s*([\d.]+)%(?:\s*\(([\d]+-[\d]+)\))?/i);
    if (item || moves.length) out.push({item, ability, moves: moves.slice(0, 4), usage: pct ? +pct[1] : 0, teams,
      win: win ? +win[1] : null, record: win?.[2] || ''});
  });
  return out;
}

const SP_WORD: Record<string, StatID> = {hp: 'hp', atk: 'atk', def: 'def', spa: 'spa', spd: 'spd', spe: 'spe'};
const stripTags = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** The rows of one list on a Pokémon's web page (read as text): each row's words and its share. */
function htmlRows(html: string, id: string): {text: string; pct: number}[] {
  const at = html.indexOf(`id="${id}"`);
  if (at < 0) return [];
  // The list ends where its card does: stop at the next section heading.
  let seg = html.slice(at, at + 60000); const h = seg.search(/<h[23][\s>]/); if (h > 0) seg = seg.slice(0, h);
  const out: {text: string; pct: number}[] = [];
  for (const r of seg.split(/<div class="pokedex-move-entry-new/).slice(1)) {
    const t = stripTags('<' + r).replace(/^[^>]*>/, '').trim();
    const m = t.match(/^(.*?)\s*([\d.]+)%$/);
    if (m) out.push({text: m[1].trim(), pct: +m[2]});
  }
  return out;
}
export function parseNatures(html: string) {
  return htmlRows(html, 'dex_natures_wrapper').filter(r => /^[A-Z][a-z]+$/.test(r.text)).map(r => ({name: r.text, pct: r.pct}));
}
export function parseSpreads(html: string) {
  return htmlRows(html, 'dex_spreads_wrapper').map(r => {
    const sp: Partial<SP> = {};
    for (const part of r.text.split('/')) {
      const m = part.trim().match(/^(\d+)\s+([A-Za-z]+)$/); const k = m && SP_WORD[m[2].toLowerCase()];
      if (k) sp[k] = Math.min(32, +m![1]);
    }
    return {sp, pct: r.pct};
  }).filter(r => Object.keys(r.sp).length);
}

/** The name Pikalytics files a Pokémon under: Megas under their base form. */
export function pikaName(species: string) {
  const s = getSpecies(species) as any;
  if (!s) return species;
  return /-Mega(-[XYZ])?$/.test(s.name) && s.baseSpecies ? s.baseSpecies : s.name;
}

const buildCache = new Map<string, Promise<MetaBuilds | null>>();
/** One Pokémon's builds (AI page) with natures and spreads (web page), kept until the app closes. Null when it can't be loaded. */
export function fetchBuilds(species: string): Promise<MetaBuilds | null> {
  const get = window.kurtMeta?.fetch;
  if (!get) return Promise.resolve(null);
  const name = pikaName(species);
  const hit = buildCache.get(name); if (hit) return hit;
  const p = (async () => {
    try {
      const [md, html] = await Promise.all([get(BASE + META_FORMAT + '/' + encodeURIComponent(name)),
        get('https://www.pikalytics.com/pokedex/' + META_FORMAT + '/' + encodeURIComponent(name)).catch(() => '')]);
      const builds = parseBuilds(md);
      let spreads = parseSpreads(html), natures = parseNatures(html);
      // Without the web page, fall back to the AI page's single "Top on ladder" nature and spread.
      if (!spreads.length || !natures.length) {
        const top = parseMon(md, name);
        if (top && !spreads.length && Object.keys(top.sp).length) spreads = [{sp: top.sp, pct: 0}];
        if (top && !natures.length && top.nature !== 'Hardy') natures = [{name: top.nature, pct: 0}];
      }
      if (!builds.length && !spreads.length) return null;
      return {name, builds, natures, spreads};
    } catch { return null; }
  })();
  buildCache.set(name, p);
  p.then(r => { if (!r) buildCache.delete(name); });
  return p;
}

// ---- Common spreads: which of the grid's 8 HP x Def/SpD columns players actually use ----
/** A spread whose bulk is more than this far (as a fraction) from its nearest column gets an exact column of its own. */
export const ODD = 0.05;
export interface SpreadUsage {
  /** For Def (physical hits) and SpD (special hits): each grid column's estimated share of players, in %. */
  def: Record<string, number>; spd: Record<string, number>;
  /** Level 50 Speed stats (no item, field or stages), most used first, with their share of players in %. */
  spe: [number, number][];
  /** The 3 most used spreads whose bulk sits well between columns, with the most used nature, for exact columns. */
  odd: {rank: number; sp: Partial<SP>; nature: string; pct: number}[];
}
const COLS = [0, 32].flatMap(hp => [[0, false], [0, true], [32, false], [32, true]].map(([v, plus]) => ({hp, v: v as number, plus: plus as boolean,
  label: `${hp}/${v}${plus ? '+' : ''}`})));
/** Each spread goes to the column with the closest bulk: real HP x real Def (or SpD), nature included (x1.1 boosting,
 *  x0.9 lowering). Pikalytics lists natures and spreads separately, so every spread is weighed against every nature:
 *  share = spread share x nature share. */
export function spreadUsage(b: Pick<MetaBuilds, 'natures' | 'spreads'>, species: string): SpreadUsage | null {
  const s = getSpecies(species);
  const nt = b.natures.reduce((t, n) => t + n.pct, 0), st = b.spreads.reduce((t, x) => t + x.pct, 0);
  if (!s || !nt || !st) return null;
  const base = s.baseStats;
  const out: SpreadUsage = {def: {}, spd: {}, spe: [], odd: []};
  const bulk = (stat: 'def' | 'spd', sp: Partial<SP>, nature: string) => statValue(base.hp, 'hp', sp.hp || 0, nature) * statValue(base[stat], stat, sp[stat] || 0, nature);
  const nearest = (stat: 'def' | 'spd', v: number) => {
    let best = COLS[0], bd = Infinity;
    for (const c of COLS) {
      const cb = bulk(stat, {hp: c.hp, [stat]: c.v}, c.plus ? (stat === 'def' ? 'Bold' : 'Calm') : 'Hardy');
      const d = Math.abs(Math.log(v / cb));
      if (d < bd) { bd = d; best = c; }
    }
    return {label: best.label, off: Math.exp(bd) - 1};
  };
  for (const stat of ['def', 'spd'] as const) for (const x of b.spreads) for (const n of b.natures) {
    const k = nearest(stat, bulk(stat, x.sp, n.name)).label;
    out[stat][k] = (out[stat][k] || 0) + (x.pct / st) * (n.pct / nt) * 100;
  }
  const spe: Record<number, number> = {};
  for (const x of b.spreads) for (const n of b.natures) {
    const v = statValue(base.spe, 'spe', x.sp.spe || 0, n.name);
    spe[v] = (spe[v] || 0) + (x.pct / st) * (n.pct / nt) * 100;
  }
  out.spe = Object.entries(spe).map(([v, p]) => [+v, p] as [number, number]).sort((a, c) => c[1] - a[1]);
  const topNature = [...b.natures].sort((x, y) => y.pct - x.pct)[0]?.name || 'Hardy';
  [...b.spreads].sort((x, y) => y.pct - x.pct).slice(0, 3).forEach((x, i) => {
    if ((['def', 'spd'] as const).some(stat => nearest(stat, bulk(stat, x.sp, topNature)).off > ODD))
      out.odd.push({rank: i + 1, sp: x.sp, nature: topNature, pct: x.pct / st * 100});
  });
  return out;
}
/** The top n columns, most used first. */
export const topColumns = (m: Record<string, number>, n = 3) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).filter(e => e[1] >= 1);
const NATURE_EFFECT: Record<string, [string, string]> = {
  Lonely: ['atk', 'def'], Brave: ['atk', 'spe'], Adamant: ['atk', 'spa'], Naughty: ['atk', 'spd'],
  Bold: ['def', 'atk'], Relaxed: ['def', 'spe'], Impish: ['def', 'spa'], Lax: ['def', 'spd'],
  Timid: ['spe', 'atk'], Hasty: ['spe', 'def'], Jolly: ['spe', 'spa'], Naive: ['spe', 'spd'],
  Modest: ['spa', 'atk'], Mild: ['spa', 'def'], Quiet: ['spa', 'spe'], Rash: ['spa', 'spd'],
  Calm: ['spd', 'atk'], Gentle: ['spd', 'def'], Sassy: ['spd', 'spe'], Careful: ['spd', 'spa'],
};
