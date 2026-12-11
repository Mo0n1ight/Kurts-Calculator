// Nuzlocke helpers: evolution families, boss detection, area lists and save met locations.
import {readFileSync, existsSync} from 'node:fs';
import {R, familyOf, isBoss, variantOf, PACK_SRC, VG_SRC, TRAINER_DOC, trainerAreas, findArea, nameArea, starterPlan, fitsStarter, trainerLabel, MAINLINE, gameForList, otherVersion} from '../src/nuzdata';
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
for (const [pack, vg] of Object.entries(VERSION_GROUP)) if (!vg.startsWith('brilliant') && vg !== 'scarlet-violet') eq(!!R.games[vg]?.length, true, `areas for ${pack} (${vg})`);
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

// Trainers by area: Drayano's documents, and areas carried in trainer names.
const pack = (id: string) => JSON.parse(readFileSync(`src/packs/${id}.json`, 'utf8'));
const docOf = (id: string) => JSON.parse(readFileSync(`src/nuzroutes/trainers-${TRAINER_DOC[id]}.json`, 'utf8'));
const where = (id: string, name: string) => { const p = pack(id); const r = trainerAreas(p.trainers, TRAINER_DOC[id] ? docOf(id) : null);
  return r.find(([, l]) => l.some(i => p.trainers[i].name === name))?.[0]; };
eq(where('sgss', 'Youngster Joey'), 'Route 30', 'Storm Silver: Youngster Joey on Route 30');
eq(where('hgss', 'Bug_Catcher Wade 1'), 'Route 31', 'HGSS: Bug Catcher Wade on Route 31');
eq(where('rp', 'Lass Natalie'), 'Route 202', 'Renegade Platinum: Lass Natalie on Route 202');
eq(where('em', 'Youngster Calvin'), 'Route 102', 'Emerald: Youngster Calvin on Route 102 (from pokeemerald)');
eq(where('inc', 'Calvin1'), 'Route 102', 'Inclement: Calvin1 matched by the game constant');
eq(where('fr', 'Youngster Ben'), 'Route 3', 'FireRed: Youngster Ben on Route 3 (from pokefirered)');
eq(where('oras', 'Youngster Calvin'), 'Route 102', 'ORAS: Youngster Calvin on Route 102 (Bulbapedia)');
eq(where('oras', 'Triathlete Jacob'), 'Route 110', 'ORAS: Triathlete Jacob on Route 110');
{
  const p = pack('oras'), cal = p.trainers.find((t: {name: string}) => t.name === 'Youngster Calvin');
  eq(cal.mons.map((m: {s: string; l: number; iv: number[]}) => `${m.s}${m.l}:${m.iv[0]}`).join(), 'Zigzagoon4:0', 'ORAS: Calvin has the game\'s IVs');
  eq(p.trainers.filter((t: {reg?: number}) => t.reg).length >= 350, true, 'ORAS: regular trainers are in');
  const g = (n: string) => ({id: 1, name: n, battle: 'Singles', mons: []});
  eq(otherVersion(g('Team Aqua Grunt'), 'nr-or') && !otherVersion(g('Team Magma Grunt'), 'nr-or') && otherVersion(g('Team Magma Grunt'), 'nr-as'), true, 'ORAS: each version shows its own team\'s grunts');
  eq(trainerLabel(g('Rival Rival 1 · Route 103')), 'Rival May / Brendan 1 · Route 103', 'ORAS: the rival is named');
}
{
  const p = pack('usum'), reg = p.trainers.filter((t: {reg?: number}) => t.reg);
  eq(reg.length >= 300, true, 'USUM: regular trainers are in');
  const hala = p.trainers.find((t: {name: string}) => /Kahuna Hala · Iki Town/.test(t.name));
  eq(hala.mons.map((m: {ev: number[]}) => m.ev.join('/')).join(' '), '252/0/0/0/0/252 252/0/0/0/252/0 252/0/252/0/0/0', 'USUM: Hala has the game\'s EVs');
  eq(reg.every((t: {mons: {s: string}[]}) => t.mons.every(m => p.species[m.s])), true, 'USUM: every regular trainer\'s Pokémon is a known species');
}
eq(where('ckplus', 'Youngster Joey · Route 30'), 'Route 30', 'CK+: area from the name');
eq(nameArea('Ace Trainer Allison - Chargestone Cave'), 'Chargestone Cave', 'area after a dash');
eq(nameArea('Team Aqua Grunt #1 @ Slateport City'), 'Slateport City', 'area after an at sign');
const byId = new Map([['azaleatown', 'a:azaleatown'], ['route204', 'a:route204'], ['violetcity', 'a:violetcity']]);
eq(findArea(byId, 'Azalea Gym'), 'a:azaleatown', 'gym to its town');
eq(findArea(byId, 'Route 204 ~ South'), 'a:route204', 'part of a route');
eq(findArea(byId, 'Violet City ~ Violet City Gym'), 'a:violetcity', 'city and gym');
eq(findArea(byId, 'Route 2'), undefined, 'no false route match');

