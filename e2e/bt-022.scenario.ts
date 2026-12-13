import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  defineRegion,
  equip,
  positionOf,
  prepareArena,
  setFlag,
} from "./support.ts";

const WEARER = "Non";
const MESSAGE = "Denied";
const OUT_X = 40;
/** A spot near the target of the valid teleport flag, in blocks. */
const NEAR = 1.5;

export default scenario({
  id: "BT-022",
  title:
    "teleport-on-armor-denied: a player who wears a listed item is sent to the given position, by a valid value only",
  bots: [ADMIN, WEARER],
  setupCommands: ["gamerule show_advancement_messages false"],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "gate", [60, 10, 70, 20]);
    await defineRegion(env, "bad", [80, 10, 90, 20]);
    await defineRegion(env, "far", [100, 10, 110, 20]);
    const flagAnswers = [];
    for (const region of ["gate", "bad", "far"]) {
      flagAnswers.push(await setFlag(env, region, "armor-blacklist-head", "diamond_helmet"));
    }
    flagAnswers.push(await setFlag(env, "gate", "teleport-on-armor-denied", "0.5,-60,0.5"));
    flagAnswers.push(await setFlag(env, "bad", "teleport-on-armor-denied", "1,2"));
    flagAnswers.push(await setFlag(env, "bad", "message-on-armor-denied", MESSAGE));
    flagAnswers.push(
      await setFlag(env, "far", "teleport-on-armor-denied", "8,70,8,0,0,world_nether"),
    );
    const flagsSet = flagAnswers.every((answer) =>
      answer.some((l) => l.includes("Region flag") && l.includes(" set on ")),
    );
    const wearer = env.bot(WEARER);

    /** The player wears the item outside and enters the region at x. */
    const enter = async (item: string, x: number) => {
      await equip(env, WEARER, "head", "air");
      await env.teleport(WEARER, OUT_X, FEET_Y, 15);
      await equip(env, WEARER, "head", item);
      await env.act(() => env.teleport(WEARER, x, FEET_Y, 15));
    };

    await t.step("The player wears the listed helmet and enters the first region", async () => {
      await enter("diamond_helmet", 65);
      const arrived = await env.waitUntil(
        async () => (await positionOf(env, WEARER)).x < NEAR + 10,
      );
      const at = await positionOf(env, WEARER);
      t.check({
        key: "teleported",
        title: "A listed helmet gets the player teleported to the position of the flag",
        observed: { flagsSet, arrived, x: at.x, y: at.y, z: at.z, world: at.world },
        expect: {
          "all seven flags were set": flagsSet,
          "the player arrived near x 0.5 and z 0.5":
            arrived && Math.abs(at.x - 0.5) < NEAR && Math.abs(at.z - 0.5) < NEAR,
        },
      });
    });

    await t.step("The player wears an iron helmet and enters the first region", async () => {
      await enter("iron_helmet", 65);
      await t.checkAbsent({
        key: "not-listed",
        title: "An item that is not listed does not get the player teleported",
        control: "teleported",
        window: {
          ms: DELIVERY_MS,
          reason: "the check and the teleport run within a few ticks of the move",
        },
        observe: async () => ({ ...(await positionOf(env, WEARER)) }),
        expect: ({ x, z }) => ({
          "the player stayed at the entry spot":
            Math.abs(x - 65.5) < NEAR && Math.abs(z - 15.5) < NEAR,
        }),
      });
    });

    await t.step(
      "The player wears the listed helmet and enters the region with a malformed position",
      async () => {
        await enter("diamond_helmet", 85);
        await env.settle();
        await t.checkAbsent({
          key: "malformed",
          title:
            "A position with fewer than three numbers is ignored: the player is told, and stays",
          control: "teleported",
          window: {
            ms: DELIVERY_MS,
            reason: "the teleport would run within a few ticks of the move",
          },
          observe: async () => ({
            ...(await positionOf(env, WEARER)),
            told: wearer.received().messages.includes(MESSAGE),
          }),
          expect: ({ x, z, told }) => ({
            "the player was told that the item is denied": told,
            "the player stayed at the entry spot":
              Math.abs(x - 85.5) < NEAR && Math.abs(z - 15.5) < NEAR,
          }),
        });
      },
    );

    await t.step(
      "The player wears the listed helmet and enters the region that names another world",
      async () => {
        await enter("diamond_helmet", 105);
        const arrived = await env.waitUntil(
          async () => (await positionOf(env, WEARER)).world === "minecraft:the_nether",
        );
        const at = await positionOf(env, WEARER);
        t.check({
          key: "world",
          title: "A sixth element names the world the player is sent to",
          observed: { arrived, world: at.world, x: at.x, z: at.z },
          expect: {
            "the player is in the nether": arrived,
            "the player is at x 8 and z 8": Math.abs(at.x - 8) < NEAR && Math.abs(at.z - 8) < NEAR,
          },
        });
      },
    );
  },
});
