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

Damage math and Champions data come from Smogon's damage calc (`@smogon/calc`, Champions mode). Sprites, learnsets, accuracy and move descriptions come from PokeAPI and are cached after the first lookup.

## Run

```
npm install
npm run dev        # browser at http://localhost:5173
npm run build && npm run app   # desktop window
npm run package    # Windows .exe in release/ (run on Windows)
```

`scripts/package-win.sh` builds the portable Windows folder from Linux without Wine.

## Updates and releases

GitHub Actions (`.github/workflows/build.yml`) builds the Windows app on every push to `main` and publishes it under Releases. Every Monday it also checks npm for a new `@smogon/calc` (Smogon's damage engine, which carries Champions balance changes). If there is one, it updates, runs `npm test`, commits the bump and publishes a new release. Download the newest zip from the repo's Releases page.
