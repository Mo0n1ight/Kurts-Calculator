# Kurt's Calculator

Themed after Kurt, the Apricorn ball maker from Azalea Town, with Slowking as the mascot.

A desktop damage calculator for Pokémon Champions: 10 attackers vs 10 defenders.

- **Attackers:** species, nature, Stat Points (66 total, 32 max per stat), ability, item, burn, and 4 moves with type, power, accuracy and description.
- **Defenders:** level 50 stat ranges at 0 SP, 0 SP +nature, 32 SP and 32 SP +nature, with Weak, Resist and Immune lists.
- **Matchup grid:** every attacker move vs every defender, one cell per Def/SpD spread. Physical moves use Def and special moves use SpD (Psyshock and similar moves follow the engine). Hover a cell for the full breakdown at 0 and 32 HP SP.
- **Field:** Singles/Doubles, weather, terrain, Gravity, Magic Room, Wonder Room, crit, Helping Hand, Atk/SpA stage, screens, Friend Guard, Stealth Rock, Spikes.
- **Flip teams** swaps the attacking and defending teams.
- **Type summary** for the attacking team: 4x weak, 2x weak, 2x resist, 4x resist, immune, and net, for all 18 types.
- Teams autosave, and can be saved or loaded as JSON.

## Older games and ROM hacks

The **Game** menu switches between Champions and 35 bundled games, each running on its own generation's damage mechanics with the game's own stats, types, moves and trainers:

- 32 games from [Dynamic Calc](https://github.com/hzla/Dynamic-Calc) (Gen 3-8: vanilla Emerald, FireRed, Platinum, HGSS, BW, B2W2 and hacks such as Emerald Kaizo, Renegade Platinum, Sacred Gold, Blaze Black 2 Redux, Inclement Emerald, Luminescent Platinum).
- Crystal Kaizo+, CK+ XP and Platinum Kaizo from [Emi's Calc](https://emi.dev/ck+/) (Gen 2 games use DVs, with no natures or abilities).

In these games every Pokémon has a level, EVs and IVs (DVs in Gen 2), defenders use their exact stats, and the matchup grid shows a normal hit and a crit. **Opponent** lists every trainer in the game: pick one (or step with ◀ ▶) to load their team as Team B. When a trainer's moves aren't listed, the default level-up moves for that level are filled in from PokeAPI and shown in italics.

The packs are a one-time pull, rebuilt with `node scripts/import-dynamic-calc.mjs` and `npx tsx scripts/import-emi.ts` (in that order). Both only parse the source data as JSON.

Damage math and Champions data come from Smogon's damage calc (`@smogon/calc`, Champions mode). Sprites, learnsets, accuracy and move descriptions come from PokeAPI and are cached after the first lookup.

## Nuzlocke tracker

The **Nuzlocke** page keeps one run per game: the boss order with level caps (Fight loads a boss as Team B), an encounter log by area, a dupes clause, and a graveyard where each fallen Pokémon gets a tombstone and an epitaph. **Fill from save** reads where each Pokémon was caught from the save loaded on the Pokémon Box page. Area lists in play order and boss placement come from [Nuzlocke Redux](https://github.com/Bassel-T/nuzlocke.app) (BSD 3-Clause, see THIRD_PARTY_NOTICES.md) and, for Crystal Kaizo+ and Platinum Kaizo, Emi's Calc, rebuilt with `node scripts/import-nuzlocke-routes.mjs`. Trainers by area come from Drayano's hack documents and the pret Gen 3 decompilations, rebuilt with `node scripts/import-trainer-areas.mjs <wiki clones> <pret clones>`. Met locations, evolution lines and level-ordered fallback lists come from PokeAPI's CSV data, rebuilt with `node scripts/import-routes.mjs`.

## Run

```
npm install
npm run dev        # browser at http://localhost:5173
npm run build && npm run app   # desktop window
npm run package    # Windows .exe in release/ (run on Windows)
```

`scripts/package-win.sh` builds the portable Windows folder from Linux without Wine.

## Updates and releases

The damage engine is Smogon's `calc/src` from github.com/smogon/damage-calc (the same branch calc.pokemonshowdown.com deploys from), copied into `vendor/smogon-calc/src`. `vendor/smogon-calc/SOURCE.json` records which commit it came from. Run `npm run update-engine` to pull the newest one.

GitHub Actions (`.github/workflows/build.yml`) builds the Windows app on every push to `main` and publishes it under Releases, one release per version (tag `v0.02`, from `version` 0.2.0 in package.json; bump the minor number for each new version, and 1.0.0 becomes v1.00). Pushes within a version refresh that version's download. The release notes are the newest section of [CHANGELOG.md](CHANGELOG.md). The app checks the latest release on launch and offers to install it (`electron/updater.cjs`). Every day it also checks Smogon's GitHub for engine changes. If there are any, it pulls them, runs `npm test`, commits the update and publishes a new release.
