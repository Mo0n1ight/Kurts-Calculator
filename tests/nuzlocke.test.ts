// Nuzlocke helpers: evolution families, boss detection, area lists and save met locations.
import {readFileSync, existsSync} from 'node:fs';
import {R, familyOf, isBoss, variantOf, PACK_SRC, VG_SRC} from '../src/nuzdata';
import INDEX from '../src/nuzroutes/index.json';
import PACKS from '../src/packs/index.json';
import {VERSION_GROUP} from '../src/packgen';
import {parseSave} from '../src/saves';

let n = 0;
const eq = (a: unknown, b: unknown, what: string) => { if (a !== b) throw new Error(`${what}: got ${a}, expected ${b}`); n++; };
const t = (name: string) => ({id: 1, name, battle: 'Singles', mons: []});

eq(familyOf('Pidgeot'), 'pidgey', 'Pidgeot family');
eq(familyOf('Togekiss'), 'togepi', 'Togekiss family');
eq(familyOf('Raticate-Alola'), 'rattata', 'Alolan Raticate family');
eq(familyOf('Mr. Mime'), familyOf('Mime Jr.'), 'Mr. Mime and Mime Jr.');
eq(familyOf('Tauros'), 'tauros', 'no evolutions');

for (const [name, boss] of [['Leader_M Falkner', true], ['Elite_Four Will', true], ['Champion Cynthia', true], ['Galactic Boss Cyrus', true],
  ['Lvl 12 Leader Roxanne', true], ['Roxanne1', true], ['WallyVR1', true], ['BrendanRoute110Mudkip', true], ['Pkmn Trainer Lance', true],
  ['Rival Silver4 - Starter 3', true], ['Beauty Valerie', false], ['Camper Grant', false], ['Youngster Joey', false], ['Boss Trainer Abigail', false]] as const)
  eq(isBoss(t(name)), boss, `boss: ${name}`);
eq(variantOf('Rival Silver4 - Starter 3'), 'Starter 3', 'starter number variant');
eq(variantOf('MayRoute103Torchic'), 'Torchic', 'starter species variant');

// Every game's area list is there, and every hack points at one.
for (const [pack, vg] of Object.entries(VERSION_GROUP)) if (!vg.startsWith('brilliant')) eq(!!R.games[vg]?.length, true, `areas for ${pack} (${vg})`);
eq(R.games['platinum'][0][1], 'Route 201', 'Platinum starts at Route 201');
eq(R.met['4']['178']?.[1], 'Route 30', 'HGSS met location 178');
eq(R.met['3']['16']?.[1], 'Route 101', 'Gen 3 met location 16');

// Play-order area lists: every bundled game and official version group points at one that exists.
for (const p of PACKS as {id: string}[]) eq(!!(INDEX as any)[PACK_SRC[p.id]], true, `area list for ${p.id}`);
for (const [vg, k] of Object.entries(VG_SRC)) eq(!!(INDEX as any)[k], true, `area list for ${vg}`);
const ss1 = JSON.parse(readFileSync('src/nuzroutes/nr-stormsilv.json', 'utf8'));
eq(ss1[0].a, 'Starter', 'Storm Silver starts with the starter');
eq(ss1.some((r: any) => r.b === 'Falkner'), true, 'Storm Silver places Falkner');
const ck = JSON.parse(readFileSync('src/nuzroutes/emi-ckplus.json', 'utf8'));
eq(ck.find((r: any) => r.a === 'Route 29')?.m.some((m: any) => m[0] === 'sentret' && m[1] > 0 && m[2] > 0), true, 'CK+ Route 29 has Sentret with level and rate');

// Real saves, when present (tests/saves is not committed).
const real = (f: string) => { const p = `tests/saves/${f}`; if (!existsSync(p)) return null; const b = readFileSync(p); return parseSave(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const ss = real('Pokemon Storm Silver 1.1.sav');
if (ss) { eq(R.met['4'][String(ss.party[0].met)]?.[1], 'Route 30', 'Storm Silver lead met on Route 30'); eq(ss.party.some(m => m.nickname.includes('.')), true, 'Gen 4 nickname periods'); }
const em = real('POKEMONE.SAV');
if (em) eq(R.met['3'][String(em.party[0].met)]?.[1], 'Route 104', 'Emerald lead met on Route 104');
console.log(`nuzlocke: ${n} checks passed`);