// Rival teams by the player's starter: the rival takes the one strong against yours (weak, for Bianca, Shauna, Hau and Hop).
const rivalsFor = (pack: string, pick: string) => {
  const ts = JSON.parse(readFileSync(`src/packs/${pack}.json`, 'utf8')).trainers;
  const plan = starterPlan(ts)!;
  return [...plan.rival.keys()].filter(i => fitsStarter(plan, i, plan.trio.indexOf(pick))).map(i => ts[i]);
};
const ckr = rivalsFor('ckplus', 'Cyndaquil').filter((x: any) => /^Rival/.test(x.name));
eq(ckr.every((x: any) => x.mons.some((m: any) => ['Totodile', 'Croconaw', 'Feraligatr'].includes(m.s))), true, 'CK+ Cyndaquil: rival has Totodile');
eq(ckr.filter((x: any) => /Victoary/.test(x.name)).length, 1, 'CK+ Victory Road: one of the three same teams');
eq(rivalsFor('hgss', 'Chikorita').every((x: any) => x.mons.some((m: any) => /Cyndaquil|Quilava|Typhlosion/.test(m.s))), true, 'HGSS Chikorita: Silver has Cyndaquil');
const incl = rivalsFor('inc', 'Torchic').map(trainerLabel);
eq(incl.includes('BrendanRoute103Torchic') && !incl.includes('BrendanRoute103Mudkip'), true, 'Inclement Emerald: names carry the player starter');
{
  const ek = JSON.parse(readFileSync('src/packs/ek.json', 'utf8')).trainers, rows = JSON.parse(readFileSync('src/nuzroutes/doc-ek.json', 'utf8'));
  const names = new Set(rows.map((r: any) => r.v ? r.id : r.a));
  eq(ek.every((t: any) => names.has(t.ar)), true, "Emerald Kaizo: every battle's place is a row of the area list");
  eq(ek.find((t: any) => /^Leader Roxanne/.test(t.name))?.mons.map((m: any) => m.s + ' ' + m.l).join(', '), 'Nosepass 15, Lileep 14, Anorith 14, Relicanth 14, Shuckle 14, Lunatone 15', 'Emerald Kaizo: Roxanne whole team (Dynamic Calc split it by level)');
  eq(ek.filter((t: any) => /^Elite Four|^Champion/.test(t.name)).length, 5, 'Emerald Kaizo: Elite Four and Steven');
  eq(rows.find((r: any) => r.a === 'Granite Cave').m.some((m: any) => m[0] === 'aron'), true, 'Emerald Kaizo: Granite Cave wild Pokémon from the Mastersheet');
  eq(rows.filter((r: any) => r.m).flatMap((r: any) => r.m).every((m: any) => m[3]), true, 'Emerald Kaizo: every wild Pokémon says how it is caught');
}
eq(rivalsFor('ek', 'Torchic').every((x: any) => /Marshtomp|Mudkip|Swampert/.test(x.name)), true, 'Emerald Kaizo: label names the rival starter');
const bwr = rivalsFor('bw', 'Tepig');
eq(bwr.filter((x: any) => /Bianca/.test(x.name)).every((x: any) => x.mons.some((m: any) => /Snivy|Servine|Serperior/.test(m.s))), true, 'Black/White: Bianca takes the weak one');

