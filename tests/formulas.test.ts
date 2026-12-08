// Independent check of the damage engine: re-implements each generation's documented damage and stat
// formulas from scratch and compares every damage roll with Smogon's engine on thousands of random cases.
// Run: npx tsx tests/formulas.test.ts
//
// Sources for the reference formulas below:
//  Gen 1-2  pret/pokered + pret/pokecrystal (BattleCommand_DamageCalc), Bulbapedia "Damage" and "Stat"
//  Gen 3    pret/pokeemerald (CalculateBaseDamage, Cmd_damagecalc/typecalc/adjustnormaldamage)
//  Gen 4    Smogon "The Complete Damage Formula for Diamond & Pearl"
//  Gen 5-9  Bulbapedia "Damage" (4096-based modifiers, pokeRound), Smogon/Showdown battle code
//  Champions  Gen 9 damage formula; stats: HP = base + SP + 75, others = floor(nature x (base + SP + 20))
import assert from 'node:assert';
import {calculate, Generations, Pokemon, Move, Field} from '../vendor/smogon-calc/entry';

const f = Math.floor;
const pokeRound = (x: number) => (x % 1 > 0.5 ? Math.ceil(x) : f(x));
let seed = 12345;
const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const pick = <T>(a: T[]) => a[rnd(a.length)];

// Plain damaging moves with no special effects on damage.
const MOVES = ['Tackle', 'Body Slam', 'Ember', 'Flamethrower', 'Water Gun', 'Surf', 'Thunderbolt', 'Ice Beam', 'Psychic',
  'Earthquake', 'Rock Slide', 'Razor Leaf', 'Vine Whip', 'Peck', 'Drill Peck', 'Strength', 'Thunder Punch', 'Fire Punch',
  'Ice Punch', 'Crunch', 'Shadow Ball', 'Megahorn', 'Iron Tail', 'Sludge Bomb', 'Dragon Claw', 'Hydro Pump', 'Aerial Ace'];

function typeEff(gen: any, moveType: string, defTypes: string[]) {
  return defTypes.map(t => gen.types.get(moveType.toLowerCase()).effectiveness[t] ?? 1);
}

/** Reference damage rolls for one hit, no items/abilities/weather/boosts. */
function reference(g: number, gen: any, att: Pokemon, def: Pokemon, mv: Move, crit: boolean): number[] {
  const physical = mv.category === 'Physical';
  const as = physical ? 'atk' : 'spa', ds = physical ? 'def' : 'spd';
  let A = att.rawStats[as], D = def.rawStats[ds], L = att.level;
  const bp = mv.bp, stab = att.types.includes(mv.type as any);
  const effs = typeEff(gen, mv.type, def.types as string[]);
  const eff = effs.reduce((a, b) => a * b, 1);
  if (eff === 0) return [0];
  if (g === 1 || g === 2) {
    if (g === 1 && crit) L *= 2;
    if (A > 255 || D > 255) { A = f(A / 4) % 256; D = f(D / 4) % 256; }
    let d = f(f(f(2 * L / 5 + 2) * Math.max(1, A) * bp / Math.max(1, D)) / 50);
    if (g === 2 && crit) d *= 2;
    d = Math.min(997, d) + 2;
    if (stab) d = f(d * 1.5);
    if (g === 1) for (const e of effs) d = f(d * e); else d = f(d * eff);
    const out = [];
    for (let r = 217; r <= 255; r++) out.push(g === 2 ? Math.max(1, f(d * r / 255)) : d === 1 ? 1 : f(d * r / 255));
    return out;
  }
  if (g === 3) {
    // Gen 3 applies the two type multipliers in the cartridge's type-table order (pokeemerald gTypeEffectiveness),
    // which can change the result by 1 when one is 2x and the other 0.5x.
    const order = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying',
      'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel'];
    const dt = [...def.types as string[]].sort((x, y) => order.indexOf(x) - order.indexOf(y));
    effs.splice(0, effs.length, ...typeEff(gen, mv.type, dt));
    let d = f(f(f(2 * L / 5 + 2) * A * bp / D) / 50);
    d = (physical ? Math.max(1, d) : d) + 2;
    if (crit) d *= 2;
    if (stab) d = f(d * 1.5);
    for (const e of effs) d = f(d * e);
    const out = [];
    for (let r = 85; r <= 100; r++) out.push(Math.max(1, f(d * r / 100)));
    return out;
  }
  if (g === 4) {
    let d = f(f(f(f(2 * L / 5 + 2) * bp * A / 50) / D) * 1) + 2; // Mod1 = 1
    if (crit) d *= 2;
    const out = [];
    for (let r = 85; r <= 100; r++) {
      let x = f(d * r / 100);
      if (stab) x = f(x * 1.5);
      for (const e of effs) x = f(x * e);
      out.push(Math.max(1, x));
    }
    return out;
  }
  // Gen 5-9 (and Champions): 4096-based modifiers with pokeRound.
  let d = f(f(f(2 * L / 5 + 2) * bp * A / D) / 50) + 2;
  if (crit) d = g === 5 ? d * 2 : pokeRound(d * 1.5);
  const out = [];
  for (let r = 85; r <= 100; r++) {
    let x = f(d * r / 100);
    if (stab) x = pokeRound(x * 6144 / 4096);
    x = f(x * eff);
    out.push(Math.max(1, x));
  }
  return out;
}

