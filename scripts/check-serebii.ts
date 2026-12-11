// Checks each tracker's trainers against Serebii's location pages (scripts/data/serebii/<game>.json):
//   npx tsx scripts/check-serebii.ts [game ...]
// For every regular trainer on the Nuzlocke page: is there a Serebii trainer with the same team (species and
// levels), and is it in the same place? Prints the counts and the disagreements.
import {readFileSync, existsSync} from 'node:fs';
import {trainerAreas, areaId, isBoss, TRAINER_DOC} from '../src/nuzdata';
const id = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const sp = (s: string) => id(s.replace(/^(Alolan|Galarian|Hisuian|Paldean) /, '').split(/[-(]/)[0]);
const key = (ms: {s: string; l: number}[]) => ms.map(m => `${sp(m.s)}@${m.l}`).sort().join(',');
const games = process.argv.slice(2).length ? process.argv.slice(2) : ['fr', 'hgss', 'oras', 'pt', 'bdsp', 'bw', 'bw2', 'xy', 'swsh', 'sv'];
for (const g of games) {
  const f = `scripts/data/serebii/${g}.json`; if (!existsSync(f)) continue;
  const ser = JSON.parse(readFileSync(f, 'utf8')) as {loc: string; trainer: string; mons: {s: string; l: number}[]}[];
  const pack = JSON.parse(readFileSync(`src/packs/${g}.json`, 'utf8'));
  const doc = TRAINER_DOC[g] && existsSync(`src/nuzroutes/trainers-${TRAINER_DOC[g]}.json`) ? JSON.parse(readFileSync(`src/nuzroutes/trainers-${TRAINER_DOC[g]}.json`, 'utf8')) : null;
  const areaOf = new Map<number, string>();
  for (const [a, list] of trainerAreas(pack.trainers, doc)) for (const i of list) areaOf.set(i, a);
  const byKey = new Map<string, typeof ser>();
  for (const s of ser) { const k = key(s.mons); byKey.set(k, [...(byKey.get(k) || []), s]); }
  let regular = 0, placed = 0, found = 0, same = 0; const differ: string[] = [], missing: string[] = [];
  pack.trainers.forEach((t: any, i: number) => {
    if (t.x || isBoss(t)) return;
    regular++;
    const a = areaOf.get(i); if (a) placed++;
    const hits = byKey.get(key(t.mons)) || [];
    const named = hits.filter(s => id(s.trainer).endsWith(id(t.name.split(' · ')[0].split(' ').pop() || '')));
    const s = (named.length ? named : hits);
    if (!s.length) { missing.push(t.name); return; }
    found++;
    if (!a) return;
    const A = areaId(a);
    if (s.some(x => { const L = areaId(x.loc); return L === A || L.startsWith(A) || A.startsWith(L); })) same++;
    else differ.push(`${t.name}: tracker ${a}, Serebii ${[...new Set(s.map(x => x.loc))].join(' / ')}`);
  });
  const packKeys = new Set(pack.trainers.map((t: any) => key(t.mons)));
  const notInPack = ser.filter(s => !packKeys.has(key(s.mons)));
  console.log(`${g}: ${regular} regular trainers, ${placed} placed; ${found} found on Serebii, ${same} in the same place, ${differ.length} elsewhere; Serebii has ${notInPack.length} teams the tracker doesn't.`);
  if (process.env.V) { console.log('  elsewhere:', differ.slice(0, 40).join('\n    ')); console.log('  not on Serebii:', missing.slice(0, 30).join('; ')); }
}
