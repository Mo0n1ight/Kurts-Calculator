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
console.log(`sanity: ${n} checks passed (engine ${source.repo}@${String(source.sha).slice(0, 7)})`);
