import { scenario } from "@okocraft/paper-e2e";
import { ADMIN, defineRegion, flagWasSet, prepareArena, rg, setFlag } from "./support.ts";

/** The state flags and a value for each: build-like ones first. */
const STATE_FLAGS = [
  ["villager-trade", "deny"],
  ["damage-named-entity", "deny"],
  ["vehicle-entry", "deny"],
  ["passthrough-outside-beacon", "deny"],
  ["passthrough-inside-beacon", "deny"],
  ["send-death-message", "deny"],
  ["receive-death-message", "deny"],
  ["isolate-death-message", "allow"],
  ["raid", "deny"],
  ["egg-spawn-chick", "deny"],
  ["fertilize", "allow"],
  ["sign-edit", "allow"],
  ["place-cobweb-on-death", "deny"],
  ["wind-charge", "deny"],
] as const;

/** The flags that hold block types or item types. */
const SET_FLAGS = [
  ["breakable-blocks", "stone,dirt"],
  ["placeable-blocks", "oak_planks"],
  ["armor-blacklist-head", "diamond_helmet"],
  ["armor-blacklist-chest", "netherite_chestplate"],
  ["armor-blacklist-legs", "iron_leggings"],
  ["armor-blacklist-feet", "leather_boots"],
] as const;

/** The flags that hold text. */
const STRING_FLAGS = [
  ["message-on-armor-denied", "&cNo-helmet"],
  ["teleport-on-armor-denied", "1,2,3"],
  ["teleport-to-spawn-on-entry", "minecraft:overworld"],
] as const;

export default scenario({
  id: "BT-001",
  title: "Flag registration: every flag is known to /rg flag and takes values of its type",
  bots: [ADMIN],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "known", [10, 10, 20, 20]);

    const apply = async (flags: readonly (readonly [string, string])[]) => {
      const accepted: Record<string, boolean> = {};
      for (const [flag, value] of flags) {
        accepted[flag] = flagWasSet(await setFlag(env, "known", flag, value), flag);
      }
      return accepted;
    };

    await t.step("The 14 state flags are set from the console", async () => {
      const accepted = await apply(STATE_FLAGS);
      t.check({
        key: "state-flags",
        title: "Every state flag of the plugin is accepted with allow or deny",
        observed: { accepted },
        expect: {
          "all 14 state flags were set":
            Object.values(accepted).length === 14 && Object.values(accepted).every(Boolean),
        },
      });
    });

    await t.step("The block and item flags are set from the console", async () => {
      const accepted = await apply(SET_FLAGS);
      t.check({
        key: "set-flags",
        title: "Every block type flag and item type flag is accepted with a list of types",
        observed: { accepted },
        expect: {
          "all 6 set flags were set":
            Object.values(accepted).length === 6 && Object.values(accepted).every(Boolean),
        },
      });
    });

    await t.step("The text flags are set from the console", async () => {
      const accepted = await apply(STRING_FLAGS);
      t.check({
        key: "string-flags",
        title: "Every text flag is accepted",
        observed: { accepted },
        expect: {
          "all 3 text flags were set":
            Object.values(accepted).length === 3 && Object.values(accepted).every(Boolean),
        },
      });
    });

    await t.step("The region is shown with /rg info", async () => {
      const info = (await rg(env, "info", "known")).join("\n");
      const names = [...STATE_FLAGS, ...SET_FLAGS, ...STRING_FLAGS].map(([flag]) => flag);
      const missing = names.filter((flag) => !info.includes(`${flag}:`));
      t.check({
        key: "info",
        title: "The region info lists all 23 flags with their values",
        observed: { missing },
        expect: { "no flag is missing from the info": missing.length === 0 },
      });
    });

    await t.step("Values of the wrong type are given", async () => {
      const block = await setFlag(env, "known", "breakable-blocks", "notablock");
      const item = await setFlag(env, "known", "armor-blacklist-head", "notanitem");
      const state = await setFlag(env, "known", "raid", "maybe");
      t.check({
        key: "invalid",
        title: "An unknown block, an unknown item and a bad state are refused",
        observed: { block, item, state },
        expect: {
          "the unknown block was refused":
            !flagWasSet(block, "breakable-blocks") &&
            block.some((l) => l.includes("Unknown block type")),
          "the unknown item was refused": !flagWasSet(item, "armor-blacklist-head"),
          "the bad state was refused": !flagWasSet(state, "raid"),
        },
      });
    });

    await t.step("A build-like flag is set on the global region", async () => {
      const deny = await setFlag(env, "__global__", "villager-trade", "deny");
      t.check({
        key: "global",
        title: "villager-trade deny is accepted on the global region",
        observed: { deny },
        expect: { "deny was set": flagWasSet(deny, "villager-trade") },
      });
    });
  },
});
