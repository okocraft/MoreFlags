# Game Test Guidelines

## Scope

These tests verify that MoreFlags works on a real Paper server together with WorldGuard (and its WorldEdit dependency) and LuckPerms: its 23 region flags are registered and keep their values, and each of them changes what a player experiences inside a WorldGuard region the way it is meant to.

A passing result means:

- The flags are known to `/rg flag`, take values of their type, are shown by `/rg info`, and survive a restart.
- `villager-trade`, `damage-named-entity` and `vehicle-entry` behave like build flags: in a protected region (a region without `passthrough allow`) a non-member is refused unless the flag is `allow`; a member is refused when it is `deny`; outside regions everybody is allowed; players with `worldguard.region.bypass.<world>` are not refused.
- `passthrough-outside-beacon` and `passthrough-inside-beacon` stop a beacon's effect from crossing a region border, and `send/receive/isolate-death-message` decide who is shown a death message, including the scoreboard team options.
- `raid`, `egg-spawn-chick`, `fertilize`, `sign-edit`, `place-cobweb-on-death`, `wind-charge`, `breakable-blocks`, `placeable-blocks`, the armor flags and `teleport-to-spawn-on-entry` act on the events they name, with `allow`/`deny` and, where the plugin honours it, the bypass permission.
- Nothing logs an error while the plugin does this (every scenario ends with the harness check that the server log has no ERROR).

Cases in which the plugin's behaviour looks like a bug or is not decided are written as the behaviour the author considers correct and are skipped (see "Undecided behaviour (skipped scenarios)"); they are not part of a passing result.

