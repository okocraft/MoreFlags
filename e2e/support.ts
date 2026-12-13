import type { E2eEnv, TestBot } from "@okocraft/paper-e2e";

/** The Bukkit name of the test world; `rg -w` takes it. */
export const WORLD = "world";

/** The bot that makes regions with WorldEdit selections (`/rg define` needs one); it is not an operator. */
export const ADMIN = "Admin";

/** The y a bot stands at on the flat test world (the floor block is at y = -61). */
export const FEET_Y = -60;

/** The packets that show a villager's trade window being opened. */
export const TRADE_PACKETS = /open_window|trade_list/;

/** How long the server gets to answer a console command of this plugin's setup. */
export const COMMAND_ANSWER_MS = 2_000;

/** How long LuckPerms gets to apply a permission to an online player. */
const PERMISSION_TIMEOUT_MS = 10_000;

/** How long a packet or message caused by an action gets to arrive after the game was quiet; "nothing arrived" is read after it. */
export const DELIVERY_MS = 1_000;

/** The two permissions {@link ADMIN} needs to make regions; not `worldguard.*`, which includes the bypass. */
const ADMIN_NODES = ["worldedit.selection.pos", "worldguard.region.define"] as const;

/**
 * Loads the area the scenarios use (block x and z 0 to 127), so that regions, entities and blocks are
 * in loaded chunks, and lets {@link ADMIN} make regions: LuckPerms grants it the two permissions of
 * `//pos1`, `//pos2` and `/rg define` (no operator anywhere, and no bypass: the bot is a plain player
 * to every flag). Returns once LuckPerms has applied them.
 */
export async function prepareArena(env: E2eEnv): Promise<void> {
  await env.forceload([0, 0], [127, 127]);
  for (const node of ADMIN_NODES) {
    await env.permission(ADMIN, node, "true");
    await waitPermission(env, ADMIN, node, true);
  }
  await env.teleport(ADMIN, 120, FEET_Y, 120);
}

/** Waits until LuckPerms reports that the player's permission `node` resolves to `value`. */
export async function waitPermission(
  env: E2eEnv,
  name: string,
  node: string,
  value: boolean,
): Promise<boolean> {
  return env.waitUntil(async () => {
    const out = await env.server.run(`lp user ${name} permission check ${node}`, COMMAND_ANSWER_MS);
    return out.some((l) => l.includes(node) && new RegExp(`set to ${value}`, "i").test(l));
  }, PERMISSION_TIMEOUT_MS);
}

/** How long WorldGuard may keep answering with a bypass state it cached before the permission changed. */
const BYPASS_CACHE_MS = 3_000;

/** Gives a player WorldGuard's bypass of this world, through LuckPerms; returns once it applies. */
export async function grantBypass(env: E2eEnv, name: string): Promise<boolean> {
  const node = `worldguard.region.bypass.${WORLD}`;
  await env.permission(name, node, "true");
  const applied = await waitPermission(env, name, node, true);
  // WorldGuard caches a player's bypass answer for a moment; wait it out, or the first action still sees none.
  await env.waitUntil(async () => false, BYPASS_CACHE_MS, BYPASS_CACHE_MS);
  return applied;
}

/** A cuboid column over the whole height, as `[x1, z1, x2, z2]`. */
export type Column = readonly [number, number, number, number];

/**
 * Defines a region the way a player does: a WorldEdit selection by `//pos1` and `//pos2` chat commands
 * of {@link ADMIN}, then `/rg define`. Returns the answers of the three commands.
 */
export async function defineRegion(env: E2eEnv, id: string, [x1, z1, x2, z2]: Column) {
  const admin = env.bot(ADMIN);
  const answers: string[] = [];
  for (const command of [`//pos1 ${x1},-64,${z1}`, `//pos2 ${x2},300,${z2}`, `/rg define ${id}`]) {
    await env.act(() => admin.chat(command), { until: () => admin.messages.length > 0 });
    answers.push(...admin.received().messages);
  }
  return answers;
}