// Teams rebuilt whole (Dynamic Calc splits teams by level), unused trainers marked, Platinum Kaizo in play order.
const emPack = JSON.parse(readFileSync('src/packs/em.json', 'utf8'));
eq(emPack.trainers.find((x: any) => x.name === 'Pkmn Trainer~3 Wally' && x.mons.length === 5)?.mons.map((m: any) => m.s).join(','), 'Altaria,Delcatty,Roselia,Magneton,Gardevoir', "Emerald's Victory Road Wally is one team");
eq(emPack.trainers.find((x: any) => /Black Belt Koji2$/.test(x.name))?.mons.length, 2, "Black Belt Koji keeps both Machoke");
eq(emPack.trainers.find((x: any) => /Trainer~3 Red$/.test(x.name))?.x, 1, "Emerald's unused Red is marked");
eq(JSON.parse(readFileSync('src/packs/fr.json', 'utf8')).trainers.filter((x: any) => x.name === 'Leader Roxanne').every((x: any) => x.x === 1), true, "FireRed's leftover Roxanne is marked");
const pkAreas = JSON.parse(readFileSync('src/nuzroutes/emi-pk.json', 'utf8')).map((r: any) => r.a);
eq(pkAreas.indexOf('Oreburgh City') < pkAreas.indexOf('Eterna City') && pkAreas.indexOf('Eterna City') < pkAreas.indexOf('Hearthome City') && pkAreas.indexOf('Snowpoint City') < pkAreas.indexOf('Sunyshore City'), true, 'Platinum Kaizo areas in play order');
eq(findArea(new Map([['oreburghgate', 'g'], ['oreburghcity', 'c']]), 'Oreburgh Gym'), 'c', 'a gym is in its city');

