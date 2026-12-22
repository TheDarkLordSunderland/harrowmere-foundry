# Hold the Line at Harrowmere, for Foundry VTT

A game system for Foundry VTT version 14 (works on 13 too). One install holds the rules, the sheets, the siege board and the whole adventure.

## Install

**If you host Foundry on your own computer**
1. Close Foundry.
2. Find your user data folder (Foundry's setup screen, Configuration tab, "User Data Path").
3. Unzip `harrowmere-foundry-v1.0.0.zip` into `Data/systems/`. You should end up with `Data/systems/harrowmere/system.json`.
4. Start Foundry. "Hold the Line at Harrowmere" appears under Game Systems.
5. Create a world with that system and launch it as the GM.

**If you rent a server (The Forge, Molten, ForgeVTT and so on)**
Upload the unzipped `harrowmere` folder into `Data/systems/` with the host's file manager, then restart the server. (Hosts that only install from a manifest URL need the files on the web; ask Claude to put it on GitHub for you.)

## Token art
People (villagers, townsfolk, soldiers, witchfinders, Ostrel, rebels) have round portrait tokens cut from public-domain old prints in the Rijksmuseum (mostly 1580s to 1650s; the more modern Ostrel get later ones); monsters and warband units have game-icons.net icons (credits in CREDITS.md and on the Credits page of the player rules). Quick start gives a villager its profession's portrait. When you update, actors and tokens already in your world that still have the plain grey figure, or the 1.4.0 icon on a person, get the new art automatically; anything you picked yourself is left alone. To run it again, type game.harrowmere.applyTokenArt() in the console (F12).

## First launch
- As GM, say yes to "Set up this world". It imports the player rules and GM guide as journals (players can read the rules, not the GM guide) and makes the Harrowmere map scene.
- Open the **siege board** with the rook icon in the token controls, the "Siege board" button at the top of the Actors tab, or Shift+B. It starts where your table left off: Night 1, North and South gates and the church roof wrecked, Take the Bell at 5 of 8. Set Walls and Stores to match your paper board.
- Compendiums (the book icon in the sidebar): pregenerated villagers, the armoury, gifts, boons and burdens for everyone; factions, the GM roster, Gutrakk's warband and the GM guide for you only.

## Playing
- **Players**: make an Actor of type Villager and press **Quick start** at the top of the sheet: it rolls origin, profession and kit, abilities (the 10 10 8 8 6 6 array or d20-halved), boon, burden, gift, Power, name and quirk, puts it all on the sheet and shows the dice in chat. Or drag a pregen out and give them ownership.
- **Drag and drop**: drag anything from the compendiums (weapons, armour, gear, gifts, boons, burdens, knacks) onto a sheet to add it. Dragging a whole folder adds everything in it. A dropped boon or burden also fills in the Boon or Burden box. Click any ability, specialty, weapon or gift to roll. The roll box takes your Grit (comes off your sheet), friends' Grit, and any Dread the GM spends; pulling together is added for you.
- **Attacks**: target the enemy token (hover and press T) before rolling. A hit shows its damage step and an **Apply** button that does armour, guns halving armour, "hits don't add up", breaking and "Killed twice". **Apply with options** covers 5-Grit flesh wounds and extra cover. Players can press Apply on enemies; it goes to the GM's client.
- **Reloading**: muskets, pistols and blunderbusses take a Conscript 2 rounds to reload and anyone Blooded or above 1 round. The sheet and the attack card show the right number for the villager's rank, and it changes by itself at dawn. Crossbows, cannon and Ostrel guns keep their listed times.
- **Wounds**: click the ladder on any sheet. Token icons follow (Snafued, Wounded, Maimed, Down, Killed).
- **Enemies**: drag them from the compendiums onto the map. Each is a mob or a named NPC with Attack, damage code, armour, protection, "breaks at", and anything it ignores. Mobs' wound penalties are taken off in the roll box automatically.
- **Your dad as Gutrakk**: make him a Foundry user with the Player role, then press **Warboss seat** on the siege board and pick him. He gets his own Gutrakk, Bonebreaker, every warband unit and Mogrub's contraptions (Actors tab, folder "Gutrakk's warband"), plus a warband panel on the siege board with Roar, plunder and Take the Bell. He can't open your factions, roster or GM guide. Grenn sent in by the wave spawner are his to command too.
- **Villager sheet dropdowns**: Origin, Profession, Boon, Burden and Quirk are dropdowns. Anything already typed stays, and "Other" lets you type your own. Picking a boon or burden adds its card (and Well Liked or Wanted changes Standing, like Quick start); picking a profession gives its portrait if the villager still has a stock picture.
- **Deeds and knacks**: Deeds on the villager sheet (Story tab) have + and − buttons. The Knacks button opens every knack: buy one for 3 deeds, or take it free as the knack for surviving a night. The Gift-Wise knack adds a no-drain choice to gift rolls (once a night).
- **Attune to a path** (GM): select a villager's token and press the skull-book button in the token controls. Pick the path and what they did. Only that villager's player gets a popup, step 1 goes on their sheet and its price is paid (+1 Mark, +1 Suspicion, or -1 for the Lantern Psalter; untick to grant only the path). The Story tab shows the path, its price, and each step's power and rite as Devotion opens them (3, then 6; taken at 10). Devotion has + and − buttons, and an unlocked step can be taken at dawn from the sheet, instead of a knack.
- **Gifts drain Power**: every use drains 1 (cunning-craft 1, 3 or 5), and with no Power left you can't use it until dawn. Old blood gifts can bleed instead: no Power, +1 Suspicion every time.
- **Gutrakk's muster** (the Muster button in the warband panel of the siege board, or the button in the Actors tab): the warboss drags units in or clicks to buy them, and it adds up the plunder spent and left. After the fight, set each unit to what happened to it. At "End the night", units that survived or broke and ran come back free next night, and killed ones go on the lost list. If Mogrub is in the warband and alive, his workshop builds one contraption a day (Rock-flinger, the Big Boomer, Scrap tower, Stink-pots); one the villagers wreck gives half its cost back. Already played part of a night on paper? Add what was bought and mark what was lost.
- **Send in a wave** (siege board): pick a planned wave from Running It for Nine (Night 1 dusk, midnight, before dawn, and so on) or any unit, and the tokens appear at the right gate on the Harrowmere map, hidden until you reveal them. The Thorn Court arrive already Wounded.
- **Hit everything selected** (siege board, or Shift+H): select every token in the blast and apply one grenado, firebomb or pitch hit to all of them. Attack chat cards already apply to every target too.
- **Hotbar attacks**: drag a weapon, specialty or gift from a sheet onto the hotbar for a one-click roll.
- **Spend powder** (siege board, GM only): once per scene, say how many musket bands fired and whether the falconet did. It takes 1 Stores for each and posts it to chat.
- **Daylight expedition** (siege board, GM only): by day, send one to three squads out for powder or food. Pick one of six places, and everyone sees a panel with the sun, the noise and the load. **Place the trouble** puts the right enemies on the map for the number of squads, **Mine map** opens the Old Delve as its own scene, and **Bring them home** adds the loads to Stores. The rules are in the journals: "Beyond the barricade" for players and "Daylight expeditions" for you.
- **Rook's ledger** (siege board, GM only): every villager's Suspicion and Marks, with a running list of what Rook saw. Suspicion rising and gifts used are written in automatically; strike out what nobody witnessed. Pick a sentence for each and press "Read the ledger aloud" when the army comes.
- **Next phase**: one button on the siege board does everything a phase change needs. Dread resets (one per player, six at most with seven or more). At dawn every villager gets their Power back, counts a night survived and ranks up (Blooded, then Veteran), anyone with 3 deeds is told to take an improvement, last night's Ballad reroll expires and a new verse line appears. At nightfall a dead tower fire costs Courage 2. Snafued wears off. Then Brandt's farm ticks and every clock rolls in the open. Face-down clocks show to players as "a face-down scheme". When one fills, you get a whisper saying what happens.
- **Dread**: the GM gains 1 Dread automatically whenever a villager rolls a 20 or misses by 5 or more. A gift that backfires also gives its user a Mark.