/** Runs `/rg <verb> -w world <rest>` from the console and returns its answer lines. */
export async function rg(env: E2eEnv, verb: string, rest: string): Promise<string[]> {
  return env.server.run(`rg ${verb} -w ${WORLD} ${rest}`, COMMAND_ANSWER_MS);
}

/**
 * Sets a region flag from the console (`/rg flag`), as an administrator does; an empty value removes it,
 * `group` limits it to a region group (`members`, `nonmembers`...). Returns the answer lines.
 */
export async function setFlag(
  env: E2eEnv,
  region: string,
  flag: string,
  value: string,
  group?: string,
) {
  const groupOption = group === undefined ? "" : `-g ${group} `;
  return rg(env, "flag", `${groupOption}${region} ${flag} ${value}`);
}

/** Adds members to a region from the console. */
export async function addMembers(env: E2eEnv, region: string, ...names: string[]) {
  return rg(env, "addmember", `${region} ${names.join(" ")}`);
}

/** Whether a flag command answered that the flag was set (it did not know the flag, or the value, otherwise). */
export function flagWasSet(lines: readonly string[], flag: string): boolean {
  return lines.some((l) => l.includes(`Region flag ${flag} set on`));
}

/** An entity the helper plugin spawned: its numeric id (what a bot clicks) and UUID (what commands select). */
export interface Spawned {
  readonly id: number;
  readonly uuid: string;
}

/**
 * Spawns an entity with `e2espawn` (no AI for mobs) at the given block position, optionally named
 * (`"-"` for no name). The name must not contain spaces.
 */
export async function spawn(
  env: E2eEnv,
  type: string,
  name: string,
  x: number,
  y: number,
  z: number,
): Promise<Spawned> {
  const lines = await env.helper(`e2espawn ${type} ${name} ${x} ${y} ${z}`);
  const fields = lines.find((l) => l.tag === "SPAWNED")?.fields;
  if (fields === undefined) {
    throw new Error(
      `e2espawn ${type} did not answer with a SPAWNED line (${lines.length} helper lines)`,
    );
  }
  return { id: Number(fields["id"]), uuid: String(fields["uuid"]) };
}

/** Teaches the villager a trade, so that clicking it opens the trade window (a villager without a job does not). */
export async function giveTrade(env: E2eEnv, villager: Spawned): Promise<void> {
  await env.server.run(
    `minecraft:data merge entity ${villager.uuid} {VillagerData:{profession:"minecraft:farmer",level:2,type:"minecraft:plains"},Offers:{Recipes:[{buy:{id:"minecraft:wheat",count:20},sell:{id:"minecraft:emerald",count:1},maxUses:10}]}}`,
    COMMAND_ANSWER_MS,
  );
}

/** Whether the bot was shown a trade window since its last `clear`. */
export function sawTradeWindow(bot: TestBot): boolean {
  return bot.packets.some((p) => p.name === "trade_list");
}

/** The translation keys of the death messages a bot received since its last `clear`. */
export function deathMessages(bot: TestBot): string[] {
  return bot.messages.flatMap((m) =>
    m.translate?.startsWith("death.") === true ? [m.translate] : [],
  );
}

/** The creative game mode makes a block break at once; survival is the default of the bots. */
export async function setGamemode(env: E2eEnv, mode: "survival" | "creative", ...names: string[]) {
  for (const name of names) {
    await env.server.runUntil(`minecraft:gamemode ${mode} ${name}`, /game mode/);
  }
}

/** Where a player is, as the helper reports it. */
export interface Position {
  readonly world: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vehicle: string;
}

/** The position of an online player (`e2epos`). */
export async function positionOf(env: E2eEnv, name: string): Promise<Position> {
  const lines = await env.helper(`e2epos ${name}`);
  const f = lines.find((l) => l.tag === "POS")?.fields;
  if (f === undefined) {
    throw new Error(`e2epos ${name} did not answer with a POS line (${lines.length} helper lines)`);
  }
  return {
    world: String(f["world"]),
    x: Number(f["x"]),
    y: Number(f["y"]),
    z: Number(f["z"]),
    vehicle: String(f["vehicle"]),
  };
}

