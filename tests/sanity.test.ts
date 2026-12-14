// Sanity checks run before every build. They catch engine API breaks and missing data,
// not balance changes (those are expected when Champions patches).
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {calculate, Generations, Pokemon, Move, Field} from '../vendor/smogon-calc/entry';
const source = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vendor', 'smogon-calc', 'SOURCE.json'), 'utf8'));
const gen = Generations.get(0 as any);
let n = 0;
const ok = (c: unknown, m: string) => { assert.ok(c, m); n++; };

// Stat formula (Champions, level 50): HP = base + SP + 75
ok(new Pokemon(gen, 'Basculegion', {evs: {hp: 32}}).maxHP() === 227, 'Basculegion 32 HP SP should be 227 HP');
ok(new Pokemon(gen, 'Vivillon', {evs: {hp: 0}}).maxHP() === 155, 'Vivillon 0 HP SP should be 155 HP');

// Every sample set loads and every damaging move calculates.
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'samples.ts'), 'utf8');
const sets = [...src.matchAll(/\['([^']+)', '(\w+)', '[^']*', '[^']*', \{[^}]*\}, \[([^\]]*)\]\]/g)]
  .map(m => ({species: m[1], nature: m[2], moves: [...m[3].matchAll(/'([^']+)'/g)].map(x => x[1])}));
ok(sets.length === 20, `expected 20 sample sets, found ${sets.length}`);
const target = new Pokemon(gen, 'Kingambit', {nature: 'Hardy'});
for (const s of sets) {
  ok(gen.species.get(s.species.toLowerCase().replace(/[^a-z0-9]/g, '') as any), `species missing: ${s.species}`);
  const p = new Pokemon(gen, s.species, {nature: s.nature});
  for (const m of s.moves) {
    const mv = new Move(gen, m);
    ok(mv.type, `move missing: ${m}`);
    if (mv.category === 'Status') continue;
    const r = calculate(gen, p, target, mv, new Field({gameType: 'Doubles'}));
    ok(Array.isArray(r.range()) && r.range().length === 2, `calc failed: ${s.species} ${m}`);
  }
}
// Classic games: every bundled data pack loads, and every trainer's Pokémon and moves resolve and calculate.
import('../src/engine').then(E => {
  ok(E.classicStat(130, 'atk', 100, 252, 31, 'Adamant') === 394, 'classic stat formula: Garchomp Adamant 252 Atk = 394');
  ok(E.classicStat(108, 'hp', 100, 0, 31, 'Hardy') === 357, 'classic HP formula: Garchomp 0 HP = 357');
  const dir = path.join(__dirname, '..', 'src', 'packs');
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  let mons = 0;
  for (const info of index) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, info.id + '.json'), 'utf8'));
    E.setGame(pack);
    const sp = (a: number[]) => ({hp: a[0], atk: a[1], def: a[2], spa: a[3], spd: a[4], spe: a[5]});
    const set = (m: any) => ({...E.emptySet(), species: m.s, nature: m.n, ability: m.a, item: m.it, moves: m.m, level: m.l, evs: sp(m.ev), ivs: sp(m.iv)});
    const target = set(pack.trainers[pack.trainers.length - 1].mons[0]);
    for (const t of pack.trainers) for (const m of t.mons) {
      mons++;
      ok(E.getSpecies(m.s), `${info.id}: species missing: ${m.s} (${t.name})`);
      for (const mv of m.m) {
        ok(E.getMove(mv)?.type, `${info.id}: move missing or untyped: ${mv} (${t.name})`);
        E.calcMoveVsDefender(set(m), target, mv, E.defaultField(), E.defenderProfiles(target));
      }
    }
  }
  // Official generations (from Smogon's data): every one listed loads and calculates.
  ok(E.OFFICIAL_GENS.length >= 9, `expected Gens 1-9, found ${E.OFFICIAL_GENS.join(',')}`);
  for (const g of E.OFFICIAL_GENS) {
    E.setGame(g);
    const a = {...E.emptySet(), species: E.SPECIES_NAMES[0], level: 50, moves: ['Tackle']};
    ok(E.SPECIES_NAMES.length > 100 && E.calcMoveVsDefender(a, a, 'Tackle', E.defaultField(), E.defenderProfiles(a)), `gen ${g} official data`);
  }
  E.setGame(null);
  // KO counts with defender items: Leftovers must match Smogon's own end-of-turn KO chance.
  const mk = (species: string, item: string): any => ({...E.emptySet(), species, item, ability: '', moves: ['', '', '', '']});
  const lefties = mk('Toxapex', 'Leftovers'), chomp = {...mk('Garchomp', ''), moves: ['Earthquake', 'Dragon Claw', '', '']};
  const rl = E.calcMoveVsDefender(chomp, lefties, 'Earthquake', E.defaultField(), E.bulkProfiles(lefties))!;
  ok(rl.itemNote === 'Leftovers counted' && rl.desc.includes('97.2% chance to 3HKO'), `Leftovers KO: ${rl.desc}`);
  const haban = mk('Hydreigon', 'Haban Berry');
  const rh = E.calcMoveVsDefender(chomp, haban, 'Dragon Claw', E.defaultField(), E.bulkProfiles(haban))!;
  ok(rh.hits[0].ko?.n === 2 && rh.hits[0].min === 63 && rh.hits[0].later?.min === 126, `Haban Berry only softens the first hit: ${JSON.stringify(rh.hits[0])}`);
  // Weather: sand chips 1/16 at the end of each turn (not Rock/Ground/Steel), sand raises Rock types' SpD and snow Ice types' Def by 50%.
  const sand = {...E.defaultField(), weather: 'Sand'}, snow = {...E.defaultField(), weather: 'Snow'};
  const pexNo = mk('Toxapex', ''), kos = (r: any) => r.hits.map((h: any) => `${h.ko.n}:${h.ko.p.toFixed(6)}`).join(' ');
  const rNo = E.calcMoveVsDefender(chomp, pexNo, 'Earthquake', E.defaultField(), E.bulkProfiles(pexNo))!;
  const rSandNo = E.calcMoveVsDefender(chomp, pexNo, 'Earthquake', sand, E.bulkProfiles(pexNo))!;
  ok(rSandNo.itemNote === 'sandstorm chip counted' && rSandNo.hits[4].ko!.n === 2 && rSandNo.hits[4].ko!.p > rNo.hits[4].ko!.p + 0.3, `sand chip speeds up the KO: ${kos(rSandNo)} vs ${kos(rNo)}`);
  const rSandLefties = E.calcMoveVsDefender(chomp, lefties, 'Earthquake', sand, E.bulkProfiles(lefties))!;
  // Sand hits before Leftovers heals, so a Pokémon left at 1/16 or less falls at the end of that turn: between no chip and chip alone.
  const between = rSandLefties.hits.every((h: any, k: number) => h.ko.n === rSandNo.hits[k].ko!.n || h.ko.n === rNo.hits[k].ko!.n);
  ok(rSandLefties.itemNote === 'Leftovers + sandstorm chip counted' && between && rSandLefties.hits[4].ko!.p > rNo.hits[4].ko!.p && rSandLefties.hits[4].ko!.p < rSandNo.hits[4].ko!.p, `sand then Leftovers: ${kos(rSandLefties)} vs ${kos(rNo)}`);
  ok(!E.calcMoveVsDefender(chomp, mk('Garchomp', ''), 'Dragon Claw', sand, E.bulkProfiles(mk('Garchomp', '')))!.itemNote, 'Ground types take no sand chip');
  const ttar = mk('Tyranitar', ''), lando = {...mk('Hydreigon', ''), moves: ['Dark Pulse', 'Iron Head', '', '']};
  const spHit = (f: any) => E.calcMoveVsDefender(lando, ttar, 'Dark Pulse', f, E.bulkProfiles(ttar))!.hits[0].max;
  ok(spHit(sand) < 0.7 * spHit(E.defaultField()), `sand raises Tyranitar's SpD: ${spHit(sand)} vs ${spHit(E.defaultField())}`);
  const aboma = mk('Abomasnow', ''), phHit = (f: any) => E.calcMoveVsDefender(lando, aboma, 'Iron Head', f, E.bulkProfiles(aboma))!.hits[0].max;
  ok(phHit(snow) < 0.7 * phHit(E.defaultField()), `snow raises Abomasnow's Def: ${phHit(snow)} vs ${phHit(E.defaultField())}`);
  ok(!E.calcMoveVsDefender(chomp, pexNo, 'Earthquake', snow, E.bulkProfiles(pexNo))!.itemNote, 'snow does no chip in Champions');
  // Grassy Terrain heals grounded Pokémon 1/16 a turn: same as Leftovers for KO counts, and stacks with it.
  const grassy = {...E.defaultField(), terrain: 'Grassy'};
  const rG = E.calcMoveVsDefender(chomp, pexNo, 'Dragon Claw', grassy, E.bulkProfiles(pexNo))!, rL = E.calcMoveVsDefender(chomp, lefties, 'Dragon Claw', E.defaultField(), E.bulkProfiles(lefties))!;
  ok(rG.itemNote === 'Grassy Terrain heal counted' && kos(rG) === kos(rL), `Grassy Terrain heal = Leftovers: ${kos(rG)} vs ${kos(rL)}`);
  const rGL = E.calcMoveVsDefender(chomp, lefties, 'Dragon Claw', grassy, E.bulkProfiles(lefties))!;
  ok(rGL.itemNote === 'Leftovers + Grassy Terrain counted' && rGL.hits.some((h: any, k: number) => h.ko.n > rL.hits[k].ko!.n || h.ko.p < rL.hits[k].ko!.p), `terrain and Leftovers stack: ${kos(rGL)}`);
  const hydra = {...mk('Hydreigon', ''), ability: 'Levitate'};
  ok(!E.calcMoveVsDefender(chomp, hydra, 'Dragon Claw', grassy, E.bulkProfiles(hydra))!.itemNote, 'Levitate: no Grassy Terrain heal');
  // Eelevate (Mega Eelektross) floats like Levitate: Ground immune on the card's type chart.
  ok(E.weaknessLists({...mk('Eelektross-Mega', ''), ability: 'Eelevate'}).immune.includes('Ground'), 'Eelevate is immune to Ground');
  // Ability immunities in Champions: each of these moves does nothing (hidden from the grid), and the card chart agrees.
  for (const [d, ab, a, mv, t] of [['Heatran', 'Flash Fire', 'Charizard', 'Flamethrower', 'Fire'], ['Kommo-o', 'Bulletproof', 'Gholdengo', 'Shadow Ball', ''],
    ['Mr. Mime', 'Soundproof', 'Sylveon', 'Hyper Voice', ''], ['Orthworm', 'Earth Eater', 'Garchomp', 'Earthquake', 'Ground'], ['Goodra', 'Sap Sipper', 'Venusaur', 'Energy Ball', 'Grass'],
    ['Rhyperior', 'Lightning Rod', 'Archaludon', 'Thunderbolt', 'Electric'], ['Vaporeon', 'Water Absorb', 'Pelipper', 'Hydro Pump', 'Water'], ['Heliolisk', 'Dry Skin', 'Pelipper', 'Hydro Pump', 'Water'],
    ['Jolteon', 'Volt Absorb', 'Archaludon', 'Thunderbolt', 'Electric'], ['Eelektross-Mega', 'Eelevate', 'Garchomp', 'Earthquake', 'Ground']]) {
    const def = {...mk(d, ''), ability: ab}, r = E.calcMoveVsDefender({...mk(a, ''), moves: [mv, '', '', '']}, def, mv, E.defaultField(), E.bulkProfiles(def));
    ok(!r || r.immune, `${ab} blocks ${mv}`);
    if (t) ok(E.weaknessLists(def).immune.includes(t), `${ab}: card shows ${t} immunity`);
  }
  ok(E.weaknessLists({...mk('Araquanid', ''), ability: 'Water Bubble'}).resist.includes('Fire'), 'Water Bubble halves Fire on the card');
  // Type-changing abilities: the move lands as the new type, with the boost, and the grid shows that type.
  const tc = (att: string, ab: string, mv: string, def: string) => { const d = mk(def, ''); return E.calcMoveVsDefender({...mk(att, ''), ability: ab, moves: [mv, '', '', '']}, d, mv, E.defaultField(), E.bulkProfiles(d)); };
  ok(tc('Primarina', 'Liquid Voice', 'Hyper Voice', 'Gengar')?.type === 'Water', 'Liquid Voice: Hyper Voice is Water and hits Ghosts');
  ok(tc('Feraligatr-Mega', 'Dragonize', 'Body Slam', 'Gengar')?.type === 'Dragon', 'Dragonize: Body Slam is Dragon');
  ok(tc('Gardevoir-Mega', 'Pixilate', 'Hyper Voice', 'Hydreigon')!.hits[0].max > 3 * tc('Gardevoir-Mega', 'Trace', 'Hyper Voice', 'Hydreigon')!.hits[0].max, 'Pixilate: Fairy, boosted, super effective on Hydreigon');
  ok(E.landedMove({...mk('Primarina', ''), ability: 'Liquid Voice'}, 'Hyper Voice', null)?.type === 'Water', 'card: Liquid Voice Hyper Voice shows as Water');
  ok(E.landedMove({...mk('Meganium-Mega', ''), ability: 'Mega Sol'}, 'Weather Ball', null)?.bp === 100, 'card: Mega Sol Weather Ball is 100 power Fire');
  ok(E.landedMove({...mk('Garchomp', ''), ability: 'Rough Skin'}, 'Heavy Slam', null) === null, 'card: target-dependent power is left alone');
  // Card stat column: held items that multiply a stat.
  ok(E.itemStatMod(mk('Garchomp', 'Choice Scarf'), 'spe')?.[0] === 1.5 && E.itemStatMod(mk('Garchomp', 'Choice Band'), 'atk')?.[0] === 1.5
    && E.itemStatMod(mk('Hydreigon', 'Choice Specs'), 'spa')?.[0] === 1.5 && E.itemStatMod(mk('Heatran', 'Assault Vest'), 'spd')?.[0] === 1.5
    && !E.itemStatMod(mk('Garchomp', 'Choice Band'), 'spa') && !E.itemStatMod({...mk('Garchomp', 'Choice Scarf'), ability: 'Klutz'}, 'spe'), 'item stat multipliers on the card');
  // Battle-long power: Last Respects and Rage Fist gain 50 power a fainted ally / hit taken; Supreme Overlord 10% an ally.
  const dmg = (a: any, mv: string, f: any) => E.calcMoveVsDefender(a, lefties, mv, {...E.defaultField(), ...f}, E.bulkProfiles(lefties))!.hits[0].max;
  const bascu = {...mk('Basculegion', ''), moves: ['Last Respects', '', '', '']}, ape = {...mk('Annihilape', ''), moves: ['Rage Fist', '', '', '']};
  const kg = {...mk('Kingambit', ''), ability: 'Supreme Overlord', moves: ['Iron Head', '', '', '']};
  ok(dmg(bascu, 'Last Respects', {fainted: 2}) > 2.7 * dmg(bascu, 'Last Respects', {}), 'Last Respects with 2 fainted allies is 150 power');
  ok(dmg(ape, 'Rage Fist', {rageHits: 3}) > 3.6 * dmg(ape, 'Rage Fist', {}), 'Rage Fist after 3 hits is 200 power');
  ok(dmg(kg, 'Iron Head', {fainted: 3}) > 1.25 * dmg(kg, 'Iron Head', {}), 'Supreme Overlord with 3 fainted allies');
  // Stat stages live on each Pokémon: +2 Atk doubles, -1 Def on the target is x1.5; +1 Speed is x1.5.
  ok(dmg({...chomp, boosts: {atk: 2}}, 'Earthquake', {}) >= 1.9 * dmg(chomp, 'Earthquake', {}), '+2 Atk stage');
  const plain = E.calcMoveVsDefender(chomp, lefties, 'Earthquake', E.defaultField(), E.bulkProfiles(lefties))!.hits[0].max;
  const dropped = E.calcMoveVsDefender(chomp, {...lefties, boosts: {def: -1}}, 'Earthquake', E.defaultField(), E.bulkProfiles(lefties))!.hits[0].max;
  ok(dropped > 1.4 * plain, `-1 Def stage on the defender: ${plain} -> ${dropped}`);
  ok(E.battleSpeed({...mk('Garchomp', ''), boosts: {spe: 1}}, E.defaultField()) === Math.floor(E.battleSpeed(mk('Garchomp', ''), E.defaultField()) * 1.5), '+1 Speed stage');
  // Speed from the field: Swift Swim in rain x2, Tailwind x2 on its own side only, both together x4.
  const swamp = {...mk('Swampert-Mega', ''), ability: 'Swift Swim'};
  const s0 = E.battleSpeed(swamp, E.defaultField());
  ok(E.battleSpeed(swamp, {...E.defaultField(), weather: 'Rain'}) === s0 * 2, `Swift Swim in rain: ${s0}`);
  ok(E.battleSpeed(swamp, {...E.defaultField(), weather: 'Sun'}) === s0, 'Swift Swim does nothing in sun');
  ok(E.battleSpeed(swamp, {...E.defaultField(), tailwind: true}, 'atk') === s0 * 2 && E.battleSpeed(swamp, {...E.defaultField(), tailwind: true}, 'def') === s0, 'Tailwind is per side');
  ok(E.battleSpeed(swamp, {...E.defaultField(), weather: 'Rain', tailwindDef: true}, 'def') === s0 * 4, 'Swift Swim + Tailwind');
  // Unburden: Speed x2 once the item is gone (no item on the card).
  const hawlu = {...mk('Hawlucha', ''), ability: 'Unburden', item: 'Grassy Seed'};
  ok(E.battleSpeed({...hawlu, item: ''}, E.defaultField()) === E.battleSpeed(hawlu, E.defaultField()) * 2, 'Unburden doubles Speed without an item');
  // Champions: an ally's Steely Spirit powers up Steel moves x1.5 (and only Steel moves).
  const gambit = {...mk('Kingambit', ''), moves: ['Iron Head', 'Sucker Punch', '', '']};
  ok(dmg(gambit, 'Iron Head', {steelySpirit: true}) >= 1.45 * dmg(gambit, 'Iron Head', {}), 'Steely Spirit ally (Champions)');
  ok(dmg(gambit, 'Sucker Punch', {steelySpirit: true}) === dmg(gambit, 'Sucker Punch', {}), 'Steely Spirit leaves non-Steel moves alone');
  // Exact sets: the defender's own SPs count (32 HP / 32 Def takes less than the bare set).
  const tank = {...lefties, sp: {...E.emptySP(), hp: 32, def: 32}, nature: 'Bold'};
  const ex = (d: any) => E.calcMoveVsDefender(chomp, d, 'Earthquake', E.defaultField(), E.defenderProfiles(d, true))!.hits[0].max;
  ok(E.defenderProfiles(tank, true).length === 2 && ex(tank) < ex(lefties), 'Exact sets use the defender\'s own SPs and nature');
  E.setGame(9);
  ok(dmg(chomp, 'Earthquake', {swordRuin: true}) > dmg(chomp, 'Earthquake', {}), 'Sword of Ruin on the field (Gen 9)');
  ok(dmg(chomp, 'Earthquake', {powerSpot: true}) > dmg(chomp, 'Earthquake', {}), 'Power Spot (Gen 9)');
  E.setGame(null);
  ok(E.battleSpeed({...mk('Garchomp', 'Choice Scarf')}, E.defaultField()) === Math.floor(E.battleSpeed(mk('Garchomp', ''), E.defaultField()) * 1.5), 'Choice Scarf speed');
  ok(mons > 50000, `expected every trainer Pokémon, found ${mons}`);
  console.log(`sanity: ${n} checks passed across ${index.length} games (engine ${source.repo}@${String(source.sha).slice(0, 7)})`);
}).catch(e => { console.error(e); process.exit(1); });
console.log(`sanity: ${n} champions checks passed (engine ${source.repo}@${String(source.sha).slice(0, 7)})`);
