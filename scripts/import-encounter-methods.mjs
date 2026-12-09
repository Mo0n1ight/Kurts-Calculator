// How each wild Pokémon is found in the official games, for the Nuzlocke page's method icons (grass, surfing, fishing,
// gifts...): src/nuzmethods/<version group>.json = {location id: {species: [[how, min level, max level, rate %]]}}.
// Source: PokeAPI's CSV data (github.com/PokeAPI/pokeapi, data/v2/csv). Pass a folder to read the CSVs from disk.
// Rates: each species' share of its method's slots in one area under one set of conditions (time of day, swarm...),
// the highest over the location's areas, the conditions and the group's versions.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
const base = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const dir = process.argv[2];
const csv = async f => {
  const text = dir ? readFileSync(`${dir}/${f}`, 'utf8') : await (await fetch(base + f)).text();
  const [head, ...rows] = text.trim().split('\n').map(l => l.replace(/\r$/, '').split(','));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const [enc, slots, methods, versions, groups, areas, names, pokemon, condMap, condVals] = await Promise.all(
  ['encounters.csv', 'encounter_slots.csv', 'encounter_methods.csv', 'versions.csv', 'version_groups.csv', 'location_areas.csv',
    'location_names.csv', 'pokemon.csv', 'encounter_condition_value_map.csv', 'encounter_condition_values.csv'].map(csv));
const HOW = {
  walk: 'walking', 'dark-grass': 'walking', 'grass-spots': 'walking', 'cave-spots': 'walking', 'bridge-spots': 'walking', 'rough-terrain': 'walking',
  'yellow-flowers': 'walking', 'purple-flowers': 'walking', 'red-flowers': 'walking', overworld: 'walking', 'overworld-flying': 'walking', 'overworld-dirt': 'walking',
  'overworld-special': 'walking', 'overworld-flying-special': 'walking', sos: 'walking', wanderer: 'walking', horde: 'horde',
  surf: 'surfing', 'surf-spots': 'surfing', 'overworld-water': 'surfing', 'overworld-water-special': 'surfing', 'wanderer-water': 'surfing', 'chase-water': 'surfing',
  'old-rod': 'old-rod', 'good-rod': 'good-rod', 'super-rod': 'super-rod', 'super-rod-spots': 'super-rod', 'feebas-tile-fishing': 'super-rod', 'bubbling-spots': 'super-rod', 'sos-from-bubbling-spot': 'super-rod',
  'rock-smash': 'rock', headbutt: 'headbutt', 'headbutt-low': 'headbutt', 'headbutt-normal': 'headbutt', 'headbutt-high': 'headbutt',
  gift: 'gift', 'gift-egg': 'egg', static: 'static', pokeflute: 'static', 'squirt-bottle': 'static', 'wailmer-pail': 'static', 'devon-scope': 'static', 'island-scan': 'static',
  seaweed: 'underwater', 'roaming-grass': 'roaming', 'roaming-water': 'roaming', 'npc-trade': 'trade', 'honey-tree': 'honey', 'berry-trees': 'honey', 'hidden-grotto': 'grotto',
  'trash-can-ambush': 'walking', 'rustling-bush-ambush': 'walking', 'ceiling-ambush': 'walking', 'ground-ambush': 'walking', 'sky-ambush': 'walking',
};
// Conditions that make a different way to meet a Pokémon: a swarm, the Poké Radar.
const SPECIAL = {'swarm-yes': 'swarm', 'radar-on': 'radar'};
const vgOf = Object.fromEntries(versions.map(v => [v.id, v.version_group_id]));
const vgName = Object.fromEntries(groups.map(g => [g.id, g.identifier]));
const locOf = Object.fromEntries(areas.map(a => [a.id, a.location_id]));
const locName = {}; for (const n of names) if (n.local_language_id === '9') locName[n.location_id] = n.name;
const slotOf = Object.fromEntries(slots.map(s => [s.id, s]));
const methodOf = Object.fromEntries(methods.map(m => [m.id, m.identifier]));
const monName = Object.fromEntries(pokemon.map(p => [p.id, p.identifier]));
const condName = Object.fromEntries(condVals.map(c => [c.id, c.identifier]));
const conds = {}; for (const c of condMap) (conds[c.encounter_id] ||= []).push(condName[c.encounter_condition_value_id]);
const tid = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// rate[vg][loc][species][how][version|area|conditions] = summed slot rarity
const rate = {}, lv = {};
for (const e of enc) {
  const slot = slotOf[e.encounter_slot_id]; if (!slot) continue;
  let how = HOW[methodOf[slot.encounter_method_id]]; if (!how) continue;
  const c = (conds[e.id] || []).sort();
  const sp = c.map(x => SPECIAL[x]).find(Boolean); if (sp) how = sp;
  const vg = vgName[vgOf[e.version_id]], loc = locName[locOf[e.location_area_id]]; if (!vg || !loc) continue;
  const mon = monName[e.pokemon_id]; if (!mon) continue;
  const L = tid(loc);
  const k = `${e.version_id}|${e.location_area_id}|${c.join('+')}`;
  const r = (((rate[vg] ||= {})[L] ||= {})[mon] ||= {})[how] ||= {};
  r[k] = (r[k] || 0) + (+slot.rarity || 0);
  const l = (((lv[vg] ||= {})[L] ||= {})[mon] ||= {})[how] ||= [999, 0];
  l[0] = Math.min(l[0], +e.min_level); l[1] = Math.max(l[1], +e.max_level);
}
mkdirSync(new URL('../src/nuzmethods/', import.meta.url), {recursive: true});
const SKIP = new Set(['colosseum', 'xd', 'blue-japan', 'red-green-japan', 'pokemon-channel', 'legends-arceus']);
for (const [vg, locs] of Object.entries(rate)) {
  if (SKIP.has(vg)) continue;
  const out = {};
  for (const [L, mons] of Object.entries(locs)) for (const [mon, hows] of Object.entries(mons)) for (const [how, ks] of Object.entries(hows)) {
    const pct = Math.min(100, Math.max(...Object.values(ks))), [lo, hi] = lv[vg][L][mon][how];
    ((out[L] ||= {})[mon] ||= []).push([how, lo, hi, ['gift', 'egg', 'static', 'trade', 'roaming'].includes(how) ? 0 : pct]);
  }
  writeFileSync(new URL(`../src/nuzmethods/${vg}.json`, import.meta.url), JSON.stringify(out));
  console.log(vg, Object.keys(out).length, 'locations');
}