/** A mob's health, or `"gone"` when it is dead or removed (`e2ehealth`). */
export async function healthOf(env: E2eEnv, target: Spawned): Promise<number | "gone"> {
  const lines = await env.helper(`e2ehealth ${target.uuid}`);
  const value = lines.find((l) => l.tag === "HEALTH")?.fields["value"];
  return value === undefined || value === "gone" ? "gone" : Number(value);
}

/** The hit of a player's left click on a spawned mob. */
export function attack(bot: TestBot, target: Spawned): void {
  const entity = bot.raw.entities[target.id];
  if (entity !== undefined) {
    bot.raw.attack(entity);
  }
}

/** The first block of the rail line a minecart is pushed along (the cart starts a block further east). */
const RAIL_FROM_X = 21;
/** The last block of the rail line: beyond every region the vehicle scenarios use. */
const RAIL_TO_X = 60;
/** How hard a cart is pushed east; the rail's own speed limit (0.4 blocks a tick) is the most it keeps. */
const PUSH_SPEED = 0.4;
/** How often the ride is sampled. */
const RIDE_POLL_MS = 400;
/** The longest a ride is followed (the cart needs about two seconds for the rails, a bounce about one more). */
const RIDE_TIMEOUT_MS = 12_000;
/** The cart must have moved this far east before a standstill counts as the end of the ride (a slow start is not an end). */
const RIDE_MOVED_BLOCKS = 1;
/** Samples in a row at the same x that mean the ride is over. */
const RIDE_STILL_SAMPLES = 3;

/**
 * Seats the player in a minecart on a rail line at `z` (by default at its west end, or at `startX`), pushes it east along the
 * rails and returns where the player is once the cart stood still (x only changes while it moves).
 * The cart is removed afterwards.
 */
export async function rideEast(
  env: E2eEnv,
  name: string,
  z: number,
  startX: number = RAIL_FROM_X + 1.5,
): Promise<Position & { readonly maxX: number }> {
  await env.fill([RAIL_FROM_X, FEET_Y, z], [RAIL_TO_X, FEET_Y, z], "rail[shape=east_west]");
  await env.teleport(name, startX, FEET_Y, z + 0.5);
  const cart = await spawn(env, "minecart", "-", startX, FEET_Y, z + 0.5);
  await env.server.run(`minecraft:ride ${name} mount ${cart.uuid}`, COMMAND_ANSWER_MS);
  await env.server.run(
    `minecraft:data merge entity ${cart.uuid} {Motion:[${PUSH_SPEED}d,0.0d,0.0d]}`,
    COMMAND_ANSWER_MS,
  );
  let last = await positionOf(env, name);
  let maxX = last.x;
  let still = 0;
  await env.waitUntil(
    async () => {
      const now = await positionOf(env, name);
      still = now.x === last.x && maxX > startX + RIDE_MOVED_BLOCKS ? still + 1 : 0;
      maxX = Math.max(maxX, now.x);
      last = now;
      return still >= RIDE_STILL_SAMPLES;
    },
    RIDE_TIMEOUT_MS,
    RIDE_POLL_MS,
  );
  await env.server.run(`minecraft:kill ${cart.uuid}`, COMMAND_ANSWER_MS);
  return { ...last, maxX };
}

/** The beacon of the beacon scenarios: x, y and z of the block. A level 1 beacon reaches 20 blocks. */
const BEACON_AT = [20, FEET_Y + 1, 20] as const;
/** The beacon gives its effect every 80 ticks (4 s); the first one follows the pyramid check, so allow several cycles. */
const BEACON_CYCLE_TIMEOUT_MS = 20_000;
/** The effect the beacon gives. */
const BEACON_EFFECT = "minecraft:speed";
/** The listened event; Paper's own, which the plugin cancels. */
export const BEACON_EVENT_CLASS = "com.destroystokyo.paper.event.block.BeaconEffectEvent";

/**
 * Builds a level 1 beacon (a 3 x 3 iron pyramid base, open sky above) at {@link BEACON_AT} that gives
 * speed, and starts listening to its effect event.
 */