Not covered: see "Not automated" below. The plugin has unit tests (`src/test`); the E2E tests cover what only a real server shows (WorldGuard's own region evaluation, real events and real clients).

## WorldGuard in the test server

The plugin is built against upstream `worldguard-bukkit` 7.0.21 and its README says it depends on "the Okocraft hard fork" of WorldGuard (`okocraft/WorldGuard`, branch `ver/1.20-folia`). The fork has no release, no Maven artifact and no CI artifact, so the E2E server runs the upstream WorldGuard 7.0.21 jar (and WorldEdit 7.4.6, which it needs) downloaded from Modrinth and pinned by SHA-256 in `e2e/e2e.config.json`. The plugin uses nothing from the fork but one optional flag (`deny-message-component`, see below). What upstream cannot show:

- The deny messages that MoreFlags sends through the fork-only `deny-message-component` flag; and WorldGuard's own deny messages for break, place, sign and bone meal are not sent on any build (the plugin silences them), so the scenarios never read chat for those.
- Folia-only code (`PlatformHelper.isFolia`: the ender pearl branch, the entity-scheduler ownership checks) runs on Paper only.
- The fork's own changes (polygonal regions, `/rg copy|rename|resize`, Folia support, "ignore VehicleExitEvent") are not exercised.

## Core Behaviors

### CB-001: Flag registration

Description:
In `onLoad` the plugin registers 14 state flags (`villager-trade`, `damage-named-entity`, `vehicle-entry`, `passthrough-outside-beacon`, `passthrough-inside-beacon`, `send-death-message`, `receive-death-message`, `isolate-death-message`, `raid`, `egg-spawn-chick`, `fertilize`, `sign-edit`, `place-cobweb-on-death`, `wind-charge`), two block-type set flags (`breakable-blocks`, `placeable-blocks`), four item-type set flags (`armor-blacklist-head|chest|legs|feet`) and three text flags (`message-on-armor-denied`, `teleport-on-armor-denied`, `teleport-to-spawn-on-entry`). Registration happens before WorldGuard loads its region data.

Importance:
Without it the flags do not exist, or administrators lose them at restart.

Related code:
- `src/main/java/net/okocraft/moreflags/CustomFlags.java`
- `src/main/java/net/okocraft/moreflags/Main.java`

### CB-002: villager-trade

Description:
On WorldGuard's `UseEntityEvent` for villagers and wandering traders the plugin cancels the interaction unless the build-like `villager-trade` state of the clicked spot, for the player, is `ALLOW`. In a protected region that is members only; `allow` opens it to everybody, `deny` closes it to everybody; passthrough regions and spots outside regions are open; priorities and parents follow WorldGuard.

Importance:
Villager trading is how the server's economy is protected inside private land.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/WorldGuardInternalListener.java`
- `src/main/java/net/okocraft/moreflags/CustomFlags.java`

### CB-003: damage-named-entity

Description:
Same semantics on `DamageEntityEvent` for named non-player entities. Unnamed entities are not affected; WorldGuard's own protection of passive mobs still applies.

Importance:
Named pets and shop mobs inside private land must not be killed by visitors.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/WorldGuardInternalListener.java`

### CB-004: vehicle-entry

Description:
When a vehicle whose first passenger is a player changes block and the set of regions at its block differs from the last one seen, the build-like `vehicle-entry` state must be `ALLOW` for that player, otherwise the passengers are removed, the vehicle is teleported back and then mirrored away from the region, and the passengers get back on after `ping/25 + 1` ticks.

Importance:
Boats and carts are a way past a region's border that a walking rule does not stop.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/VehicleMoveListener.java`

### CB-005: passthrough-outside-beacon

Description:
On Paper's `BeaconEffectEvent` the effect is cancelled for a (non-bypassing) player when a region at the player with `passthrough-outside-beacon deny` does not contain the beacon.

Importance:
Keeps an outside beacon from giving effects to players in private land.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/BeaconEffectListener.java`

### CB-006: passthrough-inside-beacon

Description:
The effect is cancelled for a (non-bypassing) player when a region at the beacon with `passthrough-inside-beacon deny` does not contain the player.

Importance:
Keeps a private beacon from giving effects to players outside.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/BeaconEffectListener.java`

### CB-007: Death message flags

Description:
`send-death-message deny` at the dying player's spot hides the message from every non-bypassing player; `receive-death-message deny` at a player's spot hides all death messages from that player; `isolate-death-message allow` shows a death inside the region only to players inside (and a death outside only to players outside). The plugin removes the vanilla message and sends it again, once, to those who may see it (the death screen keeps the message through `deathScreenMessageOverride`; not read by the scenarios); the scoreboard team option `deathMessageVisibility` still applies.

Importance:
Servers use the flags to keep minigame and private areas out of the chat.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/DeathMessageListener.java`
- `src/main/java/net/okocraft/moreflags/util/FlagUtil.java`

### CB-008: raid

Description:
In a region with `raid deny` a player cannot be given Raid Omen (`EntityPotionEffectEvent`), a raid whose centre lies there is cancelled when the omen runs out (`RaidTriggerEvent`), later waves are removed (`RaidSpawnWaveEvent`), and the Hero of the Village effect and the raid-win statistic are taken back.

Importance:
Raids destroy villages inside private land.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/RaidListener.java`

### CB-009: egg-spawn-chick

Description:
When a thrown egg that was going to hatch lands where the flag is `deny` for the thrower, hatching is switched off. It never makes an egg hatch that would not.

Importance:
Chicks from eggs are mob farming that a region may forbid.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/EggSpawnChickListener.java`

### CB-010: fertilize

Description:
Bone meal (a use of the block, or a fertilize event of a player): `allow` lets a non-member use it in a protected region, `deny` stops even a member; unset follows WorldGuard.

Importance:
Crops and trees in private land.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/BlockListener.java`

### CB-011: sign-edit

Description:
Opening a sign's editor (`PlayerOpenSignEvent`) and changing its text (`SignChangeEvent`): `allow` lets a non-member, `deny` stops even a member; unset follows WorldGuard.

Importance:
Shop signs.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/BlockListener.java`

### CB-012: place-cobweb-on-death

Description:
An `EntityChangeBlockEvent` that turns a block into a cobweb (the Weaving effect when its bearer dies) is cancelled where the flag is `deny`.

Importance:
Stops cobweb litter and traps in private land.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/CobwebPlaceListener.java`

### CB-013: wind-charge

Description:
Launch, hit and explosion of a wind charge shot by a (non-bypassing) player are cancelled where the flag is `deny` for the player, honouring region groups; a cancelled launch keeps the item.

Importance:
Wind charges move players and blocks; some areas forbid it.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/ProjectileListener.java`

### CB-014: breakable-blocks and placeable-blocks

Description:
For a player's block break and single block placement, when the set flag has a value at the block: listed types are allowed (even for a non-member) and every other type is refused (even for a member). Unset follows WorldGuard. Multi-block placements are not handled.

Importance:
Lets an area be built or mined in one material only.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/BlockListener.java`

### CB-015: Armor flags

Description:
With `message-on-armor-denied` and/or `teleport-on-armor-denied` set, a (non-bypassing) player who enters the region or puts on an item that is in the blacklist of its slot (`armor-blacklist-head|chest|legs|feet`) is told the message (legacy `&` colours) and/or teleported to `x,y,z[,yaw[,pitch[,world]]]`; bad values are ignored.

Importance:
Keeps gear out of areas that are balanced without it.

Related code:
- `src/main/java/net/okocraft/moreflags/listener/ArmorListener.java`
- `src/main/java/net/okocraft/moreflags/handler/ArmorCheckHandler.java`

### CB-016: teleport-to-spawn-on-entry

Description:
Entering a region whose flag value (a world key) differs from the previous spot's sends the player to that world's spawn; unknown worlds and invalid keys are ignored.

Importance:
Portals and lobbies built from regions.

Related code:
- `src/main/java/net/okocraft/moreflags/handler/TeleportToSpawnFlagHandler.java`

### CB-017: Bypass permission

Description:
A player with `worldguard.region.bypass.<world>` is not refused by the villager, named-entity, vehicle, beacon, death-message (receiving), wind-charge, break/place, fertilize, sign, raid-omen and armor handling (the scenarios test it for villager, named-entity, vehicle, beacon, death-message, wind-charge and armor; the rest is read from the code). (It is not honoured by the teleport-to-spawn handler, the egg and cobweb listeners and the raid trigger; the last two are undecided, see below.)

Importance:
Staff must be able to work in protected areas.

Related code:
- all listeners

### CB-018: Plugin enables

Description:
The plugin enables after WorldGuard (hard dependency) and registers its listeners and session handlers without error.

Importance:
Nothing works otherwise.

Related code:
- `src/main/java/net/okocraft/moreflags/Main.java`
- `src/main/resources/plugin.yml`

## Platform Dependency Points

### DP-001: WorldGuard API

Platform:
WorldGuard 7.0.21 | WorldEdit 7.4.6

Usage:
Flag registry and `FlagValueCalculator` semantics for build-like flags (`usesMembershipAsDefault`, `implicitlySetWithMembership`, `preventsAllowOnGlobal`), delegate events (`UseEntityEvent`, `DamageEntityEvent`, `BreakBlockEvent`, `PlaceBlockEvent`, `UseBlockEvent`), `SessionManager.hasBypass` and session handlers.

Affected behaviors:
- CB-001
- CB-002
- CB-003
- CB-004
- CB-014
- CB-015
- CB-016
- CB-017

Regression risks:
A WorldGuard update that changes membership defaults, delegate-event cancellation or flag loading; the Okocraft fork differing from upstream (see above).

Related code:
- `src/main/java/net/okocraft/moreflags/CustomFlags.java`
- `src/main/java/net/okocraft/moreflags/util/FlagUtil.java`

### DP-002: Paper events

Platform:
Paper

Usage:
`BeaconEffectEvent`, `PlayerArmorChangeEvent`, `PlayerOpenSignEvent`, `RaidTriggerEvent`, `RaidSpawnWaveEvent`, `RaidFinishEvent`, `PlayerEggThrowEvent`, `ProjectileLaunchEvent`, `ProjectileHitEvent`, `EntityExplodeEvent`, `EntityChangeBlockEvent`, `PlayerDeathEvent` (`deathMessage`, `deathScreenMessageOverride`), `VehicleMoveEvent`, entity schedulers.

Affected behaviors:
- CB-004
- CB-005
- CB-006
- CB-007
- CB-008
- CB-009
- CB-011
- CB-012
- CB-013
- CB-015

Regression risks:
Event timing, final states and removed or renamed API (a plugin API change shows as a failing scenario).

Related code:
- `src/main/java/net/okocraft/moreflags/listener/`

### DP-003: LuckPerms permissions

Platform:
LuckPerms

Usage:
The scenarios give permissions through LuckPerms (never `op`): `worldedit.selection.pos` and `worldguard.region.define` to the bot that makes regions, and `worldguard.region.bypass.world` to the bypass subjects.

Affected behaviors:
- CB-017

Regression risks:
WorldGuard's permission node names.

Related code:
- `e2e/support.ts`

## Baseline Smoke Tests

The Baseline Smoke Tests are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-030`). They run on a real Paper server with bots: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`), or start the `E2E` workflow. Differences from a manual test:

