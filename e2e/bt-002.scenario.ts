import { scenario } from "@okocraft/paper-e2e";
import { ADMIN, defineRegion, prepareArena, rg, setFlag } from "./support.ts";

/** One flag of each type, and the text `/rg info` shows for it. */
const FLAGS = [
  ["villager-trade", "deny", "villager-trade: DENY"],
  ["send-death-message", "deny", "send-death-message: DENY"],
  ["breakable-blocks", "stone,dirt", "breakable-blocks: [minecraft:stone, minecraft:dirt]"],
  ["armor-blacklist-head", "diamond_helmet", "armor-blacklist-head: [minecraft:diamond_helmet]"],
  ["message-on-armor-denied", "&cNo-helmet", "message-on-armor-denied: No-helmet"],
  [
    "teleport-to-spawn-on-entry",
    "minecraft:overworld",
    "teleport-to-spawn-on-entry: minecraft:overworld",
  ],
] as const;

export default scenario({
  id: "BT-002",
  title: "Flag registration: flags set on a region are still there after the server restarts",
  bots: [ADMIN],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "keep", [10, 10, 20, 20]);
    for (const [flag, value] of FLAGS) {
      await setFlag(env, "keep", flag, value);
    }
    const before = (await rg(env, "info", "keep")).join("\n");

    await t.step("The server is stopped and started again with the same data", async () => {
      await env.stop();
      await env.start({ fresh: false });
      const after = (await rg(env, "info", "keep")).join("\n");
      const lost = FLAGS.filter(([, , shown]) => !after.includes(shown)).map(([flag]) => flag);
      t.check({
        key: "kept",
        title: "After the restart the region still has every flag, with its value",
        observed: { shownBefore: before.includes("villager-trade"), lost },
        expect: {
          "the flags were set before the restart": FLAGS.every(([, , shown]) =>
            before.includes(shown),
          ),
          "no flag was lost": lost.length === 0,
        },
      });
      const changed = await setFlag(env, "keep", "wind-charge", "deny");
      t.check({
        key: "usable",
        title: "After the restart the flags can still be set",
        observed: { changed },
        expect: {
          "wind-charge was set": changed.some((l) => l.includes("Region flag wind-charge set on")),
        },
      });
    });
  },
});