export async function buildBeacon(env: E2eEnv): Promise<void> {
  const [x, y, z] = BEACON_AT;
  await env.fill([x - 1, y - 1, z - 1], [x + 1, y - 1, z + 1], "iron_block");
  await env.setBlock(x, y, z, "beacon");
  await env.server.run(
    `minecraft:data merge block ${x} ${y} ${z} {primary_effect:"${BEACON_EFFECT}"}`,
    COMMAND_ANSWER_MS,
  );
  await env.listen(BEACON_EVENT_CLASS);
}

/** What the beacon did to a player since `mark`: the cancelled flags of its effect events, and whether the player carries the effect. */
export async function beaconOutcome(env: E2eEnv, mark: number, name: string) {
  const calls = env.events(mark, "BeaconEffectEvent").filter((e) => e.player === name);
  return {
    cancelled: calls.map((e) => e.cancelled),
    effect:
      (await env.matches(
        `minecraft:execute if entity @a[name=${name},nbt={active_effects:[{id:"${BEACON_EFFECT}"}]}]`,
      )) > 0,
  };
}

/** Waits until the beacon has called its event for every one of the players after `mark`; returns whether it did. */
export async function waitBeaconCycle(
  env: E2eEnv,
  mark: number,
  ...names: string[]
): Promise<boolean> {
  return env.waitUntil(
    () => names.every((n) => env.events(mark, "BeaconEffectEvent").some((e) => e.player === n)),
    BEACON_CYCLE_TIMEOUT_MS,
  );
}

/** Removes the beacon effect from the players, so that the next cycle is the only source of it. */
export async function clearEffects(env: E2eEnv, ...names: string[]): Promise<void> {
  for (const name of names) {
    await env.server.run(`minecraft:effect clear ${name}`, COMMAND_ANSWER_MS);
  }
}

/** Teleports players to `[x, z]` spots on the surface (a player who died respawns at the spawn point). */
export async function placeAt(
  env: E2eEnv,
  spots: Readonly<Record<string, readonly [number, number]>>,
) {
  for (const [name, [x, z]] of Object.entries(spots)) {
    await env.teleport(name, x, FEET_Y, z);
  }
}

/** The death messages each reader received (translation keys) after one console `kill` of the victim. */
export async function killAndRead(
  env: E2eEnv,
  victim: string,
  readers: readonly string[],
): Promise<Record<string, string[]>> {
  await env.act(async () => {
    await env.server.run(`minecraft:kill ${victim}`, COMMAND_ANSWER_MS);
  });
  return readDeaths(env, readers);
}

/** Vanilla's translation key of a death caused by `/kill`. */
export const KILL_MESSAGE = "death.attack.genericKill";

/** Whether the reader was shown exactly one death message, and it is the one of `/kill`. */
export function gotOnce(got: Readonly<Record<string, readonly string[]>>, reader: string): boolean {
  return got[reader]?.join() === KILL_MESSAGE;
}

/** Whether the reader was shown no death message at all. */
export function gotNone(got: Readonly<Record<string, readonly string[]>>, reader: string): boolean {
  return got[reader]?.length === 0;
}

/** The eggs a stack holds. */
const EGG_STACK = 16;
/** The pause between two throws: the server must see them as separate throws, and the bot's packets are paced by it. */
const THROW_GAP_MS = 120;
/** The most a throw's own traffic may keep the pause from ending. */
const THROW_SETTLE_MS = 250;

/**
 * Throws `count` eggs at the block under the player's feet, one after the other, refilling the stack
 * when it is used up. Hatching is random (one egg in eight), so a claim about hatching needs many.
 */
export async function throwEggs(env: E2eEnv, name: string, count: number): Promise<void> {
  const bot = env.bot(name);
  const at = bot.blockPosition;
  for (let thrown = 0; thrown < count; thrown++) {
    if (thrown % EGG_STACK === 0) {
      await env.hold(name, "egg", EGG_STACK);
      await bot.lookAt(at.x + 0.5, at.y - 1, at.z + 0.5);
    }
    bot.useHeldItem();
    await env.settle({ quietMs: THROW_GAP_MS, maxMs: THROW_SETTLE_MS });
  }
}