- Players are non-operators; permissions are set through LuckPerms. The bot `Admin` makes regions with `//pos1`, `//pos2` and `/rg define`; flags, members and priorities are set from the console (`rg flag -w world ...`). `Admin` never has the bypass permission and is a plain, non-member player for the flags.
- Bots do not walk: players enter a region by teleport (which WorldGuard's session handlers see), vehicles are pushed by `Motion` on rails (a minecart), and weather, death and raids are driven with console commands (`kill`, `effect`, `tick rate`, `place structure`).
- Chat messages of WorldGuard or the plugin about denied building are never asserted (see "WorldGuard in the test server"); denials are read from the event's final state (the helper plugin's listener sees `cancelled`), from packets (trade window, sign editor), from inventories, blocks and positions.
- Death messages are read as the translation key `death.attack.genericKill` that `/kill` produces, per bot.
- `BT-013` raises the tick rate (`tick rate 300`) while a Raid Omen runs out, so that 30 seconds of game time take a few seconds.
- Scenarios `BT-024` to `BT-030` are skipped: see "Undecided behaviour (skipped scenarios)".

### OP-000: MoreFlags enables with WorldGuard and a player can join

Purpose:
Verify that the plugin enables on the current Paper runtime together with WorldGuard and WorldEdit.

Pass criteria:
- The server log shows MoreFlags enabled once, and WorldGuard and WorldEdit enabled.
- No error or exception mentions the plugin.
- A player joins.

