// PokeAPI lookups for sprites, learnsets, accuracy and move descriptions. Cached in localStorage.
import SPRITE_IDS from './data/spriteids.json';
import {useEffect, useState} from 'react';
import {getSpecies, MOVE_NAMES, ABILITY_NAMES, MODE, gen} from './engine';

const API = 'https://pokeapi.co/api/v2';
const CACHE_KEY = 'pokeapi-cache-v3';
try { localStorage.removeItem('pokeapi-cache-v2'); } catch { /* ignore */ }
type Cache = Record<string, any>;
let cache: Cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { cache = {}; }
let saveTimer: any;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* full */ } }, 500);
}
const inflight = new Map<string, Promise<any>>();

const slug = (s: string) => s.toLowerCase().replace(/♀/g, '-f').replace(/♂/g, '-m').replace(/['’.:%]/g, '').replace(/\s+/g, '-');
const id = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Smogon names that don't match PokeAPI's pokemon endpoint names.
const FORM_FIX: Record<string, string> = {
  'basculegion': 'basculegion-male', 'basculegion-f': 'basculegion-female', 'indeedee': 'indeedee-male', 'indeedee-f': 'indeedee-female',
  'meowstic': 'meowstic-male', 'meowstic-f': 'meowstic-female', 'maushold': 'maushold-family-of-three', 'maushold-four': 'maushold-family-of-four',
  'tauros-paldea-combat': 'tauros-paldea-combat-breed', 'tauros-paldea-blaze': 'tauros-paldea-blaze-breed', 'tauros-paldea-aqua': 'tauros-paldea-aqua-breed',
  'aegislash': 'aegislash-shield', 'aegislash-both': 'aegislash-shield', 'mimikyu': 'mimikyu-disguised', 'mimikyu-busted': 'mimikyu-busted',
  'lycanroc': 'lycanroc-midday', 'toxtricity': 'toxtricity-amped', 'toxtricity-low-key': 'toxtricity-low-key', 'morpeko': 'morpeko-full-belly',
  'palafin': 'palafin-zero', 'tatsugiri': 'tatsugiri-curly', 'greninja-bond': 'greninja-battle-bond', 'gourgeist': 'gourgeist-average', 'kommo-o': 'kommo-o', 'floette-eternal': 'floette-eternal',
  'squawkabilly': 'squawkabilly-green-plumage', 'squawkabilly-blue': 'squawkabilly-blue-plumage', 'squawkabilly-white': 'squawkabilly-white-plumage',
  'squawkabilly-yellow': 'squawkabilly-yellow-plumage', 'polteageist-antique': 'polteageist', 'sinistcha-masterpiece': 'sinistcha',
  'vivillon-fancy': 'vivillon', 'vivillon-pokeball': 'vivillon', 'eiscue': 'eiscue-ice', 'oricorio': 'oricorio-baile', 'wormadam': 'wormadam-plant',
};

async function getJSON(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}

export interface PokeInfo { sprite: string; moves: string[]; abilities: string[] }
interface RawInfo { sprite: string; moves: string[]; abilities: [string, boolean][] }
export interface MoveInfo { accuracy: number | null; pp: number | null; desc: string }
export interface AbilityInfo { desc: string; effect: string }

async function fetchPokemonRaw(name: string): Promise<any> {
  try { return await getJSON(`${API}/pokemon/${name}`); } catch {
    const sp = await getJSON(`${API}/pokemon-species/${name.split('-')[0]}`);
    return getJSON(sp.varieties.find((v: any) => v.is_default).pokemon.url);
  }
}

// Name lookups for the active game (rebuilt when the game changes).
let idsFor: any = null, moveIds = new Map<string, string>(), abilityIds = new Map<string, string>();
function lookups() {
  if (idsFor !== gen) { idsFor = gen; moveIds = new Map(MOVE_NAMES.map(n => [id(n), n])); abilityIds = new Map(ABILITY_NAMES.map(n => [id(n), n])); }
}
/** Learnable moves and legal abilities in the active game. */
function present(raw: RawInfo, species: string): PokeInfo {
  lookups();
  const moves = [...new Set(raw.moves.map(n => moveIds.get(id(n))).filter(Boolean) as string[])].sort();
  const packAb: string[] | undefined = (getSpecies(species) as any)?.packAbilities;
  const abilities = packAb || raw.abilities.filter(([, hidden]) => MODE === 'champions' || !hidden || gen.num >= 5)
    .map(([n]) => abilityIds.get(id(n))).filter(Boolean) as string[];
  return {sprite: raw.sprite, moves, abilities};
}

export function fetchPokemon(species: string): Promise<PokeInfo> {
  return fetchRaw(species).then(r => present(r, species));
}
function fetchRaw(species: string): Promise<RawInfo> {
  const key = `p:${species}`;
  if (cache[key]) return Promise.resolve(cache[key]);
  if (inflight.has(key)) return inflight.get(key)!;
  const p = (async () => {
    const s = slug(species);
    const raw = await fetchPokemonRaw(FORM_FIX[s] || s);
    let moveNames: string[] = raw.moves.map((m: any) => m.move.name);
    // Megas and some forms have no learnset of their own: use the base form's.
    const base = getSpecies(species)?.baseSpecies;
    if (moveNames.length === 0 || base) {
      const b = slug(base || species.split('-')[0]);
      try { moveNames = moveNames.concat((await fetchPokemonRaw(FORM_FIX[b] || b)).moves.map((m: any) => m.move.name)); } catch { /* ignore */ }
    }
    const info: RawInfo = {sprite: raw.sprites?.other?.home?.front_default || raw.sprites?.front_default || '', moves: [...new Set(moveNames)],
      abilities: (raw.abilities || []).map((a: any) => [a.ability.name, !!a.is_hidden])};
    cache[key] = info; save();
    return info;
  })();
  inflight.set(key, p);
  p.catch(() => inflight.delete(key));
  return p;
}

/** An ability's in-game text and PokeAPI's short effect, cached like moves. */
export function fetchAbility(name: string): Promise<AbilityInfo> {
  const key = `a:${name}`;
  if (cache[key]) return Promise.resolve(cache[key]);
  if (inflight.has(key)) return inflight.get(key)!;
  const p = (async () => {
    const raw = await getJSON(`${API}/ability/${slug(name)}`);
    const en = (arr: any[]) => arr?.filter((x: any) => x.language.name === 'en') || [];
    const flavor = en(raw.flavor_text_entries).pop()?.flavor_text?.replace(/\s+/g, ' ') || '';
    const effect = en(raw.effect_entries)[0]?.short_effect?.replace(/\s+/g, ' ') || '';
    const info: AbilityInfo = {desc: flavor, effect: effect !== flavor ? effect : ''};
    cache[key] = info; save();
    return info;
  })();
  inflight.set(key, p);
  p.catch(() => inflight.delete(key));
  return p;
}
export function useAbilityInfo(ability: string) {
  const [info, setInfo] = useState<AbilityInfo | null>(cache[`a:${ability}`] || null);
  useEffect(() => {
    let live = true;
    setInfo(cache[`a:${ability}`] || null);
    if (ability) fetchAbility(ability).then(i => live && setInfo(i)).catch(() => live && setInfo(null));
    return () => { live = false; };
  }, [ability]);
  return info;
}

export function fetchMove(name: string): Promise<MoveInfo> {
  const key = `m:${name}`;
  if (cache[key]) return Promise.resolve(cache[key]);
  if (inflight.has(key)) return inflight.get(key)!;
  const p = (async () => {
    const raw = await getJSON(`${API}/move/${slug(name)}`);
    const en = (arr: any[]) => arr?.filter((x: any) => x.language.name === 'en') || [];
    const flavor = en(raw.flavor_text_entries).pop()?.flavor_text?.replace(/\s+/g, ' ');
    const effect = en(raw.effect_entries)[0]?.short_effect?.replace(/\$effect_chance/g, String(raw.effect_chance ?? ''));
    const info: MoveInfo = {accuracy: raw.accuracy, pp: raw.pp, desc: flavor || effect || ''};
    cache[key] = info; save();
    return info;
  })();
  inflight.set(key, p);
  p.catch(() => inflight.delete(key));
  return p;
}

/** Default trainer moveset: the last four level-up moves learned at or below `level` in a version group. */
export async function defaultMoves(species: string, level: number, versionGroup: string): Promise<string[]> {
  const key = `lu:${versionGroup}:${species}`;
  let list: [number, string][] = cache[key];
  if (!list) {
    const s = slug(species);
    const raw = await fetchPokemonRaw(FORM_FIX[s] || s);
    list = [];
    for (const m of raw.moves) for (const d of m.version_group_details)
      if (d.version_group.name === versionGroup && d.move_learn_method.name === 'level-up') list.push([d.level_learned_at, m.move.name]);
    list.sort((a, b) => a[0] - b[0]);
    cache[key] = list; save();
  }
  lookups();
  const out: string[] = [];
  for (const [lv, n] of list) {
    const name = moveIds.get(id(n));
    if (lv > level || !name) continue;
    const at = out.indexOf(name); if (at >= 0) out.splice(at, 1);
    out.push(name);
  }
  return out.slice(-4);
}

const cachedInfo = (species: string) => (cache[`p:${species}`] ? present(cache[`p:${species}`], species) : null);
export function usePokemon(species: string) {
  const [info, setInfo] = useState<PokeInfo | null>(() => cachedInfo(species));
  useEffect(() => {
    let live = true;
    setInfo(cachedInfo(species));
    if (species && getSpecies(species)) fetchPokemon(species).then(i => live && setInfo(i)).catch(() => live && setInfo(null));
    return () => { live = false; };
  }, [species]);
  return info;
}

export function useMoveInfo(move: string) {
  const [info, setInfo] = useState<MoveInfo | null>(cache[`m:${move}`] || null);
  useEffect(() => {
    let live = true;
    setInfo(cache[`m:${move}`] || null);
    if (move) fetchMove(move).then(i => live && setInfo(i)).catch(() => live && setInfo(null));
    return () => { live = false; };
  }, [move]);
  return info;
}

// PokeAPI's HOME renders sit at different spots and sizes in their 512px canvas (Greninja low, Maushold wide).
// Trim each to its visible pixels and re-center it in a square, so every sprite fills its slot the same way.
const trimmed = new Map<string, string>();
const trimming = new Map<string, Promise<string>>();
function trimSprite(url: string): Promise<string> {
  if (trimmed.has(url)) return Promise.resolve(trimmed.get(url)!);
  if (trimming.has(url)) return trimming.get(url)!;
  const p = new Promise<string>(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d', {willReadFrequently: true})!; g.drawImage(img, 0, 0);
        const a = g.getImageData(0, 0, w, h).data;
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 < 0) { resolve(url); return; }
        const side = Math.max(x1 - x0 + 1, y1 - y0 + 1) * 1.04, out = 128;
        const o = document.createElement('canvas'); o.width = out; o.height = out;
        const k = out / side, cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
        o.getContext('2d')!.drawImage(img, out / 2 - cx * k, out / 2 - cy * k, w * k, h * k);
        resolve(o.toDataURL('image/png'));
      } catch { resolve(url); } // canvas blocked: fall back to the original
    };
    img.onerror = () => resolve(url);
    img.src = url;
  }).then(r => { trimmed.set(url, r); trimming.delete(url); return r; });
  trimming.set(url, p);
  return p;
}

// PokeAPI ids by name, so most sprites load straight from the sprite repository without an API lookup first.
const SPRITE_ID = SPRITE_IDS as Record<string, number>;
const HOME = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/';
const directSprite = (species: string) => {
  const t = species.toLowerCase().replace(/[^a-z0-9]/g, '');
  const n = SPRITE_ID[t] ?? (getSpecies(species) ? undefined : SPRITE_ID[species.toLowerCase().split('-')[0].replace(/[^a-z0-9]/g, '')]);
  return n ? `${HOME}${n}.png` : '';
};

/** Sprite URL for a Pokémon, trimmed and centered. Empty until ready. */
export function useSprite(species: string) {
  const direct = species ? directSprite(species) : '';
  const info = usePokemon(direct ? '' : species);
  const url = direct || info?.sprite || '';
  const [src, setSrc] = useState(trimmed.get(url) || '');
  useEffect(() => {
    let live = true;
    setSrc(trimmed.get(url) || '');
    if (url) trimSprite(url).then(s => live && setSrc(s));
    return () => { live = false; };
  }, [url]);
  return src;
}
