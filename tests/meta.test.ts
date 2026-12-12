// Meta Top 10: the Pikalytics markdown parser, and the saved snapshot loading cleanly in Champions.
import assert from 'node:assert';

const LIST = `# Pokemon Champions VGC
- **Data Updated**: 2026-12-11

## Best 50 Pokemon by Usage
| Rank | Pokemon | Usage % | Win Rate | Record | Web Page | AI Data |
|------|---------|---------|----------|--------|----------|----------|
| 1 | **Rillaboom** | 50.16% | 50.78% | 12170-11796 | [View](https://www.pikalytics.com/pokedex/x/Rillaboom) | [AI](https://www.pikalytics.com/ai/pokedex/x/Rillaboom) |
| 2 | **Floette-Eternal** | 33.19% | 51.41% | 8151-7704 | [View](a) | [AI](b) |

## Quick Access - Best 10
| 1 | **Nope** | 1% |
`;
const MON = `# Froslass
## Most Common Froslass Build
**Top on ladder**: Timid nature (71.2%), 2 HP / 32 SpA / 32 Spe SP spread (12.1%), from in-game ranked data captured 2026-12-11.

### Build 1: 522 of 2126 teams (79.2%)
- **Item**: Froslassite
- **Moves**: Blizzard, Shadow Ball, Protect, Aurora Veil
- **Tournament Win Rate**: 51.9% (3069-2847)

\`\`\`
Froslass @ Froslassite
Ability: Cursed Body
Level: 50
- Blizzard
- Shadow Ball
- Protect
- Aurora Veil
\`\`\`

### Build 2: 100 of 2126 teams (4.7%)
- **Item**: Focus Sash
## Common Moves
- **Blizzard**: 98.847%
`;

// The Builds popup: a Pokémon page's build sections (AI markdown) and its nature and spread lists (web page HTML).
const BUILDS = `## Most Common Tsareena Build
**Top on ladder**: Adamant nature (56.8%), 2 HP / 32 Atk / 32 Spe SP spread (35.7%), from in-game ranked data captured 2026-12-11.

### Build 1: 6 of 29 teams (20.7%)

- **Item**: Choice Scarf
- **Ability**: Queenly Majesty
- **Moves**: Triple Axel, Power Whip, Zen Headbutt, Low Sweep
- **Tournament Win Rate**: 55.9% (19-15)
- **Paired With**: Rillaboom 50%

\`\`\`
Tsareena @ Choice Scarf
Ability: Queenly Majesty
Level: 50
- Triple Axel
- Power Whip
- Zen Headbutt
- Low Sweep
\`\`\`

### Build 2: 4 of 29 teams (13.8%)

- **Item**: Wide Lens
- **Ability**: Queenly Majesty
- **Moves**: Triple Axel, Power Whip, Protect, Taunt
- **Tournament Win Rate**: 47.1% (8-9)

## Defensive Type Matchups
`;
const PAGE = `<h2>Best Natures</h2><div class="pokedex-category-wrapper pokedex-category-card">
          <div id="dex_natures_wrapper">
            <div class="pokedex-move-entry-new pokedex-ingame-row" style="--share: 56.800">
              <div class="pokedex-inline-text-offset">Adamant</div>
              <div class="pokedex-inline-right">56.8%</div>
            </div>
            <div class="pokedex-move-entry-new pokedex-ingame-row" style="--share: 35.300">
              <div class="pokedex-inline-text-offset">Jolly</div>
              <div class="pokedex-inline-right">35.3%</div>
            </div>
          </div></div>
<h2>Stat Point Builds</h2><div class="pokedex-category-wrapper pokedex-category-card"> <div id="dex_spreads_wrapper" class="pokedex-sp-grid"> <div class="pokedex-move-entry-new pokedex-sp-row pokedex-ingame-row" style="--share: 35.700"> <div class="pokedex-sp-line"><span class="pokedex-sp-stat pokedex-sp-hp"><b>2</b> HP<span class="pokedex-sp-slash"> / </span></span><span class="pokedex-sp-stat pokedex-sp-atk"><b>32</b> Atk<span class="pokedex-sp-slash"> / </span></span><span class="pokedex-sp-stat pokedex-sp-spe"><b>32</b> Spe</span></div> <div class="pokedex-inline-right">35.7%</div> </div> <div class="pokedex-move-entry-new pokedex-sp-row pokedex-ingame-row" style="--share: 5.400"> <div class="pokedex-sp-line"><span class="pokedex-sp-stat pokedex-sp-atk"><b>32</b> Atk<span class="pokedex-sp-slash"> / </span></span><span class="pokedex-sp-stat pokedex-sp-spd"><b>2</b> SpD<span class="pokedex-sp-slash"> / </span></span><span class="pokedex-sp-stat pokedex-sp-spe"><b>32</b> Spe</span></div> <div class="pokedex-inline-right">5.4%</div> </div></div></div>
<h2>Best Items</h2>`;