Covers:
- CB-018

### BT-001: Every flag is known to /rg flag and takes values of its type

Purpose:
Verify the flag registry as an administrator sees it.

Setup:
1. A region made by `Admin`.

Operation:
1. Set each of the 14 state flags, 6 set flags and 3 text flags with a valid value from the console.
2. Show the region with `/rg info`.
3. Set an unknown block type, an unknown item type and a bad state.
4. Set `villager-trade deny` on the global region.

Pass criteria:
- Every flag is accepted with its value and listed by `/rg info`.
- The unknown block ("Unknown block type"), the unknown item and the bad state are refused.
- `deny` is accepted on the global region.

Covers:
- CB-001
- DP-001

### BT-002: Flags set on a region are still there after a restart

Purpose:
Verify that the flags are registered before WorldGuard loads regions.

Setup:
1. A region with one state flag, one block flag, one item flag and two text flags.

Operation:
1. Stop the server and start it again with the same data.
2. Show the region with `/rg info`; set another flag.

Pass criteria:
- Before the restart the info shows every value; after it, still every value.
- A flag can be set after the restart.

Covers:
- CB-001

### BT-003: In a protected region only members trade with a villager

Purpose:
Verify the build-like semantics of `villager-trade` with the default state.

Setup:
1. A region with member Mem; villagers with a trade inside it (one per click) and outside; Non is not a member.

Operation:
1. Mem clicks a villager in the region.
2. Non clicks another in the region.
3. Non clicks one outside every region.

Pass criteria:
- Mem is shown the trade window and the interaction is not cancelled.
- Non is shown no trade window and the interaction event ends up cancelled.
- Outside, Non is shown the trade window.

Covers:
- CB-002
- DP-001

### BT-004: villager-trade allow, deny, passthrough and bypass

Purpose:
Verify what changes the default.

Setup:
1. As `BT-003`; Byp has the bypass permission.

Operation:
1. Set `allow`; Non clicks.
2. Set `deny`; Mem clicks.
3. Unset the flag, set `passthrough allow` on the region; Non clicks.
4. Unset `passthrough`; Non clicks.
5. Byp clicks.

Pass criteria:
- With `allow` Non trades; with `deny` Mem does not (the event is cancelled).
- With `passthrough allow` Non trades; once the region protects again Non does not.
- Byp trades in the protected region.

Covers:
- CB-002
- CB-017
- DP-001
- DP-003

### BT-005: damage-named-entity

Purpose:
Verify that only named mobs are protected, and the flag values.

Setup:
1. A region with member Mem; husks (they do not burn) named and unnamed, next to the player; difficulty normal.

Operation:
1. Mem hits a named husk in the region; Non hits a named one; Non hits an unnamed one; Non hits a named one outside.
2. Byp (bypass) hits a named one in the region.
3. Set `allow`; Non hits a named one.
4. Set `deny`; Mem hits a named and an unnamed one.

Pass criteria:
- A husk keeps 20 health and the damage event is cancelled exactly when a non-member hits a named husk in the region unflagged, or a member hits it with `deny`; in every other case it loses health.
- An unnamed husk is hurt by a member under `deny`.

Covers:
- CB-003
- CB-017
- DP-001

### BT-006: vehicle-entry

Purpose:
Verify that a minecart carrying a player is turned back at a region's border.