// Platinum Kaizo follows its documentation where Emi's older data differs.
const pkPack = JSON.parse(readFileSync('src/packs/pk.json', 'utf8'));
eq(pkPack.trainers.find((x: any) => /^Cyrus · Celestic/.test(x.name))?.mons.map((m: any) => m.s + ' ' + m.l).join(', '), 'Deoxys-Speed 56, Metagross 55, Rotom-Frost 56, Suicune 54, Salamence 54, Weavile 57', 'Platinum Kaizo Celestic Cyrus from the docs');
{
  const rows = JSON.parse(readFileSync('src/nuzroutes/emi-pk.json', 'utf8'));
  const names = new Set(rows.map((r: any) => r.v ? r.id : r.a));
  const placed = pkPack.trainers.filter((t: any) => t.ar);
  eq(placed.length, 482, 'Platinum Kaizo: every battle in the sheet has its place');
  eq(placed.every((t: any) => names.has(t.ar)), true, "Platinum Kaizo: every battle's place is a row of the area list");
  const at = (s: string) => rows.findIndex((r: any) => (r.id || r.a) === s);
  eq(at('Oreburgh Gym · Roark split') > at('Oreburgh Mine'), true, 'Platinum Kaizo: Roark after Oreburgh Mine');
  const r215 = rows.find((r: any) => r.a === 'Route 215').m.map((m: any) => m[0]);
  eq(r215.includes('staravia') && !r215.includes('pidgeot'), true, "Platinum Kaizo: Route 215's wild Pokémon from the sheet's Encounters tab");
  const sph = rows.find((r: any) => r.a === 'Lake Verity').m.filter((m: any) => m[0] === 'spheal').map((m: any) => m[3] + ' ' + m[1]).join(', ');
  eq(sph, 'walking 3, surfing 20', 'Platinum Kaizo: Spheal at Lake Verity in grass and on the water, each with its own level');
  eq(at('Sunyshore City') < at('Galactic Hq'), true, 'Platinum Kaizo: Volkner before Team Galactic (the hack moves it)');
  eq(pkPack.trainers.findIndex((t: any) => /^Leader Roark/i.test(t.name)) < pkPack.trainers.findIndex((t: any) => /^Leader Gardenia/i.test(t.name)), true, 'Platinum Kaizo: trainers in the sheet order');
}
{
  const em = JSON.parse(readFileSync('src/nuzmethods/emerald.json', 'utf8'));
  eq(em.route104.magikarp.map((w: any) => w[0]).sort().join(' '), 'good-rod old-rod super-rod', 'Emerald: Route 104 Magikarp on all three rods');
  eq(em.route104.wingull.map((w: any) => w[0]).join(' '), 'surfing walking', 'Emerald: Route 104 Wingull surfing and in grass');
  const hack = (f: string) => JSON.parse(readFileSync(`src/nuzmethods/${f}.json`, 'utf8'));
  eq(hack('hack-renplat').lakeverity.surskit.map((w: any) => w[0]).join(' '), 'walking surfing', 'Renegade Platinum: Lake Verity Surskit in grass and surfing (Wild Pokemon doc)');
  eq(hack('hack-sgss').route32.qwilfish.map((w: any) => w[0]).join(' '), 'old-rod good-rod super-rod', 'Sacred Gold / Storm Silver: Route 32 Qwilfish on all three rods');
  eq(hack('hack-bb2redux').route19.surskit.map((w: any) => w[0]).join(' '), 'surfing super-rod', 'BB2 Redux: Route 19 Surskit surfing and fishing');
}
eq(pkPack.trainers.filter((x: any) => /^Barry 6/.test(x.name)).every((x: any) => x.mons.some((m: any) => m.s === 'Staraptor')), true, 'Platinum Kaizo final Barry has Staraptor');

