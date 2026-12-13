import { scenario } from "@okocraft/paper-e2e";
import {
  COMMAND_ANSWER_MS,
  ADMIN,
  VILLAGE_AT,
  defineRegion,
  generateVillage,
  hasEffect,
  prepareArena,
  setFlag,
  setGamemode,
  tickRate,
} from "./support.ts";

const PLAYER = "Non";
const OMEN = "minecraft:raid_omen";
const TRIGGER = "RaidTriggerEvent";
const WAVE = "RaidSpawnWaveEvent";
/** Bad Omen turns into Raid Omen in a village within a few ticks; this is how long "it did not turn" is observed. */
const OMEN_WINDOW_MS = 6_000;
/** The omen runs 30 s of game time; at the raised tick rate that is a few seconds of real time. */
const OMEN_RUN_MS = 30_000;
const OMEN_WAIT_MS = OMEN_WINDOW_MS;
/** Game ticks per second while the omen runs out. */
const FAST_TICKS = 300;
const NORMAL_TICKS = 20;
const RAIDERS = "minecraft:execute if entity @e[type=#minecraft:raiders]";

export default scenario({
  id: "BT-013",
  title:
    "raid: a region with deny keeps the Raid Omen from a player and cancels a raid that was about to start",
  bots: [ADMIN, PLAYER],
  setupCommands: ["difficulty normal", "gamerule spawn_mobs false"],
  async run(env, t) {
    await prepareArena(env);
    await env.teleport(PLAYER, ...VILLAGE_AT);
    await env.settle();
    const generated = await generateVillage(env);
    await defineRegion(env, "village", [40, 40, 100, 100]);
    await setGamemode(env, "survival", PLAYER);
    await env.listen("org.bukkit.event.raid.RaidTriggerEvent");
    await env.listen("org.bukkit.event.raid.RaidSpawnWaveEvent");
    const [x, y, z] = VILLAGE_AT;
    const stand = async () => env.teleport(PLAYER, x, y, z);
    /** Gives the player Bad Omen in the village and waits for it to turn into Raid Omen. */
    const omenAfterBad = async () => {
      await env.server.run(`minecraft:effect clear ${PLAYER}`, COMMAND_ANSWER_MS);
      await env.server.run(
        `minecraft:effect give ${PLAYER} minecraft:bad_omen 100 0`,
        COMMAND_ANSWER_MS,
      );
      return env.waitUntil(async () => hasEffect(env, PLAYER, OMEN), OMEN_WAIT_MS);
    };

    await t.step("The region has raid deny and the player gets Bad Omen", async () => {
      await setFlag(env, "village", "raid", "deny");
      await env.server.run(`minecraft:effect clear ${PLAYER}`, COMMAND_ANSWER_MS);
      await stand();
      await env.server.run(
        `minecraft:effect give ${PLAYER} minecraft:bad_omen 100 0`,
        COMMAND_ANSWER_MS,
      );
      await env.act(async () => undefined);
      await t.checkAbsent({
        key: "omen-denied",
        title: "In the region with raid deny the player's Bad Omen does not turn into Raid Omen",
        control: "omen",
        window: {
          ms: OMEN_WINDOW_MS,
          reason: "the conversion takes a few ticks in a village; the control shows how long",
        },
        observe: async () => ({ omen: await hasEffect(env, PLAYER, OMEN) }),
        expect: ({ omen }) => ({ "the player has no Raid Omen": !omen }),
      });
    });

    await t.step("The flag is removed and the player gets Bad Omen again", async () => {
      await setFlag(env, "village", "raid", "");
      await stand();
      const turned = await omenAfterBad();
      t.check({
        key: "omen",
        title: "Without the flag the player's Bad Omen turns into Raid Omen in the village",
        observed: { generated, turned },
        expect: {
          "the village was generated": generated.some((l) => l.includes("Generated structure")),
          "the player has Raid Omen": turned,
        },
      });
    });

    await t.step("The flag is set while the omen runs and the omen runs out", async () => {
      // The omen of the previous step is still running.
      const carrying = await hasEffect(env, PLAYER, OMEN);
      await setFlag(env, "village", "raid", "deny");
      const mark = env.server.mark();
      await tickRate(env, FAST_TICKS);
      const reached = await env.waitUntil(() => env.events(mark, TRIGGER).length > 0, OMEN_RUN_MS);
      await tickRate(env, NORMAL_TICKS);
      const triggers = env.events(mark, TRIGGER);
      await t.checkAbsent({
        key: "trigger-denied",
        title:
          "A raid that would start in the region with raid deny is cancelled and no raider appears",
        control: "trigger",
        window: {
          ms: OMEN_WINDOW_MS,
          reason: "the first wave comes some seconds after the raid starts",
        },
        observe: async () => ({
          carrying,
          reached,
          cancelled: triggers.map((e) => e.cancelled),
          waves: env.events(mark, WAVE).length,
          raiders: await env.matches(RAIDERS),
        }),
        expect: ({ carrying: had, reached: seen, cancelled, waves, raiders }) => ({
          "the player had the omen before the flag was set": had,
          "the omen ran out and called the raid event": seen,
          "the raid event was cancelled":
            cancelled.length > 0 && cancelled.every((c) => c === true),
          "no wave was spawned": waves === 0,
          "no raider exists": raiders === 0,
        }),
      });
    });

    await t.step("The flag is removed and the omen runs out again", async () => {
      await setFlag(env, "village", "raid", "");
      await stand();
      const turned = await omenAfterBad();
      const mark = env.server.mark();
      await tickRate(env, FAST_TICKS);
      const reached = await env.waitUntil(() => env.events(mark, TRIGGER).length > 0, OMEN_RUN_MS);
      await tickRate(env, NORMAL_TICKS);
      t.check({
        key: "trigger",
        title: "Without the flag the raid starts when the omen runs out",
        observed: { turned, reached, cancelled: env.events(mark, TRIGGER).map((e) => e.cancelled) },
        expect: {
          "the player had Raid Omen": turned,
          "the raid event was called": reached,
          "the raid event was not cancelled": env
            .events(mark, TRIGGER)
            .every((e) => e.cancelled === false),
        },
      });
    });
  },
});