Setup:
1. A region x 30 to 40; rails along x 21 to 60; Mem is a member.

Operation:
1. Each rider is seated in a cart at the west end and the cart is pushed east: Mem; Non; Non with `allow`; Mem with `deny`; Byp (bypass); Non on a rail line outside every region.
2. The ride is followed until the player stops moving.

Pass criteria:
- Mem, Non under `allow`, Byp and Non outside end east of the region (x above 41).
- Non and Mem under `deny` end west of it (x below 30), sitting on the cart again.

Covers:
- CB-004
- CB-017
- DP-001

### BT-007: passthrough-outside-beacon

Purpose:
Verify the effect of an outside beacon.

Setup:
1. A level 1 beacon (speed) at x 20; region `zone` at x 25 to 35 (without the beacon) with `passthrough-outside-beacon deny`; region `court` around the beacon; players: one in `zone`, one outside, one bypassing in `zone`, one in `court`.

Operation:
1. Clear effects; wait for a beacon cycle; read each player's events and effects.
2. Remove the flag, clear effects, wait for a cycle.

Pass criteria:
- The player in `zone` has a cancelled event and no effect; the outside player, the bypassing player and the player in the court (which holds the beacon) have the effect.
- Without the flag the player in `zone` has the effect.

Covers:
- CB-005
- CB-017
- DP-002

### BT-008: passthrough-inside-beacon

Purpose:
Verify the effect of a region's own beacon on outsiders.

Setup:
1. Beacon inside region `court` with `passthrough-inside-beacon deny`; a player inside, an outside player, a bypassing outside player.

Operation:
1. As `BT-007`.

Pass criteria:
- The outside player has a cancelled event and no effect; the inside player and the bypassing outsider have the effect.
- Without the flag the outsider has the effect.

Covers:
- CB-006
- CB-017
- DP-002

### BT-009: send-death-message

Purpose:
Verify who is shown a death in a region with `send-death-message deny`.

Setup:
1. Region `ra`; Ann inside; Cy and Byp (bypass) outside; the plain `Admin` far away.

Operation:
1. Kill Cy, no flag.
2. Set `deny`; kill Ann.
3. Kill Cy.
4. Remove the flag; kill Ann.

Pass criteria:
- Without the flag everybody gets the death message exactly once.
- With `deny` Byp gets it once and the dead player, Cy and Admin get none.
- A death outside the region is shown to everybody; after the flag is removed the death in the region is shown to Cy.

Covers:
- CB-007
- CB-017
- DP-002

### BT-010: receive-death-message

Purpose:
Verify that a region with `receive-death-message deny` hears no deaths.

Setup:
1. Region `rb` with the flag; Ann and Byp (bypass) inside; Cy and Admin outside.

Operation:
1. Kill Cy; kill Ann; remove the flag and kill Cy.

Pass criteria:
- Ann gets nothing when Cy dies; Byp and Admin get it once.
- When Ann dies Cy and Admin get it once.
- Without the flag Ann gets Cy's death.

Covers:
- CB-007
- CB-017
- DP-002

### BT-011: isolate-death-message

Purpose:
Verify the isolation of a region.

Setup:
1. Region `ra` with `isolate-death-message allow`; Ann and Bea inside; Cy, Dee and Admin outside.

Operation:
1. Kill Ann without the flag; set the flag; kill Ann; kill Cy.

Pass criteria:
- Unflagged, everybody gets Ann's death once.
- Isolated, only Bea gets Ann's death (once); Cy, Dee and Admin get none.
- A death outside is shown to Dee and Admin (once) and not to Ann and Bea.

Covers:
- CB-007
- DP-002

### BT-012: Scoreboard team death message visibility still applies

Purpose:
Verify that the plugin's re-sent message honours the team option.

Setup:
1. Team `reds` with Ann (the victim) and Bea; Cy in the region but in no team; Dee outside; `ra` isolated.

Operation:
1. For each option `always`, `hideForOtherTeams`, `hideForOwnTeam`, `never`: kill Ann and read who is shown the message.

Pass criteria:
- `always`: Ann, Bea and Cy once, Dee none.
- `hideForOtherTeams`: only Bea (as in vanilla the victim is not told).
- `hideForOwnTeam`: only Cy.
- `never`: nobody.

Covers:
- CB-007

### BT-013: raid

Purpose:
Verify the raid omen and the raid start in a region with `raid deny`.

Setup:
1. A plains village generated with `place structure`; region over it; a survival player in the village; difficulty normal.

