import { scenario } from "@okocraft/paper-e2e";
import {
  COMMAND_ANSWER_MS,
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  chickens,
  defineRegion,
  prepareArena,
  setFlag,
  setGamemode,
  throwEggs,
} from "./support.ts";

const THROWER = "Non";
/** Eggs per round: an egg hatches one time in eight, so none of 100 hatching has a chance below one in a million. */
const EGGS = 100;
/** At least this share of the thrown eggs must have landed (the event is called for each landing), or the round proves nothing. */
const LANDED_SHARE = 0.8;
const EVENT = "PlayerEggThrowEvent";

export default scenario({
  id: "BT-014",
  title: "egg-spawn-chick: eggs landing in a region with deny hatch no chicks",
  setupCommands: ["time set day", "gamerule spawn_mobs false"],
  bots: [ADMIN, THROWER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "coop", [10, 10, 30, 30]);
    await setGamemode(env, "survival", THROWER);
    await env.listen("org.bukkit.event.player.PlayerEggThrowEvent");

    /** One round of eggs from the given spot; the chicks are removed afterwards. */
    const round = async (x: number) => {
      await env.server.run("minecraft:kill @e[type=minecraft:chicken]", COMMAND_ANSWER_MS);
      await env.teleport(THROWER, x, FEET_Y, 20);
      const mark = env.server.mark();
      await throwEggs(env, THROWER, EGGS);
      const landed = env.events(mark, EVENT).length;
      return { landed, chicks: await chickens(env) };
    };
    const clearChicks = async () => {
      await env.server.run("minecraft:kill @e[type=minecraft:chicken]", COMMAND_ANSWER_MS);
    };

    await t.step("Eggs are thrown outside every region", async () => {
      const seen = await round(60);
      await clearChicks();
      t.check({
        key: "outside",
        title: "Outside every region the eggs hatch chicks",
        observed: { thrown: EGGS, landed: seen.landed, chicks: seen.chicks },
        expect: {
          "most eggs landed": seen.landed >= EGGS * LANDED_SHARE,
          "some chicks hatched": seen.chicks > 0,
        },
      });
    });

    await t.step("The region has egg-spawn-chick deny and eggs are thrown in it", async () => {
      await setFlag(env, "coop", "egg-spawn-chick", "deny");
      const seen = await round(20);
      await t.checkAbsent({
        key: "denied",
        title: "In the region with egg-spawn-chick deny no egg hatches a chick",
        control: "outside",
        window: {
          ms: DELIVERY_MS,
          reason: "a chick is spawned within the tick of the egg landing",
        },
        observe: async () => ({ landed: seen.landed, chicks: await chickens(env) }),
        expect: ({ landed, chicks }) => ({
          "most eggs landed": landed >= EGGS * LANDED_SHARE,
          "no chick hatched": chicks === 0,
        }),
      });
    });

    await t.step("The flag is removed and eggs are thrown in the region again", async () => {
      await setFlag(env, "coop", "egg-spawn-chick", "");
      const seen = await round(20);
      t.check({
        key: "removed",
        title: "Without the flag the eggs thrown in the region hatch chicks",
        observed: { landed: seen.landed, chicks: seen.chicks },
        expect: {
          "most eggs landed": seen.landed >= EGGS * LANDED_SHARE,
          "some chicks hatched": seen.chicks > 0,
        },
      });
    });
  },
});
