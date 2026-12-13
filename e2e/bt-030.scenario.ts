import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  COMMAND_ANSWER_MS,
  FEET_Y,
  addMembers,
  defineRegion,
  prepareArena,
  setFlag,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";

export default scenario({
  id: "BT-030",
  title:
    "place-cobweb-on-death: allow lets a non-member's death leave cobwebs in a protected region",
  skip: "Owner: place-cobweb-on-death allow does not lift WorldGuard's own protection (the dead player is the cause of the block change), so a non-member's Weaving leaves nothing in a protected region even with allow. The flag is default-allow and not in the README; fertilize and sign-edit do override WorldGuard. Intended (the flag can only deny)?",
  bots: [ADMIN, MEMBER, NON_MEMBER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "web", [10, 10, 30, 30]);
    await addMembers(env, "web", MEMBER);

    const die = async (who: string) => {
      const from = [12, FEET_Y, 12] as const;
      const to = [28, FEET_Y + 5, 28] as const;
      await env.teleport(who, 20, FEET_Y, 20);
      await env.server.run(
        `minecraft:effect give ${who} minecraft:weaving 30 0`,
        COMMAND_ANSWER_MS,
      );
      await env.act(async () => {
        await env.server.run(`minecraft:kill ${who}`, COMMAND_ANSWER_MS);
      });
      const cobwebs = await env.count("cobweb", from, to);
      await env.fill(from, to, "air");
      return cobwebs;
    };

    const member = await die(MEMBER);
    t.check({
      key: "member",
      title: "A member's death in the unflagged region leaves cobwebs",
      observed: { cobwebs: member },
      expect: { "cobwebs were placed": member > 0 },
    });
    await setFlag(env, "web", "place-cobweb-on-death", "allow");
    const non = await die(NON_MEMBER);
    t.check({
      key: "allowed",
      title: "With place-cobweb-on-death allow a non-member's death in the region leaves cobwebs",
      observed: { cobwebs: non },
      expect: { "cobwebs were placed": non > 0 },
    });
  },
});