Operation:
1. With `raid deny` the player is given Bad Omen.
2. Without the flag the player is given Bad Omen again and the omen is observed.
3. With the omen running the flag is set to `deny`; the tick rate is raised until the omen runs out.
4. Without the flag a third omen runs out.

Pass criteria:
- In the region with `deny` the Bad Omen does not turn into Raid Omen.
- Without the flag it does.
- The raid event of the omen that ran out under `deny` is cancelled; no wave and no raider appear.
- Without the flag the raid event is called and not cancelled.

Covers:
- CB-008
- DP-002

### BT-014: egg-spawn-chick

Purpose:
Verify that eggs hatch no chicks in a denied region.

Setup:
1. A region; a survival player; 100 eggs per round.

Operation:
1. Throw the eggs outside, in the region with `deny`, and in the region again without the flag.

Pass criteria:
- At least 80 of the eggs landed in each round.
- Outside and without the flag some chicks hatched; with `deny` none did.

Covers:
- CB-009
- DP-002

### BT-015: fertilize

Purpose:
Verify the override of both directions.

Setup:
1. A region with member Mem; wheat seedlings (age 0) next to the player.

Operation:
1. Mem uses bone meal; Non uses it; Non uses it outside; set `allow`, Non uses it; set `deny`, Mem uses it.

Pass criteria:
- The crop grows for Mem, for Non outside and for Non under `allow`.
- It does not grow for Non unflagged and for Mem under `deny`.

Covers:
- CB-010
- DP-001

### BT-016: sign-edit

Purpose:
Verify opening and writing a sign.

Setup:
1. A region with member Mem; blank signs; bots record the sign-editor packet.

Operation:
1. Mem, Non, Non outside, Non under `allow`, Mem under `deny` right-click a sign and send text.

Pass criteria:
- The editor opens and the text is written for Mem, Non outside and Non under `allow`.
- It does not open and the sign stays blank for Non unflagged and Mem under `deny`.

Covers:
- CB-011
- DP-002

### BT-017: place-cobweb-on-death

Purpose:
Verify that `deny` stops the cobwebs of Weaving.

Setup:
1. A region with member Mem.

Operation:
1. Mem dies with Weaving outside, in the region, and in the region with `deny`.

Pass criteria:
- Cobwebs are placed outside and in the unflagged region.
- None is placed with `deny`.

Covers:
- CB-012

### BT-018: wind-charge

Purpose:
Verify the launch of wind charges, the bypass and region groups.

Setup:
1. A region with member Mem; survival players with three wind charges each.

Operation:
1. Non launches outside; Non and Mem launch in the region with `deny`; Byp (bypass) launches there.
2. Set `deny -g nonmembers`; Mem and Non launch.

Pass criteria:
- Outside the launch is not cancelled and a charge is used.
- With `deny` both launches are cancelled and no charge is used; Byp launches.
- With the group flag Mem launches and Non is cancelled.

Covers:
- CB-013
- CB-017
- DP-002

### BT-019: breakable-blocks

Purpose:
Verify the break list.

Setup:
1. A region with member Mem; creative players; stone and dirt next to them.

Operation:
1. Mem and Non break stone unflagged; set `breakable-blocks dirt`; Non breaks dirt; Mem breaks dirt and stone; Non breaks stone.

Pass criteria:
- Unflagged only Mem breaks stone.
- With the flag Non breaks dirt, Mem breaks dirt, and nobody breaks stone.

Covers:
- CB-014
- DP-001

### BT-020: placeable-blocks

Purpose:
Verify the placement list.

Setup:
1. As `BT-019`, placing instead of breaking.

Operation:
1. As `BT-019` with `placeable-blocks dirt`.

Pass criteria:
- Unflagged only Mem places stone.
- With the flag Non places dirt, Mem places dirt, and nobody places stone.

Covers:
- CB-014
- DP-001

### BT-021: Armor blacklist and message

Purpose:
Verify the check on entry and on equipping.

Setup:
1. A region with `armor-blacklist-head diamond_helmet` and `message-on-armor-denied &cNo helmet here`; Byp has the bypass permission; advancement announcements off.

Operation:
1. Non wears a diamond helmet and enters; wears an iron helmet and enters; wears the diamond helmet on the chest and enters.
2. Inside, Non puts on an iron and then a diamond helmet.
3. Byp enters with the diamond helmet.

Pass criteria:
- The message is shown once on entry with the diamond helmet and once on putting it on inside; never with the iron helmet, the wrong slot or the bypass.

