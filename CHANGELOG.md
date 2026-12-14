# Changelog

Kurt's Calculator is in alpha testing. Versions count up as 0.02, 0.03 and so on until the first full release, 1.00, then 1.01, 1.02 and onwards. Each version below lists what changed since the one before it, and each has one download under Releases (tag `v0.02` and so on). The app checks for a newer version on launch and can install it for you.

## 0.37 (alpha, in testing)

- Card stats show held-item boosts: Choice Scarf on Speed, Choice Band on Atk, Choice Specs on SpA, Assault Vest on SpD, Eviolite on Def and SpD (not fully evolved Pokémon), and the halving Speed items (Iron Ball, Power items). The boosted stat is marked like a stat stage, and hovering it shows the plain value and why. Damage and speed badges already counted these.

## 0.36

- Trick Room swaps the speed badge colors again. Since 0.33 the dark "faster / slower than every spread" badges kept their color under Trick Room; now dark green and dark red swap like the rest.
- Type-changing abilities and moves: the damage grid's type tag now shows the type a move lands as, such as Water for Liquid Voice's Hyper Voice, Fairy for Pixilate, Dragon for Dragonize, Fire for Weather Ball in sun or with Mega Sol. The attacker cards do the same: each move's type tag and power show what it lands as with that Pokémon's ability and the current weather and terrain (hover for the usual type). The damage itself already used the new type and boost.

## 0.35

- Eelevate (Mega Eelektross) now shows its Ground immunity on the card's type chart, like Levitate, and counts as floating for Spikes and the Grassy Terrain heal. The damage grid already treated it as immune.
- Grid guide: the color legend above the defender grid moved into a Guide button. It opens a popup with every hits-to-KO color and what it means, what the numbers in each cell mean, and the speed badge colors. Click outside it or press Esc to close.
- Ability immunities checked across the Champions roster: Flash Fire, Bulletproof, Soundproof, Earth Eater, Sap Sipper, Lightning Rod, Water Absorb, Dry Skin, Volt Absorb, Levitate and Eelevate all block their moves in the grid, and the card's type chart shows the type immunities. Water Bubble (Araquanid) now shows Fire as a resist on the card; the damage grid already halved it.
- Ability descriptions: hover a card's ability to see what it does (in-game text plus a short effect from PokeAPI), like moves. Loaded once per ability and cached. Abilities PokeAPI doesn't have yet show just the name.

## 0.34

- Grassy Terrain: hits to KO now count its end-of-turn heal, 1/16 of max HP for grounded defenders (not Flying types, Levitate or Air Balloon, unless Gravity or Iron Ball grounds them). It works like Leftovers and stacks with it, and with sand the chip lands first. Its damage effects (Grass moves +30%, Earthquake and Bulldoze halved) were already counted. Gen 6 and later, and Champions.

## 0.33

- Speed badges against Pikalytics' Common Speed (Champions, Spread ranges): yellow now means the attacker's Speed falls inside the defender's Common Speed range, where it could go either way. Light green or red means faster or slower than that common range but not every spread, and dark green or red means faster or slower than every possible spread. Trick Room swaps green and red. Without Pikalytics data the badges work as before.

- Sand and snow: hits to KO now count end-of-turn weather. Sandstorm chips 1/16 of max HP each turn, except Rock, Ground and Steel types, Sand Veil, Sand Rush, Sand Force, Overcoat, Magic Guard and Safety Goggles. The chip lands before Leftovers heals, so a defender left at 1/16 or less falls that turn. In older games (Gen 3-8) the Snow setting is hail, which chips everything but Ice types the same way; Snow in Gen 9 and Champions does no chip. Rain Dish, Ice Body, Dry Skin and Solar Power are counted too. Sand's 50% SpD boost for Rock types and snow's 50% Def boost for Ice types were already in every damage number. The grid's note above the moves says when weather is counted ("sandstorm chip counted").

## 0.32

- Common spreads (Champions, Spread ranges, desktop app): the damage grid outlines in purple the 3 spread columns players use most for the defender, going by Pikalytics' ranked nature and stat point lists. Physical and special hits are counted apart, since they hit Def or SpD. Each column header lists HP, Def and SpD on their own lines, with the share of players next to Def (physical hits) and SpD (special hits), and hovering explains it. A "Common Spreads" switch by the HP / % switch turns the purple outlines off and on (saved); the header shares stay either way. Above the move list, "Common Speed" shows the range of the defender's 3 most common Speed stats from the same spreads and natures (for example 117-128), with each one's share, to compare with the attackers' Speed. Like the rest of the grid, it counts the defender's item (Choice Scarf, Iron Ball), ability, Speed stage and the field (Tailwind on its side, weather abilities, paralysis). Each Pikalytics spread goes to the column with the closest bulk: real HP times real Def (or SpD), with the nature counted (x1.1 when it boosts that stat, x0.9 when it lowers it). Pikalytics lists natures and spreads separately, so each spread is weighed with each nature by their shares. A top-3 spread whose bulk is more than 5% from every column (such as a far-off custom spread) also gets its own exact column at the right ("#2 · 14/18/0"), calculated with the most used nature.

## 0.31

- Resist berries (Shuca, Occa, Yache and the rest): the damage grid now shows the first hit as it lands, halved by the berry, so the % matches the hits to KO. Before, it showed the damage without the berry. Heatran's Shuca Berry against High Horsepower read 135-159% but "2 hits". A * marks these cells, and hovering one shows the later, unhalved hits too.

## 0.30

