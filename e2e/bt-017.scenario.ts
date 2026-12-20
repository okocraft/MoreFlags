import { scenario } from "@okocraft/paper-e2e";
import {
  COMMAND_ANSWER_MS,
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  addMembers,
  defineRegion,
  prepareArena,
  setFlag,
} from "./support.ts";

const MEMBER = "Mem";

export default scenario({
  id: "BT-017",
  title: "place-cobweb-on-death: a region with deny keeps the Weaving effect from leaving cobwebs",
  bots: [ADMIN, MEMBER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "web", [10, 10, 30, 30]);
    await addMembers(env, "web", MEMBER);

    /** The bearer of Weaving dies at `x`, 20; returns the cobwebs left within 8 blocks, and removes them. */
    const die = async (x: number) => {
      const from = [x - 8, FEET_Y, 12] as const;
      const to = [x + 8, FEET_Y + 5, 28] as const;
      await env.teleport(MEMBER, x, FEET_Y, 20);
      await env.server.run(
        `minecraft:effect give ${MEMBER} minecraft:weaving 30 0`,
        COMMAND_ANSWER_MS,
      );
      await env.act(async () => {
        await env.server.run(`minecraft:kill ${MEMBER}`, COMMAND_ANSWER_MS);
      });
      const cobwebs = await env.count("cobweb", from, to);
      await env.fill(from, to, "air");
      return cobwebs;
    };

    await t.step("A member with Weaving dies outside every region", async () => {
      const cobwebs = await die(60);
      t.check({
        key: "outside",
        title: "Outside every region the death leaves cobwebs",
        observed: { cobwebs },
        expect: { "cobwebs were placed": cobwebs > 0 },
      });
    });

    await t.step("A member with Weaving dies in the unflagged region", async () => {
      const cobwebs = await die(20);
      t.check({
        key: "member",
        title: "In an unflagged region the death of a member leaves cobwebs",
        observed: { cobwebs },
        expect: { "cobwebs were placed": cobwebs > 0 },
      });
    });

    await t.step("The flag is deny and the member dies in the region", async () => {
      await setFlag(env, "web", "place-cobweb-on-death", "deny");
      const cobwebs = await die(20);
      await t.checkAbsent({
        key: "denied",
        title: "In the region with place-cobweb-on-death deny the death leaves no cobweb",
        control: "member",
        window: { ms: DELIVERY_MS, reason: "cobwebs are placed within the tick of the death" },
        observe: async () => ({ cobwebs }),
        expect: (seen) => ({ "no cobweb was placed": seen.cobwebs === 0 }),
      });
    });
  },
});
