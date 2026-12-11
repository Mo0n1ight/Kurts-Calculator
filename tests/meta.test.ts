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
  console.log(`meta: ${n} checks passed`);
}).catch(e => { console.error(e); process.exit(1); });
