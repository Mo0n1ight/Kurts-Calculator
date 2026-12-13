// Pulls the newest Champions damage engine from Smogon's GitHub (smogon/damage-calc, folder calc/src)
// into vendor/smogon-calc/src. calc.pokemonshowdown.com deploys from that same branch, so this tracks
// the live calculator instead of waiting for an npm release.
// Usage: node scripts/update-engine.mjs [--force]
import fs from 'node:fs';
import path from 'node:path';

const REPO = 'smogon/damage-calc', BRANCH = 'master';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const dest = path.join(root, 'vendor', 'smogon-calc');
const sourceFile = path.join(dest, 'SOURCE.json');
const SKIP = /(^|\/)test\/|^(index|adaptable)\.ts$/; // our own entry.ts replaces index/adaptable
// Used only if the GitHub API is unreachable.
const KNOWN = ['calc.ts', 'data/abilities.ts', 'data/index.ts', 'data/interface.ts', 'data/items.ts', 'data/moves.ts', 'data/natures.ts',
  'data/species.ts', 'data/types.ts', 'desc.ts', 'field.ts', 'items.ts', 'mechanics/champions.ts', 'mechanics/gen12.ts', 'mechanics/gen3.ts',
  'mechanics/gen4.ts', 'mechanics/gen56.ts', 'mechanics/gen789.ts', 'mechanics/util.ts', 'move.ts', 'pokemon.ts', 'result.ts', 'state.ts', 'stats.ts', 'util.ts'];

const headers = {'User-Agent': 'kurts-calculator-updater', ...(process.env.GITHUB_TOKEN ? {Authorization: `Bearer ${process.env.GITHUB_TOKEN}`} : {})};
async function json(url) { const r = await fetch(url, {headers}); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); }
async function text(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.text(); }

const prev = fs.existsSync(sourceFile) ? JSON.parse(fs.readFileSync(sourceFile, 'utf8')) : {};
let sha = BRANCH, date = null, message = null, files = KNOWN;
try {
  const c = await json(`https://api.github.com/repos/${REPO}/commits/${BRANCH}`);
  sha = c.sha; date = c.commit.committer.date; message = c.commit.message.split('\n')[0];
  const tree = await json(`https://api.github.com/repos/${REPO}/git/trees/${sha}?recursive=1`);
  files = tree.tree.filter(t => t.type === 'blob' && t.path.startsWith('calc/src/') && t.path.endsWith('.ts'))
    .map(t => t.path.slice('calc/src/'.length)).filter(f => !SKIP.test(f));
} catch (e) { console.warn(`GitHub API unavailable (${e.message}); using the known file list from ${BRANCH}.`); }

if (sha !== BRANCH && sha === prev.sha && !process.argv.includes('--force')) {
  console.log(`Engine already at ${sha.slice(0, 7)} (${prev.date}).`);
  process.exit(0);
}
const out = path.join(dest, 'src');
fs.rmSync(out, {recursive: true, force: true});
for (const f of files) {
  const body = await text(`https://raw.githubusercontent.com/${REPO}/${sha}/calc/src/${f}`);
  fs.mkdirSync(path.dirname(path.join(out, f)), {recursive: true});
  fs.writeFileSync(path.join(out, f), body);
}
// Local patches to Smogon's source, re-applied after every download (the folder is replaced wholesale).
// Each one is skipped if upstream already does the same thing, and fails loudly if its anchor moves.
const PATCHES = [{
  file: 'mechanics/champions.ts',
  name: 'ally Steely Spirit in Champions',
  done: src => src.includes('isSteelySpirit'),
  apply: src => {
    const fn = src.indexOf('export function calculateAtModsChampions(');
    const ret = fn < 0 ? -1 : src.indexOf('  return atMods;\n}', fn);
    if (ret < 0) return null;
    return src.slice(0, ret) +
      "  // Kurt's Calculator: an ally's Steely Spirit (x1.5 Steel moves), as in gen789.ts. Steely Spirit is legal in Champions.\n" +
      "  if (field.attackerSide.isSteelySpirit && move.hasType('Steel')) {\n" +
      '    atMods.push(6144);\n' +
      '    desc.isSteelySpiritAttacker = true;\n' +
      '  }\n\n' + src.slice(ret);
  },
}];
for (const p of PATCHES) {
  const file = path.join(out, p.file);
  const src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (p.done(src)) { console.log(`Patch "${p.name}": already upstream, skipped.`); continue; }
  const next = p.apply(src);
  if (next == null) throw new Error(`Patch "${p.name}" could not find its place in ${p.file}; update scripts/update-engine.mjs.`);
  fs.writeFileSync(file, next);
  console.log(`Patch "${p.name}" applied.`);
}

const info = {repo: REPO, branch: BRANCH, sha, date, message, files: files.length, updated: new Date().toISOString()};
fs.writeFileSync(sourceFile, JSON.stringify(info, null, 2) + '\n');
console.log(`Engine updated to ${sha === BRANCH ? 'latest ' + BRANCH : sha.slice(0, 7)} (${files.length} files).`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `updated=true\nsha=${sha.slice(0, 7)}\n`);
