import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  defineRegion,
  flagWasSet,
  positionOf,
  prepareArena,
  setFlag,
} from "./support.ts";

const TRAVELLER = "Non";
const NETHER = "minecraft:the_nether";
const OVERWORLD = "minecraft:overworld";
const NEAR = 1.5;

export default scenario({
  id: "BT-023",
  title:
    "teleport-to-spawn-on-entry: entering the region sends the player to the spawn of the named world",
  bots: [ADMIN, TRAVELLER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "gate", [60, 10, 70, 20]);
    await defineRegion(env, "nowhere", [80, 10, 90, 20]);
    await defineRegion(env, "garbled", [100, 10, 110, 20]);
    const flagsSet = [
      await setFlag(env, "gate", "teleport-to-spawn-on-entry", NETHER),
      await setFlag(env, "nowhere", "teleport-to-spawn-on-entry", "minecraft:nowhere"),
      await setFlag(env, "garbled", "teleport-to-spawn-on-entry", "Not A Key!"),
    ].map((answer) => flagWasSet(answer, "teleport-to-spawn-on-entry"));

    /** The traveller starts in the overworld outside the regions and enters one at x. */
    const enter = async (x: number) => {
      await env.teleport(TRAVELLER, 40, FEET_Y, 15, { world: OVERWORLD });
      await env.act(() => env.teleport(TRAVELLER, x, FEET_Y, 15));
    };

    await t.step("The traveller enters the region that names the nether", async () => {
      await enter(65);
      const arrived = await env.waitUntil(
        async () => (await positionOf(env, TRAVELLER)).world === NETHER,
      );
      const at = await positionOf(env, TRAVELLER);
      t.check({
        key: "teleported",
        title: "Entering the region sends the player to the spawn point of the nether",
        observed: { flagsSet, arrived, world: at.world, x: at.x, z: at.z },
        expect: {
          "all three flags were set": flagsSet.every(Boolean),
          "the player is in the nether": arrived,
        },
      });
    });

    await t.step(
      "The traveller enters the region that names a world that does not exist",
      async () => {
        await enter(85);
        await t.checkAbsent({
          key: "unknown-world",
          title: "A world key that names no world is ignored and the player stays",
          control: "teleported",
          window: { ms: DELIVERY_MS, reason: "the handler teleports within a tick of the move" },
          observe: async () => ({ ...(await positionOf(env, TRAVELLER)) }),
          expect: ({ world, x }) => ({
            "the player is still in the overworld": world === OVERWORLD,
            "the player stayed at the entry spot": Math.abs(x - 85.5) < NEAR,
          }),
        });
      },
    );

    await t.step("The traveller enters the region whose value is not a key", async () => {
      await enter(105);
      await t.checkAbsent({
        key: "garbled",
        title: "A value that is not a valid key is ignored and the player stays",
        control: "teleported",
        window: { ms: DELIVERY_MS, reason: "the handler teleports within a tick of the move" },
        observe: async () => ({ ...(await positionOf(env, TRAVELLER)) }),
        expect: ({ world, x }) => ({
          "the player is still in the overworld": world === OVERWORLD,
          "the player stayed at the entry spot": Math.abs(x - 105.5) < NEAR,
        }),
      });
    });
  },
});