/** Reference stat formulas. */
function refStat(g: number, base: number, stat: string, L: number, iv: number, ev: number, mult: number) {
  if (g === 0) return stat === 'hp' ? base + ev + 75 : f(mult * (base + ev + 20)); // Champions: ev = Stat Points, L = 50
  if (g <= 2) {
    const dv = f(iv / 2), se = Math.min(65535, ev * ev);
    const core = f(((base + dv) * 2 + f(Math.ceil(Math.sqrt(se)) / 4)) * L / 100);
    return stat === 'hp' ? core + L + 10 : core + 5;
  }
  const core = f((2 * base + iv + f(ev / 4)) * L / 100);
  return stat === 'hp' ? core + L + 10 : f((core + 5) * mult);
}

let n = 0, statN = 0;
const field = new Field({gameType: 'Singles'});
for (const g of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
  const gen: any = Generations.get(g as any);
  const species = [...gen.species].filter((s: any) => !s.name.includes('-') && s.baseStats.hp > 1);
  const moves = MOVES.map(m => gen.moves.get(m.toLowerCase().replace(/[^a-z]/g, ''))).filter(Boolean);
  for (let i = 0; i < 1500; i++) {
    const sa = pick(species), sd = pick(species), m: any = pick(moves);
    const L = g === 0 ? 50 : 5 + rnd(96), Ld = g === 0 ? 50 : 5 + rnd(96);
    const ivs = () => (g === 0 ? undefined : g <= 2 ? {atk: rnd(16) * 2, def: rnd(16) * 2, spa: rnd(16) * 2, spd: 0, spe: rnd(16) * 2} : {atk: rnd(32), def: rnd(32), spa: rnd(32), spd: rnd(32), hp: rnd(32), spe: rnd(32)});
    const evs = () => (g === 0 ? {hp: rnd(33), atk: rnd(33), def: rnd(33), spa: rnd(33), spd: rnd(33)} : {hp: rnd(64) * 4, atk: rnd(64) * 4, def: rnd(64) * 4, spa: rnd(64) * 4, spd: rnd(64) * 4});
    const nat = g >= 3 || g === 0 ? pick(['Hardy', 'Adamant', 'Modest', 'Bold', 'Calm', 'Timid']) : undefined;
    const neutral = g >= 3 || g === 0 ? 'Pressure' : undefined; // an ability with no effect on damage
    const opts = (lv: number) => {
      const iv: any = ivs(); if (iv && g <= 2) iv.spd = iv.spa; // Gen 1-2: one Special DV
      const ev: any = evs(); if (g === 1 || g === 2) ev.spd = ev.spa;
      return {level: lv, ivs: iv, evs: ev, nature: nat as any, ability: neutral as any};
    };
    const att = new Pokemon(gen, sa.name, opts(L)), def = new Pokemon(gen, sd.name, opts(Ld));
    // Stat formula check
    for (const p of [att, def]) for (const k of ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const) {
      const natObj: any = p.nature ? gen.natures.get(p.nature.toLowerCase()) : null;
      const mult = !natObj || natObj.plus === natObj.minus ? 1 : natObj.plus === k ? 1.1 : natObj.minus === k ? 0.9 : 1;
      const base = p.species.baseStats[k];
      let iv = p.ivs[k];
      if ((g === 1 || g === 2) && k === 'hp') {
        const dv = (s: string) => f((p.ivs as any)[s] / 2);
        iv = (((dv('atk') % 2) << 3) | ((dv('def') % 2) << 2) | ((dv('spe') % 2) << 1) | (dv('spa') % 2)) * 2;
      }
      const want = refStat(g, base, k, p.level, iv, p.evs[k], mult);
      if (g !== 0 && k === 'hp' && base === 1) continue;
      assert.strictEqual(p.rawStats[k], want, `gen ${g} ${p.name} ${k}: engine ${p.rawStats[k]} vs formula ${want}`);
      statN++;
    }
    for (const crit of [false, true]) {
      const move = new Move(gen, m.name, {isCrit: crit});
      const want = reference(g, gen, att, def, move, crit);
      const r = calculate(gen, att, def, move, field);
      const got = (typeof r.damage === 'number' ? [r.damage] : (r.damage as number[])).slice();
      if (want.length === 1 && want[0] === 0) { assert.ok(got.every(x => x === 0), `gen ${g} immune mismatch`); n++; continue; }
      assert.deepStrictEqual(got, want, `gen ${g}: L${L} ${sa.name} ${m.name}${crit ? ' (crit)' : ''} vs L${Ld} ${sd.name}`);
      n++;
    }
  }
}
// The Gen 2 type-badge path (src/engine.ts) must equal Smogon's Gen 2 engine when the boost is 1x.
import('../src/engine').then(E => {
  const gen: any = Generations.get(2 as any);
  const species = [...gen.species].filter((s: any) => !s.name.includes('-'));
  const items = ['', 'Charcoal', 'Mystic Water', 'Magnet', 'Pink Bow', 'Light Ball', 'Thick Club'];
  let k = 0;
  for (let i = 0; i < 3000; i++) {
    const a = new Pokemon(gen, pick(species).name, {level: 5 + rnd(96), item: (pick(items) || undefined) as any, boosts: {atk: rnd(5) - 2, spa: rnd(5) - 2} as any});
    const d = new Pokemon(gen, pick(species).name, {level: 5 + rnd(96), boosts: {def: rnd(5) - 2, spd: rnd(5) - 2} as any});
    const m = pick(MOVES.map(x => gen.moves.get(x.toLowerCase().replace(/[^a-z]/g, ''))).filter(Boolean)) as any;
    const fl = new Field({gameType: 'Singles', weather: pick([undefined, 'Sun', 'Rain']) as any, defenderSide: {isReflect: !!rnd(2), isLightScreen: !!rnd(2)}});
    const mv = new Move(gen, m.name, {isCrit: !!rnd(2)});
    const want = calculate(gen, a, d, mv, fl).damage as number[];
    const got = E.gen2BadgeRolls(a, d, mv.clone(), fl, {});
    if (!got) continue;
    if (!(Array.isArray(want) ? want : [want]).every((x, j) => x === (got.length === 1 ? got[0] : got[j]))) console.log(JSON.stringify({a: [a.name, a.level, a.item, a.boosts, a.stats], d: [d.name, d.level, d.boosts, d.stats], crit: mv.isCrit, w: fl.weather, r: fl.defenderSide.isReflect, l: fl.defenderSide.isLightScreen})), assert.deepStrictEqual(got, want, `gen 2 badge path: ${a.name} ${m.name} vs ${d.name}`);
    k++;
  }
  console.log(`formulas: Gen 2 badge path matches Smogon's Gen 2 engine in ${k} random calcs`);
});
console.log(`formulas: ${n} damage calcs (every roll) and ${statN} stats match the documented formulas in Champions and Gens 1-9`);