Covers:
- CB-015
- CB-017
- DP-002

### BT-022: teleport-on-armor-denied

Purpose:
Verify the teleport and its value parsing.

Setup:
1. Regions blacklisting the diamond helmet with `teleport-on-armor-denied` `0.5,-60,0.5`; `1,2` (with a message); `8,70,8,0,0,world_nether`.

Operation:
1. Non enters the first with a diamond helmet and with an iron helmet; the second; the third.

Pass criteria:
- The diamond helmet teleports Non to x 0.5, z 0.5; the iron helmet does not.
- The malformed value tells Non and does not teleport.
- The world element sends Non to the nether at x 8, z 8.

Covers:
- CB-015
- DP-002

### BT-023: teleport-to-spawn-on-entry

Purpose:
Verify the spawn teleport and ignored values.

Setup:
1. Regions with `minecraft:the_nether`, `minecraft:nowhere`, `Not A Key!`.

Operation:
1. Non enters each from outside.

Pass criteria:
- Non ends in the nether after the first and stays in the overworld at the entry spot after the others.

Covers:
- CB-016

## Undecided behaviour (skipped scenarios)

These scenarios are written with the behaviour the author considers correct and are skipped (`skip` in the scenario). Each has a plan item, is not run by default and never counts (`paper-e2e run --only <id>` or `--include-skipped` runs them). The owner decides each: fix the plugin, accept the behaviour (change the expectation and remove the skip), or drop the scenario and its plan item. The same list is in the pull request.

### BT-024: A nested isolated region does not break the death message

Covers:
- CB-007

Expected:
A player standing in the dying player's isolated region and also in a higher-priority region with `isolate-death-message deny` does not make the plugin throw; the isolation still holds (a player outside is not shown the death).

Observed:
`DeathMessageListener.java:92` calls `iterator().next()` on an empty map: `NoSuchElementException`, "Could not pass event PlayerDeathEvent to MoreFlags", and the vanilla message reaches everybody (run: the outside player and the far player were shown the death).

Why undecided:
It is a crash on a reachable configuration (nested regions with different priorities), so almost certainly a bug; what the nested player should see is the open point.

Suggested decision:
Fix: treat an empty map as "not isolated" for that player (or take the highest priority among the non-deny entries) and keep the handler from throwing; then decide whether the player in the deny region is shown the message.

### BT-025: A denied death is shown to nobody even when no one is left to see it

Covers:
- CB-007

Expected:
With `send-death-message deny` at the death spot and no player able to receive the message (all online players suppressed) nobody is shown it.

Observed:
`DeathMessageListener.java:147-149`: when every online player carries the suppress metadata the handler clears the death sound and returns without clearing the death message, so vanilla sends it to everybody (run: all three players were shown it).

Why undecided:
The hiding works while at least one bypassing or receiving player is online (`BT-009`), so the path looks like an oversight, but the early return may be meant for "nothing to do".

Suggested decision:
Fix: also call `event.deathMessage(null)` in that branch (and log to the console), or move the empty check after the removal.

### BT-026: A bypassing player can start a raid in a region with raid deny

Covers:
- CB-008
- CB-017

Expected:
`worldguard.region.bypass` is honoured when the raid starts, as it is when the Raid Omen is given.

Observed:
`RaidListener.java:52` asks `canRaid` before the player is stored with the raid (line 56), so the bypass check at line 141 is skipped; the omen (line 84) honours bypass. A bypassing player gets the omen and the raid is cancelled (run: omen present, `RaidTriggerEvent` cancelled=true).

Why undecided:
The inconsistency is in the plugin, but "bypass means raids still happen" may not be intended for staff.

Suggested decision:
Decide whether bypass applies to the raid trigger; if yes store the cause before asking, if no also refuse the omen to bypassing players.

### BT-027: A bypassing player is not sent away by teleport-to-spawn-on-entry

Covers:
- CB-016
- CB-017

Expected:
A player with the bypass permission stays in the region.

Observed:
`TeleportToSpawnFlagHandler` never asks `hasBypass`; the player is teleported (run: the bypassing player ended in the nether).

Why undecided:
Every other player-facing flag honours the bypass; here it may be wanted (a lobby spawn that staff must also use).

Suggested decision:
Add the bypass check (like `ArmorCheckHandler.shouldCheckArmors`), or document that this flag ignores it.

### BT-028: A cart already inside the region is not turned back when it first moves

Covers:
- CB-004

