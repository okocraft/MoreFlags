import { scenario } from "@okocraft/paper-e2e";
import {
  COMMAND_ANSWER_MS,
  ADMIN,
  VILLAGE_AT,
  defineRegion,
  generateVillage,
  grantBypass,
  hasEffect,
  prepareArena,
  setFlag,
  setGamemode,
  tickRate,
} from "./support.ts";

const PLAYER = "Byp";
const OMEN = "minecraft:raid_omen";
const TRIGGER = "RaidTriggerEvent";
/** The omen runs 30 s of game time; at the raised tick rate that is a few seconds of real time. */
const OMEN_RUN_MS = 30_000;
const OMEN_WAIT_MS = 15_000;
const FAST_TICKS = 300;
const NORMAL_TICKS = 20;

export default scenario({
  id: "BT-026",
  title: "raid: a player with the bypass permission can start a raid in a region with raid deny",
  skip: "Owner: the bypass is honoured when the Raid Omen is given (RaidListener.java:84) but not when the raid starts (RaidListener.java:52 asks canRaid before the cause is stored), so a bypassing player gets the omen and the raid is cancelled. Bug (expected: the raid starts for a bypassing player)?",
  bots: [ADMIN, PLAYER],
  setupCommands: ["difficulty normal", "gamerule spawn_mobs false"],
  async run(env, t) {
    await prepareArena(env);
    await env.teleport(PLAYER, ...VILLAGE_AT);
    await env.settle();
    await generateVillage(env);
    await defineRegion(env, "village", [40, 40, 100, 100]);
    await setFlag(env, "village", "raid", "deny");
    await setGamemode(env, "survival", PLAYER);
    const granted = await grantBypass(env, PLAYER);
    await env.listen("org.bukkit.event.raid.RaidTriggerEvent");
    const [x, y, z] = VILLAGE_AT;
    await env.teleport(PLAYER, x, y, z);
    await env.server.run(
      `minecraft:effect give ${PLAYER} minecraft:bad_omen 100 0`,
      COMMAND_ANSWER_MS,
    );
    const turned = await env.waitUntil(async () => hasEffect(env, PLAYER, OMEN), OMEN_WAIT_MS);
    t.check({
      key: "omen",
      title: "A player with the bypass permission gets the Raid Omen in the region with raid deny",
      observed: { granted, turned },
      expect: { "the bypass is in effect": granted, "the player has Raid Omen": turned },
    });
    const mark = env.server.mark();
    await tickRate(env, FAST_TICKS);
    const reached = await env.waitUntil(() => env.events(mark, TRIGGER).length > 0, OMEN_RUN_MS);
    await tickRate(env, NORMAL_TICKS);
    t.check({
      key: "trigger",
      title: "The raid of the bypassing player starts",
      observed: { reached, cancelled: env.events(mark, TRIGGER).map((e) => e.cancelled) },
      expect: {
        "the raid event was called": reached,
        "the raid event was not cancelled": env
          .events(mark, TRIGGER)
          .every((e) => e.cancelled === false),
      },
    });
  },
});