/** How many chickens exist on the server. */
export async function chickens(env: E2eEnv): Promise<number> {
  return env.matches("minecraft:execute if entity @e[type=minecraft:chicken]");
}

/** Whether the block at the position is of the material (`stone`, `wheat`...), read by the helper's block count. */
export async function isBlock(
  env: E2eEnv,
  material: string,
  x: number,
  y: number,
  z: number,
): Promise<boolean> {
  return (await env.count(material, [x, y, z], [x, y, z])) === 1;
}

/** The text of the first line of the front of the sign at the position. */
export async function signLine(env: E2eEnv, x: number, y: number, z: number): Promise<string> {
  const lines = await env.server.run(
    `minecraft:data get block ${x} ${y} ${z} front_text.messages[0]`,
    COMMAND_ANSWER_MS,
  );
  return lines.join(" ").replace(/.*data: /, "");
}

/** Makes the sign at the position empty (an oak sign standing on the ground). */
export async function placeBlankSign(env: E2eEnv, x: number, y: number, z: number): Promise<void> {
  await env.setBlock(x, y, z, "oak_sign");
  await env.server.run(
    `minecraft:data merge block ${x} ${y} ${z} {front_text:{messages:['""','""','""','""']}}`,
    COMMAND_ANSWER_MS,
  );
}

/** Sends the sign editor's result for the sign at the position, as a client does after the editor was opened. */
export async function writeSign(
  bot: TestBot,
  x: number,
  y: number,
  z: number,
  text: string,
): Promise<boolean> {
  const raw = bot.raw;
  const block = raw.blockAt(raw.entity.position.clone().set(x, y, z));
  if (block === null) {
    return false;
  }
  await raw.updateSign(block, text);
  return true;
}

/** Puts an item (or `air`) in an armor slot (`head`, `chest`, `legs`, `feet`) of a player, as a server-side change. */
export async function equip(env: E2eEnv, name: string, slot: string, item: string): Promise<void> {
  await env.helper(`e2eequip ${name} ${slot} ${item}`);
}

/** How long the structure command gets to answer. */
const STRUCTURE_ANSWER_MS = 10_000;
/** How long the ground of the village gets to load. */
const CHUNK_LOAD_TIMEOUT_MS = 15_000;

/** The village the raid scenario stands in (the structure is generated at this block), and the region over it. */
export const VILLAGE_AT = [60, FEET_Y, 60] as const;

/**
 * Generates a plains village at {@link VILLAGE_AT} and returns the console's answer. The command refuses
 * ground that is not loaded yet, so it is repeated until the chunks around the spot are (a player standing
 * there, or a forceloaded chunk a few ticks old, is enough).
 */
export async function generateVillage(env: E2eEnv): Promise<string[]> {
  const [x, y, z] = VILLAGE_AT;
  let answer: string[] = [];
  await env.waitUntil(async () => {
    answer = await env.server.run(
      `minecraft:place structure minecraft:village_plains ${x} ${y} ${z}`,
      STRUCTURE_ANSWER_MS,
    );
    return answer.some((l) => l.includes("Generated structure"));
  }, CHUNK_LOAD_TIMEOUT_MS);
  return answer;
}

/** Whether the player carries the effect (`minecraft:raid_omen`...). */
export async function hasEffect(env: E2eEnv, name: string, effect: string): Promise<boolean> {
  return (
    (await env.matches(
      `minecraft:execute if entity @a[name=${name},nbt={active_effects:[{id:"${effect}"}]}]`,
    )) > 0
  );
}

/** The game's tick rate: 20 is normal; a higher rate shortens the 30 s of a Raid Omen to seconds. */
export async function tickRate(env: E2eEnv, rate: number): Promise<void> {
  await env.server.run(`minecraft:tick rate ${rate}`, COMMAND_ANSWER_MS);
}

/** The death messages each reader holds now, read again after a window (a late message must show). */
export function readDeaths(env: E2eEnv, readers: readonly string[]): Record<string, string[]> {
  return Object.fromEntries(readers.map((name) => [name, deathMessages(env.bot(name))]));
}