Expected:
Only crossing the border is refused: a non-member whose cart starts inside the region leaves it on the other side.

Observed:
`VehicleMoveListener.java:49-54` and `76-93`: a vehicle not seen before has no history, which counts as an empty set of regions ("from outside"); the cart is bounced at its first block change (run: the non-member stayed at x 33.5, the member left east).

Why undecided:
It also hits vehicles that were boarded inside, or after a restart or chunk reload; it may be accepted as the cost of not tracking history.

Suggested decision:
Seed the history from the vehicle's block before the first check, or accept and document it.

### BT-029: The show_death_messages game rule still hides every death message

Covers:
- CB-007

Expected:
With the game rule off nobody is shown a death message, as in vanilla.

Observed:
Only the LOW handler reads the rule (`DeathMessageListener.java:50`); the MONITOR filter sends the event's message again to everyone (`DeathMessageListener.java:141` onwards). Run: with the rule off, all three players were still shown `death.attack.genericKill`.

Why undecided:
Vanilla hides the message with the rule off; the plugin shows it, which reads as a regression, but nobody may use the rule with the plugin.

Suggested decision:
Return from the MONITOR handler when the rule is false.

### BT-030: place-cobweb-on-death allow lets a non-member's death leave cobwebs

Covers:
- CB-012

Expected:
An allowed flag is allowed, so a non-member's Weaving leaves cobwebs in a protected region with `allow`.

Observed:
The listener only cancels on `deny`; WorldGuard's protection of the dying player's block change stays, so nothing is placed (run: 0 cobwebs, against 2 for a member).

Why undecided:
`fertilize` and `sign-edit` do override WorldGuard with `allow`; for this flag the plugin has no override.

Suggested decision:
Accept (the flag can only deny: change the expectation and remove the skip) or add the override.

## Not automated

- Folia scheduling, thread ownership and `PlatformHelper` (the helper plugin is Paper only); the ender pearl branch of `ProjectileListener` (Folia only).
- The deny messages through the fork-only `deny-message-component` flag, and any chat message of WorldGuard about denied building (silenced by the plugin).
- The raid beyond its start (waves, `RaidSpawnWaveEvent` removing raiders, Hero of the Village, the raid-win statistic and advancement): it needs a whole raid to be won; `BT-013` covers the omen and the trigger.
- The soft dependency on ToggleDeathMessage (no plugin of that name is installed; the branches that skip filtering are not reached).
- Vehicles with several passengers, other than minecarts (boats, horses, pigs), and the ping-dependent return delay.
- Multi-block placements (beds, doors; skipped on purpose by the plugin) and block changes other than a player's break, place, bone meal and sign edit (pistons, explosions, fluids).
- Knockback of wind charges and a wind charge shot from outside into a denied region (hit and explosion handlers): not visible to a bot.
- The vehicle history maps (keyed by vehicle but cleaned by player: a leak), the unchecked cast in `CustomFlags.registerFlag`, the `ArmorListener` that registers a handler of its parent twice, the `teleporting` guard that stays set after a failed teleport, and the missing `onDisable` (no handler is unregistered): not observable from a client.
- Unit-tested logic: the cobweb listener's decisions, armor slot matching, the teleport-to-spawn value comparison and key parsing (see `src/test`).

## Known limitations / accepted

- `breakable-blocks` and `placeable-blocks` restrict members too (the plugin's comments say the given flag "disallows" the other blocks). It is covered by `BT-019` and `BT-020`; the README does not describe these flags.
- `fertilize` defaults to no value and `sign-edit` too; the other new flags are default allow and only act on `deny`.
- `receive-death-message deny` also hides the player's own death message from the chat (the death screen keeps it).
- The README documents 10 of the 23 flags.

## Maintenance Rules

Update this file when:

- A Core Behavior is added, removed, or changed.
- The way the plugin depends on WorldGuard, WorldEdit, Paper or LuckPerms changes, or the pinned WorldGuard or WorldEdit jars are bumped (the Okocraft fork may differ from upstream by then).
- A new regression is discovered, or a baseline test proves unstable or redundant.
- The owner decides a skipped scenario: remove its section here and its `skip`.

## Environment notes

- Every scenario starts a fresh server; the first run downloads Paper, LuckPerms, WorldGuard and WorldEdit (WorldGuard and WorldEdit are pinned by SHA-256 in the config).
- `BT-014` throws 100 eggs per round and needs about half a minute per round; `BT-013` needs about a minute.
