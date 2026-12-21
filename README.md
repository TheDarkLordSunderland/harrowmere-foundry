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

## First launch
- As GM, say yes to "Set up this world". It imports the player rules and GM guide as journals (players can read the rules, not the GM guide) and makes the Harrowmere map scene.
- Open the **siege board** with the rook icon in the token controls, the "Siege board" button at the top of the Actors tab, or Shift+B. It starts where your table left off: Night 1, North and South gates and the church roof wrecked, Take the Bell at 5 of 8. Set Walls and Stores to match your paper board.
- Compendiums (the book icon in the sidebar): pregenerated villagers, the armoury, gifts, boons and burdens for everyone; factions, the GM roster, Gutrakk's warband and the GM guide for you only.

## Playing
- **Players**: make an Actor of type Villager and press **Quick start** at the top of the sheet: it rolls origin, profession and kit, abilities (the 10 10 8 8 6 6 array or d20-halved), boon, burden, gift, Power, name and quirk, puts it all on the sheet and shows the dice in chat. Or drag a pregen out and give them ownership.
- **Drag and drop**: drag anything from the compendiums (weapons, armour, gear, gifts, boons, burdens, knacks) onto a sheet to add it. Dragging a whole folder adds everything in it. A dropped boon or burden also fills in the Boon or Burden box. Click any ability, specialty, weapon or gift to roll. The roll box takes your Grit (comes off your sheet), friends' Grit, and any Dread the GM spends; pulling together is added for you.
- **Attacks**: target the enemy token (hover and press T) before rolling. A hit shows its damage step and an **Apply** button that does armour, guns halving armour, "hits don't add up", breaking and "Killed twice". **Apply with options** covers 5-Grit flesh wounds and extra cover. Players can press Apply on enemies; it goes to the GM's client.
- **Wounds**: click the ladder on any sheet. Token icons follow (Snafued, Wounded, Maimed, Down, Killed).
- **Enemies**: drag them from the compendiums onto the map. Each is a mob or a named NPC with Attack, damage code, armour, protection, "breaks at", and anything it ignores. Mobs' wound penalties are taken off in the roll box automatically.
- **Your dad as Gutrakk**: give him a Foundry user, drag the warband actors out, and set him as owner of the ones he buys. His orders and Roar are on Gutrakk's sheet.
- **The schemes step**: one button on the siege board moves the phase, resets Dread to the number of players, ticks Brandt's farm and rolls every clock in the open. Face-down clocks show to players as "a face-down scheme". When one fills, you get a whisper saying what happens.
- **Dread**: the GM gains 1 Dread automatically whenever a villager rolls a 20 or misses by 5 or more.
