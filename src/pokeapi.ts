// PokeAPI lookups for sprites, learnsets, accuracy and move descriptions. Cached in localStorage.
import {useEffect, useState} from 'react';
import {getSpecies, MOVE_NAMES, ABILITY_NAMES} from './engine';

const API = 'https://pokeapi.co/api/v2';
const CACHE_KEY = 'pokeapi-cache-v2';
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
export interface MoveInfo { accuracy: number | null; pp: number | null; desc: string }

async function fetchPokemonRaw(name: string): Promise<any> {
  try { return await getJSON(`${API}/pokemon/${name}`); } catch {
    const sp = await getJSON(`${API}/pokemon-species/${name.split('-')[0]}`);
    return getJSON(sp.varieties.find((v: any) => v.is_default).pokemon.url);
  }
}

const CHAMP_MOVE_IDS = new Map(MOVE_NAMES.map(n => [id(n), n]));
const ABILITY_IDS = new Map(ABILITY_NAMES.map(n => [id(n), n]));

export function fetchPokemon(species: string): Promise<PokeInfo> {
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
    const legal = [...new Set(moveNames.map(n => CHAMP_MOVE_IDS.get(id(n))).filter(Boolean) as string[])].sort();
    const abilities = (raw.abilities || []).map((a: any) => ABILITY_IDS.get(id(a.ability.name))).filter(Boolean) as string[];
    const info: PokeInfo = {sprite: raw.sprites?.other?.home?.front_default || raw.sprites?.front_default || '', moves: legal, abilities};
    cache[key] = info; save();
    return info;
  })();
  inflight.set(key, p);
  p.catch(() => inflight.delete(key));
  return p;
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

export function usePokemon(species: string) {
  const [info, setInfo] = useState<PokeInfo | null>(cache[`p:${species}`] || null);
  useEffect(() => {
    let live = true;
    setInfo(cache[`p:${species}`] || null);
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