- Damage grid colors now show the KO class, each with a light gradient inside it: black = OHKO even through +2 Def/SpD, deep purple = through +1, purple = guaranteed OHKO, red = chance to OHKO, orange = guaranteed 2HKO, gold = chance to 2HKO, yellow = guaranteed 3HKO, pale yellow = chance to 3HKO, teal = guaranteed 4HKO, pale teal = chance to 4HKO, white = 5HKO or worse. The colors were checked against red-green colorblindness: the teals stay clearly apart from the yellows. The "chance to" colors blend toward their neighbors: a 90% chance to OHKO leans toward purple, a 10% chance leans toward orange. They change in five steps, one per 20% of chance, so each step is its own shade. The legend shows the classes (hover a swatch for its name), and hovering a black or deep purple cell says which boost it beats. The "All" overview uses the same colors.
- Window sizes: the page now fills windows of any shape. On a MacBook's taller screen (1512×982 and the like) or a portrait monitor, the extra height goes to the damage list instead of leaving an empty band at the bottom. On an ultrawide monitor, the page sits in the middle.
- Zoom: Cmd + and Cmd − on a Mac (Ctrl on Windows) make everything bigger or smaller, and the page scrolls when it's bigger than the window. Cmd 0 resets it. The app remembers your zoom.
- Mac: the app now has its menus (Kurt's Calculator, Edit, Window), so Cmd+C, Cmd+V, Cmd+A, undo and Cmd+Q work.
- Exact sets (Champions): defender cards are now laid out like attacker cards, with the nature up top and editable moves showing power and accuracy. With Exact sets on, both teams get the attacker card width, and the whole page is drawn about 10% smaller to make room.
- No more cut-off text on the cards: Pokémon names, abilities, items and move names now fit. A long name gets a slightly smaller font, and defender move names in the older games wrap onto two lines. The nature box can still cut off its +Atk/-SpA part.
- The damage list's Pokémon and move columns are wider, and the trainer search box uses the spare room in the header.
- Field panel: when it holds more than fits (Scarlet/Violet has the most toggles), it now scrolls. Before, its bottom options, Reset field included, were hidden under the damage list.
- Older games: attacker cards give move names more room (a slightly narrower stats table).

## 0.29

- Mac: there's now a download for Macs with Apple Silicon (M1 and later), KurtsCalculator-darwin-arm64.zip. On a Mac, the update button links to the new download instead of installing it.
- Moves: picking a move from the drop-down list now takes effect right away on every move slot. Before, picking from the list without typing could leave slots 2-4 on the old move until you pressed Enter.
- Moving cards: dropping a card on another card now swaps the two. Drag bench #7 over the Top 6 tab, drop it on #2, and #2 goes to the bench in #7's place. Dropping on the Top 6 / Bench 4 tab itself puts the card in that section's first empty slot.
- Clear: the Clear button now lets you pick cards. Click the cards to clear (on either team, top 6 or bench), then "Clear N picked". "Clear Team A" or "Clear Team B" empties one whole team, "Clear all" still empties everything, and Cancel or Esc backs out.
- Pikalytics builds (Champions, desktop app): click a card's Pokémon picture (it has a small ▾) to see that Pokémon's Pikalytics builds. Each build shows its item, ability, moves, share of teams and tournament win rate. Next to the builds are the most used natures and stat point spreads from ranked battles. Pick one of each and press Fill card. This works on attacker cards, and on defender cards in Exact sets. The builds load when you open the popup and are kept until you close the app.

## 0.28

- Unburden: a Pokémon with Unburden and no held item has its Speed doubled. Take the item off the card once it's used (a Grassy Seed, a Sitrus Berry) and the speed badges follow.
- Nuzlocke: Omega Ruby / Alpha Sapphire boss teams now use the game's real IVs (all 46 teams, from a dump of the game's trainer data), instead of assuming 31. For example, gym leaders have 20 and Steven has 30.
- Nuzlocke: Omega Ruby / Alpha Sapphire now has its regular trainers, 370 of them, each placed on its route (Route 102's Youngster Calvin, the gym trainers, Team Magma / Aqua Grunts and so on), with the game's real IVs, abilities, held items and moves. Omega Ruby shows Team Magma's grunts and Alpha Sapphire Team Aqua's. Trainers you can only fight after a later badge show up as a "later visit" row where the game reaches them.
- Nuzlocke: Sun / Moon and Ultra Sun / Ultra Moon now use the games' own trainer data, read from the games themselves: every boss and regular trainer has its real IVs, EVs, natures, abilities, held items and moves (Hala's Pokémon, for example, have 252 EVs in two stats). Regular trainers are on their routes, placed from Serebii's location pages: 283 in Sun / Moon, 358 in Ultra Sun / Ultra Moon.
- Nuzlocke: checked every main-series tracker against Serebii's location pages. FireRed/LeafGreen, HeartGold/SoulSilver, ORAS, Black/White and Black 2/White 2 agree with Serebii for nearly every trainer (the rest are the same place under another name, or identical grunt teams in more than one place).
- Nuzlocke: regular trainers added from Serebii, each on its route: 268 in X/Y (with the game's own IVs and moves), 439 in Brilliant Diamond/Shining Pearl and 297 in Scarlet/Violet (Pokémon, levels, moves and items; IVs assumed 31). ORAS gains Alpha Sapphire's Aqua Hideout grunts and Mauville's food court battles.
- Nuzlocke: trainers that had no place now get one from Serebii: about 170 more in HeartGold/SoulSilver, 230 in Black/White, 240 in Black 2/White 2 and 140 in Sword/Shield.
- Nuzlocke: the ORAS rival now reads "May / Brendan" instead of "Rival Rival", and Steven is listed as Champion.
- Nuzlocke: Sword / Shield trainers now use the game's real IVs and natures for 85 teams, including every gym leader, Hop, Bede, Marnie and Leon. Isle of Armor and Crown Tundra trainers still assume 31 IVs.

## 0.27

- Speed follows the field. Swift Swim (rain), Chlorophyll (sun), Sand Rush (sand), Slush Rush (snow / hail) and Surge Surfer (Electric Terrain) double Speed, Quick Feet raises it when statused, and Protosynthesis / Quark Drive boost it when Speed is the highest stat. The boosted Speed shows on the Pokémon card (▲, hover to see why), in the line above the grid, and in every faster / slower badge.
- New **Trick Room** toggle in the Field panel. The speed badges swap colors so green always means "moves first": under Trick Room the slower Pokémon goes first. The legend now reads moves first / depends / moves second.
- New **Tailwind** toggles in the Field panel, one for the attackers' side and one for the defenders' side (Speed x2).
- The All tab with all 10 defenders keeps each column at full width and scrolls sideways, so names and moves stay readable.
- Dark mode fixes: the defender headers in the All tab, the ± stage button and pop-up, and the HP / % switch now follow dark mode instead of staying white.

## 0.26

- New **HP / %** switch at the right end of the defender tabs above the matchup grid. It shows each cell's damage as HP numbers or as % of the defender's HP, and remembers your choice. Hovering a cell still shows both.
- New **Spread ranges / Exact sets** switch in the Defenders header (Champions). Exact sets gives each defender card the same editable nature, ability, item and SP table as an attacker, and the grid calculates against that exact set (Damage and Crit columns) instead of the 8 spread columns. Pairs well with Meta Top 10, which loads real spreads.
- New **All** tab above the grid (Exact sets, and in the classic games): every defender side by side in one view, each column ranking the attackers' moves from most to least damage against that defender. Each row shows the attacker with its speed badge, the move with its type and whether it hits Def or SpD, the damage range (HP or %) and hits to KO. Shows the top 6 defenders, or all 10 with the bench. Click a defender's name to open its full grid.
- **Steely Spirit** (an ally's x1.5 to Steel moves) now works in Champions and shows in the Field panel there.

## 0.25

- New **Meta Top 10** button in the Defenders header (Champions). It fills the defending team with the 10 most used Pokémon in VGC 2026 Reg M-D on Pikalytics, each with its most common build: item, ability, moves, and the ladder's top nature and SP spread. A Mega Stone loads the Mega form. The desktop app pulls the current list from Pikalytics each time you press it. If it can't reach Pikalytics, it uses the copy saved with this version (2026-12-11) and says so above the Defenders.
- The Showdown button is now called **Import / Export**. It still pastes a team in from Pokémon Showdown or copies one out.

## 0.24

- Stat stages now change the numbers you see. A boosted or lowered stat shows its in-battle value on the Pokémon card (green for up, red for down; hover for the value before the stage), in the defender's stat table and header above the matchup grid, and in the grid's column headers.
- The speed comparison uses stages too, so a +1 Speed Pokémon shows its new Speed and what it now outspeeds.
- Weakness, resistance and immunity boxes no longer get cut off. They keep the same W / R / I look, but each box's width now follows how many types it holds, so even Steel types with ten resistances fit in three rows or fewer, in every game and window size.
- Stat stages moved behind a small ± button in the corner of each stat table. It turns green while any stage is set, and boosted numbers carry a ▲ or ▼.

## 0.23

### Paste teams from Pokémon Showdown
- New Showdown button at the top. Paste a team copied from Showdown's Teambuilder (Import/Export) and put it in Team A or Team B. In Champions mode, the EVs are read as stat points. In other games, EVs, IVs and levels come along. Names the game doesn't know are listed, so nothing is dropped silently.
- The same box copies Team A or Team B out as Showdown text, ready to import there.

### Stat stages on every Pokémon
- Each card, attacker or defender, now has its own stat stages for Atk, Def, SpA, SpD and Spe, from -6 to +6. A Swords Dance attacker, an Intimidated defender or a +1 Speed Dragon Dance user each keep their own stages, and the Speed order uses them too. Raised stages show in green, lowered in red, and × clears them.
- This replaces the Field panel's single "Atk/SpA stage", which only went from -2 to +6 and applied to every attacker at once.

### More in the Field panel
- Fainted allies (0–5): Last Respects gains 50 power for each, and Supreme Overlord gives 10% more for each. Before, Last Respects was always 50 power and Supreme Overlord never boosted.
- Times hit (0–6): Rage Fist gains 50 power for each hit. It was stuck at 50 before.
- Charge: doubles the attacker's next Electric move.
- In the main-series games that have them: Flower Gift, Battery, Power Spot and Steely Spirit from an ally, and the four Ruin abilities on the field. Champions doesn't have these, so they don't show there.

### Real IVs for X/Y
- X/Y's bosses now have the game's own IVs, from a dump of Pokémon X's trainer data, instead of 31 in every stat. Gym Leaders, the Elite Four and Serena/Calem have 18, Diantha and AZ 25, Lysandre 22, and Shauna, Tierno and Trevor 15. Olympia's Meowstic is the exception, at 30.
- The other Gen 6–9 games still assume 31 IVs and neutral natures, because their data doesn't include them. The Sources panel on the Nuzlocke page now says so for each of those games.
- Gen 1–5 games were already using each game's own IVs (HeartGold/SoulSilver's Lance and Elite Four have 30, for example).

## 0.22

### One game picker, and blind runs
- The Game menu at the top now decides the Nuzlocke tracker's areas too. The tracker's own "Areas from" picker is gone, except for a "Gen N" pick or a hack with no area list. A run saved with another game's areas gets a "Use this game's areas" button.
- The Game menu no longer has the "Any game of Gen N (no trainers)" choices. If you had one picked, the app moves you to that generation's newest main-series game (Gen 4 goes to Platinum), and your Nuzlocke run comes with you.
- New Blind run switch in the Nuzlocke tracker: every trainer's and boss's team stays hidden until you beat them. Each has a Peek button. Level caps still show.

### Boss order fixes
- HeartGold/SoulSilver (and Rocket Gold): Champion Lance is back after Karen. His Lv 40 one-Dragonite team, where he fights beside you, now sits at the Rocket Hideout tag battle.
- Platinum: the Lv 69 Elite Four rematch no longer takes the first League run's place.
- Black 2/White 2: the post-game Colress, Elite Four and Iris teams no longer land in the main story. When the game data lacks a fight the list names (like the tournament Colress), that label stays empty, so a later, stronger team doesn't fill it.
- Post-game battles placed by level no longer split the Elite Four and Champion.
- The order check now also flags a boss far stronger than the next few bosses, which is how the Lance problem looked.

## 0.21

### Rival battles before you pick a starter
- When no starter is logged yet, all three versions of a rival battle (one per starter you could pick) now sit together at that fight's place. Before, the spare versions were taken by the list's next rival label or scattered by level, so a Lv 21 Azalea rival could show up at Burned Tower. This affects Storm Silver, Sacred Gold, HeartGold/SoulSilver and other games whose rival teams depend on your starter. Once a starter is logged, only the matching version shows, as before.
- Yellow's rival has three teams for each fight after Cerulean, depending on what his Eevee evolved into. The three now sit together at that fight. Before, the Pokémon Tower, Silph Co. and final Route 22 versions were spread across several places, with two Route 22 teams showing up before Blaine.

## 0.20

### Storm Silver / Sacred Gold battle order
- Rival battles no longer pile up at the top of the Nuzlocke page. Their names end in "- Starter 3", which was being read as a place called "Starter".
- Rocket executives and other trainers that share a name now go to their places weakest first. Storm Silver numbers some of them out of story order: "Executive Proton" is a Lv 73 post-game team, and "Proton2" is the Lv 18 Slowpoke Well one. Before, the post-game teams landed at Slowpoke Well and early in the run.
- The document's "Team Rocket HQ" is now recognized as the list's Rocket Hideout, so those executives sit at Mahogany instead of in a separate row.
- The same fixes apply to HeartGold/SoulSilver, Sterling Silver, Rocket Gold and other games that use these lists.

### Battle order checked in every game
- Every game's Nuzlocke page now passes an automated order check: no boss far stronger or weaker than the bosses around it, and no battles-only or later-visit row out of step with the run. The 19 main-series games all pass. The few flags left are correct, like Red at the end on Mt. Silver and the Pokémon Tower rival right after Celadon.
- A rematch or stronger boss in an early place (the final Route 22 rival, a captain's rematch at their trial site) now goes where its level belongs, not at the place's first visit. Lv 1 and Lv 5 placeholder teams that some hacks include no longer stand in for real bosses.
- More place names now match the lists, including "Pokemon" vs "Pokémon", "The Lost Tower", FireRed's Sevii Island routes and caves, Platinum's Seven Stars Restaurant, Route 219 and Galactic HQ, and Kanto Victory Road.
- Battles-only places that also host post-game trainers (Nimbasa's Big Stadium, Battle Subway) split them into a later-visit row. Later-visit rows sit right before the list's later boss at that place, such as Viridian City's gym trainers before Giovanni.

## 0.19

### Dark mode
- An Espeon and Umbreon switch sits beside "Azalea Town workshop" at the top: Espeon for the usual light look, Umbreon for dark mode (night-blue panels with gold highlights). Every page follows it, and your choice is kept the next time you open the app.
- Light mode gets a new Azalea Town look: azalea-blossom magenta for the top bar, blush panels, Espeon's lilac for highlights (the next battle, selected cards, open trainer lists) and its forehead-gem red for the action buttons.

### Later-visit trainers on the Nuzlocke page
- Trainers in an early place who are only fought on a return trip (Black's Route 1 Rangers, the Dreamyard's scientists, Goldenrod's Radio Tower grunts and the Kimono Girls in Storm Silver / Sacred Gold) no longer sit with that place's first visit. They get a "later visit" row of their own, placed where the game's trainers reach their level. It has a trainer button only: your encounter stays with the first visit.
- A trainer counts as a later visit when their ace is well above the game's progress at that point (more than 10 levels, or 35%, above the trainers before it). Bosses keep their own cards in the boss order, as before. Post-game routes listed after the league stay where they are.

## 0.18

### Six more mainline games, from the games' own data
- Red/Blue, Yellow, Gold/Silver, Crystal, Ruby/Sapphire and Diamond/Pearl join the game list, with every trainer's full team read from the pret disassemblies (the games' own data, github.com/pret): 3,365 trainers in all, each loadable as Team B and listed on the Nuzlocke page where they stand.
- Teams are built the way each game builds them: Gen 1 movesets are worked out level by level like the game does, with the gym leaders' and Elite Four's special moves (Brock's Onix knows Bide, Lorelei's Lapras knows Blizzard); Gen 2 uses each trainer class's own DVs and listed moves and items; Gen 3 and 4 get their natures and IVs from the same formulas the games use.
- Rivals are numbered by fight with all three starter versions (Rival Silver 1 to 7, Rival Blue 1 to 12, Brendan and May), so picking your starter shows only the right team.
- Phone and gym rematches stay in the calc's trainer list but don't crowd the Nuzlocke page.

### X/Y through Scarlet/Violet: boss teams on the Nuzlocke page
- X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon, Ultra Sun/Ultra Moon, Sword/Shield, Brilliant Diamond/Shining Pearl and Scarlet/Violet now have trainers: every gym leader, Elite Four member, champion, rival and villain team from Nuzlocke Redux's data (github.com/domtronn/nuzlocke.data), 385 battles in all, with moves, abilities and held items. Sword/Shield also gets its full trainer list from the game's own data.
- Natures and IVs for these seven games aren't in that data, so their Pokémon are set to a neutral nature and perfect IVs. Check the in-game summary if a close calc depends on it.

### Game list and the Nuzlocke page
- The game picker now lists the 19 main-series games with trainers first, in release order, then ROM hacks by generation, then the "any game of a generation" entries (all Pokémon and moves, no trainers).
- Opening the Nuzlocke page for a "Gen N" entry, or for a different game than the list you picked, now shows a button to switch to the game that has that list's trainers. Your run comes with you.

### Every boss in the boss order
- A check of all 19 main-series games found 45 boss battles in the Nuzlocke lists that didn't match a trainer. All are fixed, except a few that aren't trainer battles at all (Scarlet/Violet's Titans, which are wild Pokémon, and Eusine, who only battles in Crystal). Fixes include:
  - Different spellings: Erica and Erika, Valeria and Valerie, Barry where Platinum's data says Cedric, Hugh where Black 2/White 2's says Rival.
  - Bosses fought far above or below the one before them: Janine, Cyrus, Ghetsis, Aliana, Peony and the Alola captains.
  - Gold/Silver/Crystal's Team Rocket executives, who have no names in the game's data: matched by where they're fought, the Rocket Hideout or the Radio Tower.
  - Double battles like "Faba & Employee" are no longer matched to the solo fight, and "Lysandre" no longer matches someone fought at Lysandre Labs.
- The Unova lists had a second Caitlin where the E Room is Marshal's. It's fixed in every Black/White and Black 2/White 2 list, including Blaze Black, Volt White and their Redux versions.
- These fixes also cleared most unmatched bosses in ROM hacks, such as Renegade Platinum (33 down to 0), Sacred Gold / Storm Silver (15 to 0) and Blaze Black 2 (25 to 3).

### Trainers in towns with no wild Pokémon
- Places with trainers but no encounters (Pewter City's gym, Mauville City, Nimbasa City, Opelucid City, the Seven Stars Restaurant and others) weren't in the encounter lists, so their trainers didn't show. Each now gets a "battles only" row, placed just before the list's boss battle there or by its trainers' levels.
- Ruby/Sapphire places more trainers on their maps, including Team Magma's on Mt. Chimney.

### Natures fixed in Emerald and FireRed
- 83 Emerald and 160 FireRed teams had a wrong nature on a Pokémon (mostly teams with two of the same Pokémon, where the second copied the first). They now match the nature the game actually gives.

## 0.17

### How to catch each encounter
- Each Pokémon card in an area's encounter list now shows how it's caught, as an icon beside its level and rate: a tall grass patch, 🦇 cave floors, 🌊 surfing, 🎣 fishing (with O, G or S for the Old, Good or Super Rod), a cracked Rock Smash rock, 🌳 Headbutt, 🍯 honey trees, 🐝 swarms, 📡 Poké Radar, 🤿 diving, 🎁 gifts, 🥚 eggs, ⭐ static encounters, 🔄 trades and 💨 roaming Pokémon. Hover an icon for its name.
- A Pokémon found more than one way gets one line per way, each with its own icon, level and rate (for example Surskit at Lake Verity, Lv 4 in grass and Lv 20 surfing).
- Where the methods come from: Platinum Kaizo from the official sheet's Encounters tab, Emerald Kaizo from the EK Mastersheet, Renegade Platinum, Sacred Gold / Storm Silver, Blaze Black / Volt White and Blaze Black 2 / Volt White 2 Redux from Drayano's own documentation, and the official games from PokeAPI. Hacks that share an official game's area list use that game's methods.
- Gifts, eggs and legendaries that the documents don't list in a table may still show without an icon.

## 0.16

### More room for encounters when the boss order is folded
- Folding the boss order now widens the Pokémon column instead of Status, and each area shows as many of its wild Pokémon as fit before the "+N".

## 0.15

### Boss order can be folded away
- The ◂ button on the Boss order panel folds it into a thin strip, so the encounter list and the next battle get more room. ▸ brings it back, and the app remembers your choice.
- The Next battle header keeps its Fight in calc button whole: a long trainer name is shortened instead.

### Emerald Kaizo rebuilt from its documentation
- The old Emerald Kaizo data (from Dynamic Calc) had split most teams by level. For example, Roxanne showed up as two trainers, one with her four Lv 14 Pokémon and one with her two Lv 15 Pokémon. Every battle is now rebuilt whole from the EK Mastersheet: 460 battles instead of 922 broken pieces.
- The rival fights come from Rival Teams, all six versions: May or Brendan, for each starter. Picking your starter in the Starter row shows only your rival's team.
- Battles are listed in the Mastersheet's order, under the place they happen. Gyms show their gym (Rustboro Gym, Mauville Gym), and places you come back to get a "battles only" row at that point in the run.
- The encounter list now comes from the Mastersheet too, with each area's grass, cave, surfing, fishing, Rock Smash and diving Pokémon. Areas it was missing are added: Route 104 North, Route 112 North, Mt. Chimney, the Aqua Hideout and the Sealed Chamber.
- Abilities follow EK Learnsets where the hack changed them. Natures, items and moves follow the Mastersheet.

### Platinum Kaizo wild Pokémon checked against the sheet
- Every area's grass, surfing and fishing encounters were compared with the official sheet's Encounters tab: 70 of 79 areas matched, and the other 9 now follow the sheet.
- Iron Island gains its outside area (Delibird, Sudowoodo, Gallade, Steelix, Scizor, Arcanine and more). Lake Verity adds its later Snorunt and Gyarados, and the Old Chateau adds Mismagius.
- Route 215 has Staravia instead of Pidgeot and Lombre, and its Lickitung is Lv 42. Geodude (Ravaged Path), Tyrogue (Oreburgh Gate), Misdreavus (Amity Square), Shellos (Pastoria City) and Xatu (Route 212) were removed because the sheet doesn't list them there.
- Encounter rates and the lowest grass levels follow the sheet too. Honey trees, Rock Smash, gifts and trades are unchanged, because that tab doesn't list them.

## 0.14

### Platinum Kaizo checked against the full official sheet
- All 482 battles were compared with the official Platinum Kaizo Docs sheet itself (its split tabs, Roark Split through Elite Four Split). Every team matches: Pokémon, levels, natures, abilities, items and moves.
- All 505 species match the sheet's Personal tab: base stats, types and abilities.
- Every battle now sits where the sheet says it happens, in the sheet's order. The Elite Four, Cynthia and the last Barry are in the Pokémon League (not Victory Road), and Fantina is in Hearthome Gym Room #7.
- Places the story comes back to get their own row at that point, showing only those battles: for example Oreburgh Gym after Oreburgh Mine, Jubilife City in Gardenia's split, and Lake Verity in Candice's split. These rows say "battles only" and don't count as encounters.
- The encounter areas follow the sheet's Encounters tab. The hack moves some of them: Routes 218 and 219 come early, and Sunyshore City (Volkner) comes before Team Galactic's HQ.

## 0.13

### Platinum Kaizo checked against its documentation
- Every one of the 482 battles in the Platinum Kaizo Docs (the official sheet, read through Owakeningowl's battle-by-battle copy) was compared with the calc's data, which came from Emi's Calc and turned out to be an older version of the hack.
- 439 battles matched. 38 teams had changed and now follow the docs: Celestic Town Cyrus (Lv 56-57, Rotom-Frost), the Galactic HQ fights, Mars and Jupiter at Spear Pillar, the final Cyrus (all Lv 100), the final Barry (Staraptor instead of Swellow), the Iron Island tag battles and more.
- 5 battles the old data didn't have were added: Maid Yoki, Veteran Grant, and the Lv 100 Route 212 Rangers.
- Items, abilities, natures and moves follow the docs on 100 more Pokémon.
- Sources now links the official Platinum Kaizo Docs and the battle-by-battle sheet.

## 0.12

### Trainer data checked against the games
- **Teams are whole again.** Several games' data (Emerald, FireRed and most hacks without trainer ids) split a team whose Pokémon differ in level into separate trainers: Emerald's Victory Road Wally came out as four. They're regrouped by party slot.
- **Emerald and FireRed match the games exactly**, checked against the pret decompilations' party data. Teams with two of the same Pokémon (Black Belt Koji's two Machoke) get the missing one back. All 853 Emerald teams match.
- **Trainers the story never battles are left off the Nuzlocke page**: Emerald's Red with a Lv 5 Charmander, Leaf and the Battle Frontier brains, and FireRed's leftover Hoenn gym leaders.
- **Emerald and FireRed trainers sit on their real map**, read from the games' own scripts. Gym leader rematches no longer show up in the boss order (they're under All trainers).
- Storm Silver, Renegade Platinum and Blaze Black teams were compared with Drayano's trainer documents: 97 to 99% match.

### Nuzlocke page
- **Platinum Kaizo's areas are in play order** (Emi's data listed towns, then routes, then dungeons), so its gyms and Barry fights come in the right order. Gyms are matched to their city (Oreburgh Gym is in Oreburgh City, not Oreburgh Gate).
- Boss matching prefers the fight in the list's area, and allows a slightly weaker team after a rival (Mauville's Wally after the Lv 20 rival).
- **Sources button** in the top bar: links to where each game's teams, areas and trainer locations come from, a search for the hack's documentation, and a link to report a mistake.

### Top bar
- The update button just reads "⬆ v0.12", so the other buttons no longer wrap onto two lines.

## 0.11

### Nuzlocke page
- **The starter is picked in the encounter list's Starter row**, which now offers the game's three starters. The rival teams follow whatever is logged there. The top-bar picker only shows for area lists without a Starter row.

### Updates
- **No console window while updating.** The app restarts with the new code whenever Electron itself is unchanged; the program file only differed by its version number before, which sent every update down the slower path. When Electron does change, the copy script now runs hidden.

## 0.10

### Nuzlocke page
- **Pick your starter** (the three sprites in the top bar) and only the rival teams you'll actually face are listed, in the boss order and the area trainer lists. The rival takes the starter strong against yours, except Bianca (Black/White), Shauna, Hau and Hop, who take the weak one. Click the starter again to see every team.
- Works out each rival team's starter from the team itself, a label in its name (Emerald Kaizo's "|Marshtomp|", Inclement Emerald's "BrendanRoute103Torchic") or its slot number (Crystal Kaizo+'s Victory Road teams). Covers 33 of the 35 games with trainer data; Royal Sapphire and Crystal Kaizo+ XP keep the old variant list.
- The encounter popup now opens right under its area instead of further down the screen when the window isn't full size. The move picker on the calc page had the same fix.

## 0.09

### Updates
- **Fixed: Update and restart could leave a "find" console window open and never reopen the app.** The new version's app code is now copied in while the app is still open, then the app restarts itself. No console window and no waiting loop.
- Only when Electron's own files change does a short batch script finish the copy after the app closes, and it no longer waits on `tasklist`.
- `update-log.txt` next to `KurtsCalculator.exe` now records every step.

## 0.08

### Updates
- **Fixed: Update and restart could close the app without updating it.** The update is now downloaded and unpacked while the app is still open (with Windows' own tar), so a problem shows as a message instead of a closed app. The button shows each step (Downloading…, Unpacking…, Restarting…).
- After the app closes, a plain batch script waits for it to exit, copies the new version in (retrying while Windows still holds files) and reopens it. It replaces the hidden PowerShell script, which antivirus software can block.
- Each update writes `update-log.txt` next to `KurtsCalculator.exe`, so a failed update can be diagnosed.
- The update popup links to the GitHub release in case the app doesn't reopen.

## 0.07

### Nuzlocke page
- **Trainers by area for Gen 3 games**, read from the pret decompilations' map scripts (pokeemerald, pokefirered): Emerald, FireRed and the hacks built on them (Emerald Kaizo, Inclement Emerald, FireRed Omega and others). Inclement Emerald's trainers are matched by the game's own trainer names.
- Same-named trainers now match first fights before rematches.

## 0.06

### Nuzlocke page
- **Every trainer by area.** Areas with trainers get a **⚔** button showing how many are left to beat. It opens each trainer with their Pokémon (sprites and levels), a Beaten tick, **Team** for full sets (moves, items, abilities, stats) and **Fight in calc**. Covered games:
  - Storm Silver, Sacred Gold, HGSS and the HG-Engine hacks; Renegade Platinum and Platinum; Blaze Black and Volt White (from Drayano's trainer documents).
  - Crystal Kaizo+ and Platinum Kaizo (every trainer).
  - Black / White 2 and their hacks, and Emerald Kaizo (the trainers whose data names their area).
- Bosses the area list doesn't place (like Storm Silver's first rival fight) now go right after the area they're fought in, when it's known.
- Pokémon sprites everywhere now load straight from PokeAPI's image library, so they show up faster, and Pokémon the current game doesn't have get sprites too (no more letters).

### Fixes
- Area matching no longer confuses Route 2 with Route 204.

## 0.05

### Nuzlocke page
- **Areas in real play order** for 59 games, with the encounters each game actually has, from Nuzlocke Redux's data. That covers the official games and ROM hacks like Storm Silver, Sacred Gold, Renegade Platinum, Inclement Emerald, Emerald Kaizo, Blaze Black 2 / Volt White 2 Redux, Radical Red and Unbound. Each calc game picks its list automatically, and **Areas from** switches it.
- Crystal Kaizo+ and Platinum Kaizo use Emi's Calc data, so the encounter picker also shows each Pokémon's level and encounter rate.
- Boss battles sit where that game places them, and the boss order follows the same order. The calc game's own trainer for each fight is matched by name (Sage Li, Ethan and Lyra, Eusine and the like are found too). Fights a list names but the calc has no team for are shown as a plain label.
- Runs from 0.03 and 0.04 keep their encounters: areas are now matched by name, so switching lists keeps what you logged.

## 0.04

### Nuzlocke page
- **Next battle** panel on the right: the next unbeaten boss's whole team, with sprites, levels, types, items, abilities, natures, moves (type and power) and actual stats. Click any boss in the boss order to preview their team there instead. **Fight in calc** loads them as Team B.
- Boss battles in the encounter list are now taller cards with the full team, so you can prepare without leaving the page. Beaten bosses shrink to one line, with **Show team** to look again.
- Each area's Pokémon cell shows that area's encounters as sprites. Click it to pick from a grid of them (dupes are greyed out and tagged), or search for any other Pokémon for gifts, trades and hack changes. Picking one marks it Caught.

## 0.03

### Nuzlocke page
- A new **Nuzlocke** button in the header opens a run tracker. Each game in the calc keeps its own run, saved on your computer.
- **Boss order:** the game's gym leaders, Elite Four, champion, rivals and villain team bosses, in order of their strongest Pokémon's level. Tick bosses off as you beat them, move them up or down, hide ones you won't face, and filter rival teams by starter. **Fight** loads a boss as Team B in the calculator.
- **Level cap:** the header shows the next unbeaten boss and their ace's level. Your Pokémon over the cap are marked in red.
- **Encounters:** one row per area, in rough game order, for every official game from Red/Blue to Sword/Shield (ROM hacks use their base game's areas). Each area's own wild Pokémon are offered first. Statuses are Caught, Dead, Failed / fled and Skipped. Add your own areas for gifts and static encounters.
- **Dupes clause:** a catch from an evolution line you already have is flagged as a dupe.
- **Fill from save:** reads where each Pokémon was caught from the save loaded on the Pokémon Box page (Crystal and Gens 3-7) and fills in the log. Reloading a newer save keeps your marks, because each Pokémon is matched by its personality value, so levels update and nothing is overwritten.
- **Graveyard:** setting a Pokémon to Dead opens its tombstone. Write who it fell to, the move, and an epitaph (or roll a suggestion), then lay it to rest. Fallen Pokémon also show as tombstones on the Pokémon Box page.

### Fixes
- Gen 4 nicknames now show periods correctly ("Mrs. Beefy", not "Mrs- Beefy").

## 0.02

### Versions and updates
- Versions are now 0.02, 0.03 and so on (1.00 at the first full release), shown next to the title. One release per version replaces the old per-build releases.
- The app checks GitHub for a newer version when it starts and every six hours. A green button in the header shows the new version and its changes, and **Update and restart** downloads it, copies it over the app folder and reopens the app. Your teams, presets and settings are kept.

### Pokémon Box page
- A new **Pokémon Box** button in the header opens a separate page, so the calculator's species boxes stay clean.
- Reads saves from Gens 1-4 and 6-7: Red/Blue/Yellow, Gold/Silver/Crystal, Ruby/Sapphire/Emerald/FireRed/LeafGreen, Diamond/Pearl/Platinum/HeartGold/SoulSilver, X/Y/Omega Ruby/Alpha Sapphire and Sun/Moon/Ultra Sun/Ultra Moon (3DS saves must be the decrypted main file from Checkpoint or JKSM). Tested on Red, Yellow, Gold, Crystal, Emerald, Sapphire, Storm Silver and Ultra Moon saves. Gen 1-2 DVs and stat experience convert to the calc's IVs and EVs; Alolan forms and Gen 4-7 alternate forms are kept.
- Gen 5 saves (Black/White, Black 2/White 2) and their hacks: Blaze Black/Volt White, Blaze Black 2/Volt White 2 (and Redux), Vintage White (and Plus), Cascade White 2, Pitch Black 2 and White 2 Kaizo.
- ROM hacks: hacks that keep the original numbering read as their base game (Storm Silver tested; Sacred Gold, Sterling Silver, Renegade Platinum, Platinum Kaizo, Emerald Kaizo, Crystal Kaizo+ and the Gen 6-7 hacks use the same layouts). Hacks that renumber things use their own index tables, taken from Dynamic Calc: Garbage Gold Deluxe and Rose Gold (HG-Engine, with their moved save blocks), and Inclement Emerald (pokeemerald-expansion, with its packed Pokémon data). Pick the hack as the game before loading its save.
- Not readable yet: Luminescent Platinum (a Switch BDSP save) and Gen 3 hacks built on CFRU or other expanded engines, such as Radical Red.
- `npm test` now also checks the save readers, with built-in test saves for Gen 5, HG-Engine and Inclement Emerald. The page shows the party and every box with sprites, nicknames and levels.
- Click a Pokémon to see its nature, ability, item, moves, IVs, EVs and its real stats in the current game. Add it to any Team A slot (click a slot first to choose), double-click to add it straight away, or put the whole party in Team A at once.
- Saved Pokémon (presets): save any boxed Pokémon, or all of Team A, to a list that works across every game, with search. Click to view, double-click to add to Team A.
- The last loaded save and the saved Pokémon are kept between sessions.
- Save data tables (species, moves, items, abilities, growth rates and the Gen 3 species order) come from PokeAPI (`scripts/import-save-data.mjs` builds `src/data/savedata.json`).

### Fixes from alpha testing
- Changing an attacker's species now clears its four moves, so a new Pokémon never keeps the old one's moveset. Ability resets to the new species' first ability; nature, stat points and item stay.
- Move rows on attacker cards show power and accuracy (a dash means the move never misses). The P/S category letter is gone; power is colored red for physical, blue for special and grey for status.
- The move box has its own scrolling list. With nothing typed it shows every move the Pokémon can learn; typing narrows it. Each option shows type, category, power and accuracy. Arrow keys and Enter pick, Esc cancels.
- The "depends" speed badge is now yellow, so fast (green), depends (yellow) and slow (red) are easy to tell apart.
- Speed badges count held items that change the Speed stat: Choice Scarf (×1.5), Iron Ball, Macho Brace and the Power items (×0.5), Quick Powder on Ditto (×2). Choice Band and Choice Specs were already counted in damage.
- Hits-to-KO counts include the defender's item: Leftovers and Black Sludge heal 1/16 between hits (Black Sludge hurts non-Poison types), Sitrus, Oran, Berry Juice and the Gen 2 Berry and Gold Berry heal once at half HP, the Figy family heals at their generation's threshold, and resist berries (Colbur, Haban and the rest) only soften the first hit. Damage per hit is shown without the item. A note after "status / no-effect hidden" says which item is counted. The Leftovers result matches Smogon's own end-of-turn KO chance.
- Accuracy matches the game you pick: each generation's own values from Pokémon Showdown's per-generation data (for example Blizzard is 90 in Gen 1, 70 later), Champions' changed moves (Rock Slide 95, Make It Rain 95, ...), and the ROM hack's own accuracy where its data lists it (Vintage White Plus, Crystal Kaizo+, Crystal Kaizo+ XP, Platinum Kaizo). Other hacks use their base generation's values. Built by `scripts/import-accuracy.mjs` and `scripts/import-pack-accuracy.mjs`.

### Art
- Kurt (Ken Sugimori's official art) leans out of the top-left of the header, replacing Slowking. The Attackers title moved right to make room.
- Kurt's seven Apricorn balls (Level, Lure, Moon, Friend, Love, Heavy, Fast) sit next to Flip teams. On long game names the strip clips its last ball so nothing else shrinks.

### Games
- 35 older games and ROM hacks alongside Champions: the 32 Dynamic Calc games (Gens 3-7), plus Crystal Kaizo+, Crystal Kaizo+ XP and Platinum Kaizo from Emi's calc. Every trainer loads as Team B with one click, and default level-up moves fill in when a trainer's moves aren't listed.
- Every official generation, Gens 1-9, as its own game. A future Gen 10 appears automatically once Smogon's engine adds it.
- Classic mode for these games: levels, EVs, IVs (DVs in Gens 1-2), exact defender stats with a crit column, and the Gen 1-2 Special stat.
- Badge boosts for Team A: Gen 3 stat badges (×1.1) and the Crystal Kaizo+ stat and type badges (×1.125), which match Emi's calc.
- Hack mechanics: Fairy is added only when a hack uses it, -Glitched forms keep their types, and Rotom appliance forms use Dynamic Calc's types and stats.

### Accuracy checks
- The damage formula was checked for every generation against the games' documentation and the tools we pulled from (Smogon, Dynamic Calc, Emi's calc): 30,000 damage calcs (every roll) and 180,000 stats match. The write-up is in the Claude Doc "Kurt's Calculator: damage formula check by generation".
- Pokémon sprites are trimmed and re-centered so every sprite fills its slot the same way.
- `npm test` runs about 331,000 checks: every trainer Pokémon in every game resolves and calculates.
- Known gap: Cascade White 2's custom mechanics (1.35× Plates, its Heatproof, Toxic Boost, Hail Defense boost, Corrosion and Dream Eater changes) are not modelled yet.

### Updates and builds
- The damage engine is Smogon's damage-calc, tracked from GitHub master. GitHub Actions checks for engine changes every day at 7 AM Arizona time, tests them and publishes a new build.
- Windows builds are published under Releases on every push.

## 0.01 (first builds, December 7, 2026)
- Pokémon Champions 10 vs 10 calculator on a fixed 1920×1030 screen: six per side with a bench of four, drag to reorder.
- Attacker cards with stat points, natures, legal abilities and weak/resist/immune lists. Defender cards with every HP and Def/SpD investment.
- Per-defender matchup grid ordered frail to bulky: hits to KO with odds, HP damage per hit, heat colors and speed badges.
- Field panel (singles/doubles, weather, terrain, screens, hazards, boosts) and a Team A type summary.
- Kurt's Calculator theme with Azalea Town colors.