import('../src/meta').then(async M => {
  const E = await import('../src/engine');
  let n = 0;
  const u = M.parseUsage(LIST);
  assert.deepStrictEqual(u, [{name: 'Rillaboom', usage: 50.16}, {name: 'Floette-Eternal', usage: 33.19}]); n++;
  const m = M.parseMon(MON, 'Froslass', 18.99)!;
  assert.deepStrictEqual(m, {name: 'Froslass', usage: 18.99, nature: 'Timid', sp: {hp: 2, spa: 32, spe: 32}, item: 'Froslassite', ability: 'Cursed Body',
    moves: ['Blizzard', 'Shadow Ball', 'Protect', 'Aurora Veil']}); n++;
  // Bullets only (no set block) still give a build.
  const b = M.parseMon(MON.replace(/```[\s\S]*?```/, ''), 'Froslass')!;
  assert.strictEqual(b.item, 'Froslassite'); assert.deepStrictEqual(b.moves, ['Blizzard', 'Shadow Ball', 'Protect', 'Aurora Veil']); n++;
  assert.strictEqual(M.parseMon('# nothing here', 'X'), null); n++;
  // Snapshot: every set is legal data in Champions, the Mega Stone picks the Mega form, SPs within limits.
  assert.strictEqual(M.META_SNAPSHOT.mons.length, 10); n++;
  for (const mon of M.META_SNAPSHOT.mons) {
    const s = M.metaToSet(mon);
    assert.ok(E.getSpecies(s.species), 'species ' + s.species); n++;
    assert.ok(E.ITEM_NAMES.includes(s.item), 'item ' + s.item); n++;
    assert.ok(E.ABILITY_NAMES.includes(s.ability), 'ability ' + s.ability); n++;
    for (const mv of s.moves) { assert.ok(E.getMove(mv), 'move ' + mv); n++; }
    const tot = Object.values(s.sp).reduce((a, x) => a + x, 0);
    assert.ok(tot <= E.MAX_SP_TOTAL && Object.values(s.sp).every(x => x <= E.MAX_SP_STAT), 'SP ' + mon.name); n++;
  }
  assert.strictEqual(M.metaSpecies(M.META_SNAPSHOT.mons.find(x => x.name === 'Froslass')!), 'Froslass-Mega'); n++;
  const bl = M.parseBuilds(BUILDS);
  assert.strictEqual(bl.length, 2); n++;
  assert.deepStrictEqual(bl[0], {item: 'Choice Scarf', ability: 'Queenly Majesty', moves: ['Triple Axel', 'Power Whip', 'Zen Headbutt', 'Low Sweep'], usage: 20.7, teams: '6 of 29 teams', win: 55.9, record: '19-15'}); n++;
  assert.deepStrictEqual(bl[1].moves, ['Triple Axel', 'Power Whip', 'Protect', 'Taunt']); n++;
  assert.strictEqual(bl[1].win, 47.1); n++;
  assert.deepStrictEqual(M.parseNatures(PAGE), [{name: 'Adamant', pct: 56.8}, {name: 'Jolly', pct: 35.3}]); n++;
  assert.deepStrictEqual(M.parseSpreads(PAGE), [{sp: {hp: 2, atk: 32, spe: 32}, pct: 35.7}, {sp: {atk: 32, spd: 2, spe: 32}, pct: 5.4}]); n++;
  assert.deepStrictEqual(M.parseSpreads('<p>nothing</p>'), []); n++;
  assert.strictEqual(M.pikaName('Froslass-Mega'), 'Froslass'); n++;
  assert.strictEqual(M.pikaName('Tsareena'), 'Tsareena'); n++;
  // A resist berry: the cell shows the first hit, halved by the berry; later hits are kept for the tooltip.
  {
    const heat = M.metaToSet(M.META_SNAPSHOT.mons.find(m => m.name === 'Heatran')!), rilla = M.metaToSet(M.META_SNAPSHOT.mons.find(m => m.name === 'Rillaboom')!);
    const r = E.calcMoveVsDefender(rilla, heat, 'High Horsepower', E.defaultField(), E.defenderProfiles(heat))!;
    const h = r.hits[0];
    assert.ok(h.later && h.maxPct < 100 && h.later.minPct > 100, 'Shuca first hit ' + h.minPct + '-' + h.maxPct); n++;
    assert.strictEqual(h.ko!.n, 2); n++;
  }
  // Common spreads: each spread x nature goes to the column with the closest HP x Def (or SpD).
  {
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
    const u = M.spreadUsage({natures: [{name: 'Modest', pct: 80}, {name: 'Calm', pct: 20}],
      spreads: [{sp: {hp: 32, spa: 32, spe: 2}, pct: 60}, {sp: {hp: 2, spd: 32, spa: 32}, pct: 40}]}, 'Heatran')!;
    assert.ok(near(u.spd['32/0'], 48) && near(u.spd['32/0+'], 12) && near(u.spd['0/32'], 32) && near(u.spd['0/32+'], 8), JSON.stringify(u.spd)); n++;
    assert.ok(near(u.def['32/0'], 60) && near(u.def['0/0'], 40), JSON.stringify(u.def)); n++;
    assert.deepStrictEqual(M.topColumns(u.spd).map(e => e[0]), ['32/0', '0/32', '32/0+']); n++;
    // An in-between spread lands in the column with the closest bulk.
    const v = M.spreadUsage({natures: [{name: 'Modest', pct: 100}], spreads: [{sp: {hp: 32, spa: 32, spe: 2}, pct: 50}, {sp: {hp: 14, def: 18, spa: 10, spe: 24}, pct: 30}, {sp: {hp: 2, spa: 32, spe: 32}, pct: 20}]}, 'Heatran')!;
    const total = Object.values(v.def).reduce((a, b) => a + b, 0);
    assert.ok(near(total, 100) && v.def['32/0'] >= 50, JSON.stringify(v.def)); n++;
    // 14 HP / 18 Def Heatran: 180 HP x 144 Def is within ~1% of the 0/32 column (166 x 158), so no exact column is needed.
    assert.ok(near(v.def['0/32'], 30) && v.odd.length === 0, JSON.stringify(v)); n++;
    // Speed: base 77, neutral nature for Spe -> 77 + 20 + SP, most used first.
    assert.deepStrictEqual(v.spe.map(e => [e[0], Math.round(e[1])]), [[99, 50], [121, 30], [129, 20]]); n++;
    assert.deepStrictEqual(u.spe.map(e => e[0]), [99, 97], JSON.stringify(u.spe)); n++;
  }
  console.log(`meta: ${n} checks passed`);
}).catch(e => { console.error(e); process.exit(1); });