// Real saves, when present (tests/saves is not committed).
const real = (f: string) => { const p = `tests/saves/${f}`; if (!existsSync(p)) return null; const b = readFileSync(p); return parseSave(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const ss = real('Pokemon Storm Silver 1.1.sav');
if (ss) { eq(R.met['4'][String(ss.party[0].met)]?.[1], 'Route 30', 'Storm Silver lead met on Route 30'); eq(ss.party.some(m => m.nickname.includes('.')), true, 'Gen 4 nickname periods'); }
const em = real('POKEMONE.SAV');
if (em) eq(R.met['3'][String(em.party[0].met)]?.[1], 'Route 104', 'Emerald lead met on Route 104');
{
  // Mainline games read from the pret disassemblies (scripts/import-pret-trainers.ts).
  const tr = (id: string) => JSON.parse(readFileSync(`src/packs/${id}.json`, 'utf8')).trainers;
  const find = (id: string, re: RegExp) => tr(id).find((t: any) => re.test(t.name));
  eq(find('rb', /^Brock/).mons[1].m.join('/'), 'Tackle/Screech/Bide', "Red/Blue: Brock's Onix gets Bide in its third slot (LoneMoves)");
  eq(find('rb', /^Lorelei/).mons[4].m[2], 'Blizzard', "Red/Blue: Lorelei's fifth Pokémon gets her team move");
  eq(find('crys', /^Leader Falkner/).mons.map((m: any) => `${m.s} ${m.l}`).join(', '), 'Pidgey 7, Pidgeotto 9', 'Crystal: Falkner from parties.asm');
  eq(tr('crys').filter((t: any) => /^Rival Silver/.test(t.name) && t.ar).length, 21, 'Crystal: seven rival fights, each in three starter versions, placed on their maps');
  eq(find('rs', /^Leader Roxanne/).mons.map((m: any) => m.n).join(' '), 'Docile Modest', "Ruby/Sapphire: Roxanne's natures from the game's personality values");
  eq(find('dp', /^Youngster Tristan/).mons[0].n, 'Careful', "Diamond/Pearl: Tristan's Starly nature from the game's personality value (matches Platinum's)");
  eq(tr('gs').filter((t: any) => /^Rocket Executive/.test(t.name) && /Rocket Hideout$/.test(t.name)).length, 2, "Gold/Silver: the Mahogany executives are placed in the Rocket Hideout");
  eq(find('rs', /^Magma Admin Tabitha 2/).name.endsWith('Mt. Chimney'), true, "Ruby: Tabitha placed on Mt. Chimney through the version-dependent script name");
  // X/Y to Scarlet/Violet: Nuzlocke Redux's boss teams (scripts/import-nr-leagues.ts).
  for (const [id, re] of [['xy', /^Leader Viola/], ['oras', /^Leader Roxanne/], ['sm', /Hala/], ['usum', /Hala/], ['swsh', /^Champion Leon/], ['bdsp', /^Leader Roark/], ['sv', /Geeta/]] as const)
    eq(!!find(id, re)?.mons.length, true, `${id}: has ${re}`);
}
// Every main-series game has trainers, and every list of one points back to it.
eq(MAINLINE.length, 19, 'nineteen main-series games');
for (const id of MAINLINE) { eq(!!PACK_SRC[id], true, `${id} has a Nuzlocke list`); eq(PACKS.some((p: any) => p.id === id), true, `${id} has a trainer pack`); }
for (const [list, game] of [['nr-x', 'xy'], ['nr-sw', 'swsh'], ['nr-red', 'rb'], ['nr-crys', 'crys'], ['nr-sc', 'sv']]) eq(gameForList(list), game, `list ${list} is ${game}`);
{
  // A trainer document's second part of a place is that place; the Unova lists' E Room is Marshal's.
  const byId = new Map([['route16', 'a:route16'], ['nimbasacity', 'a:nimbasacity']]);
  eq(findArea(byId, 'Route 16 1'), 'a:route16', 'Route 16 1 is Route 16');
  eq(findArea(byId, 'Nimbasa City 1'), 'a:nimbasacity', 'Nimbasa City 1 is Nimbasa City');
  const labs: string[] = []; (function w(x: any) { if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === 'object') { if (x.b && x.at === 'Pokémon League E Room') labs.push(x.b); Object.values(x).forEach(w); } })(JSON.parse(readFileSync('src/nuzroutes/nr-bl.json', 'utf8')));
  eq([...new Set(labs)].join(), 'Marshal', "Black: the E Room is Marshal's");
}
{
  // Storm Silver: "- Starter 3" is no place; same-named trainers go to places weakest first; "Team Rocket HQ" is the Rocket Hideout.
  eq(nameArea('Rival Silver - Starter 3'), '', 'a starter tag is not an area');
  const t = JSON.parse(readFileSync('src/packs/sgss.json', 'utf8')).trainers;
  const placed = new Map<number, string>(); for (const [a, l] of trainerAreas(t, JSON.parse(readFileSync('src/nuzroutes/trainers-sgss.json', 'utf8')))) for (const i of l) placed.set(i, a);
  const at = (name: string) => placed.get(t.findIndex((x: any) => x.name === name));
  eq(at('Executive Proton2'), 'Slowpoke Well', 'Storm Silver: the Lv 18 Proton is the Slowpoke Well one');
  eq(at('Executive Proton'), undefined, 'Storm Silver: the Lv 73 Proton is not');
  eq(findArea(new Map([['rockethideout', 'a:rockethideout']]), 'Team Rocket HQ'), 'a:rockethideout', 'Team Rocket HQ is the Rocket Hideout');
}
console.log(`nuzlocke: ${n} checks passed`);
