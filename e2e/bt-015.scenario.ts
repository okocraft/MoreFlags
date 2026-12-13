import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  addMembers,
  defineRegion,
  prepareArena,
  setFlag,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
/** The crop starts at age 0; bone meal adds at least two stages, so any other age means it grew. */
const UNGROWN = "wheat[age=0]";

export default scenario({
  id: "BT-015",
  title:
    "fertilize: allow lets a non-member use bone meal in a protected region, deny stops even a member",
  bots: [ADMIN, MEMBER, NON_MEMBER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "field", [10, 10, 30, 30]);
    await addMembers(env, "field", MEMBER);
    let row = 0;

    /** Plants a wheat seedling next to the player and applies bone meal; returns whether the crop grew. */
    const fertilize = async (who: string, x: number) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      await env.setBlock(x + 1, FEET_Y - 1, z, "farmland");
      await env.setBlock(x + 1, FEET_Y, z, UNGROWN);
      await env.teleport(who, x, FEET_Y, z);
      await env.hold(who, "bone_meal", 5);
      await env.act(() => bot.rightClickBlock(x + 1, FEET_Y, z, { face: "up" }));
      const ungrown = await env.matches(
        `minecraft:execute if block ${x + 1} ${FEET_Y} ${z} minecraft:${UNGROWN}`,
      );
      const wheat = await env.matches(
        `minecraft:execute if block ${x + 1} ${FEET_Y} ${z} minecraft:wheat`,
      );
      return { grew: ungrown === 0 && wheat === 1 };
    };

    await t.step("The member applies bone meal in the unflagged region", async () => {
      const seen = await fertilize(MEMBER, 12);
      t.check({
        key: "member",
        title: "A member's bone meal grows the crop in the region",
        observed: { ...seen },
        expect: { "the crop grew": seen.grew },
      });
    });

    await t.step("The non-member applies bone meal in the unflagged region", async () => {
      const seen = await fertilize(NON_MEMBER, 18);
      await t.checkAbsent({
        key: "non-member",
        title: "A non-member's bone meal does not grow the crop in the protected region",
        control: "member",
        window: { ms: DELIVERY_MS, reason: "growth happens within the tick of the click" },
        observe: async () => ({ ...seen }),
        expect: ({ grew }) => ({ "the crop did not grow": !grew }),
      });
    });

    await t.step("The non-member applies bone meal outside every region", async () => {
      const seen = await fertilize(NON_MEMBER, 60);
      t.check({
        key: "outside",
        title: "Outside every region a non-member's bone meal grows the crop",
        observed: { ...seen },
        expect: { "the crop grew": seen.grew },
      });
    });

    await t.step("The flag is allow and the non-member applies bone meal", async () => {
      await setFlag(env, "field", "fertilize", "allow");
      const seen = await fertilize(NON_MEMBER, 18);
      t.check({
        key: "allow",
        title: "With fertilize allow a non-member's bone meal grows the crop in the region",
        observed: { ...seen },
        expect: { "the crop grew": seen.grew },
      });
    });

    await t.step("The flag is deny and the member applies bone meal", async () => {
      await setFlag(env, "field", "fertilize", "deny");
      const seen = await fertilize(MEMBER, 12);
      await t.checkAbsent({
        key: "deny",
        title: "With fertilize deny even a member's bone meal does not grow the crop",
        control: "allow",
        window: { ms: DELIVERY_MS, reason: "growth happens within the tick of the click" },
        observe: async () => ({ ...seen }),
        expect: ({ grew }) => ({ "the crop did not grow": !grew }),
      });
    });
  },
});
