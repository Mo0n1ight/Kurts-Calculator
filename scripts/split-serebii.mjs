// Splits read-serebii.py's output into one file per game: scripts/data/serebii/<pack id>.json, each trainer
// {loc, trainer, battle, note, mons: [{s, img, l, moves, item}]}. Serebii's Pokéarth pages carry one game's
// trainers per region (Hoenn: ORAS, Johto: HGSS, Kanto: FRLG and HGSS), told apart by their Pokédex links and headings.
import fs from 'node:fs';
const all = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const gameOf = x => {
  const r = x.page.split('_')[0];
  if (r === 'hoenn') return 'oras';
  if (r === 'johto' || (r === 'kanto' && x.dex === 'pokedex-dp')) return 'hgss';
  if (r === 'kanto' && x.dex === 'pokedex-rs') return 'fr';
  if (r === 'sinnoh') return /Brilliant/.test(x.head) ? 'bdsp' : /Platinum/.test(x.head) ? 'pt' : null;
  if (r === 'unova') return /Black 2/.test(x.head) ? 'bw2' : /Black & White/.test(x.head) ? 'bw' : null;
  return {kalos: 'xy', galar: 'swsh', paldea: 'sv'}[r] || null;
};
const by = {};
for (const x of all) { const g = gameOf(x); if (g) (by[g] ||= []).push({loc: x.loc, trainer: x.trainer, battle: x.battle, note: x.note, mons: x.mons}); }
for (const [g, list] of Object.entries(by)) fs.writeFileSync(new URL(`./data/serebii/${g}.json`, import.meta.url), JSON.stringify(list));
console.log(Object.entries(by).map(([g, l]) => `${g} ${l.length}`).join(', '));
