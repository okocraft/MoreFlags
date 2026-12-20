import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  addMembers,
  defineRegion,
  isBlock,
  prepareArena,
  setFlag,
  setGamemode,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";

export default scenario({
  id: "BT-019",
  title:
    "breakable-blocks: in a region with the flag only the listed blocks can be broken, by anyone",
  bots: [ADMIN, MEMBER, NON_MEMBER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "quarry", [10, 10, 30, 30]);
    await addMembers(env, "quarry", MEMBER);
    await setGamemode(env, "creative", MEMBER, NON_MEMBER);
    let row = 0;

    /** Puts the block next to the player, breaks it with a left click (instant in creative mode) and says whether it is gone. */
    const breakBlock = async (who: string, x: number, block: string) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      await env.setBlock(x + 1, FEET_Y, z, block);
      await env.teleport(who, x, FEET_Y, z);
      await env.act(() => bot.leftClickBlock(x + 1, FEET_Y, z));
      return { gone: !(await isBlock(env, block, x + 1, FEET_Y, z)) };
    };

    await t.step("The member breaks stone in the unflagged region", async () => {
      const seen = await breakBlock(MEMBER, 12, "stone");
      t.check({
        key: "member",
        title: "A member breaks stone in the region",
        observed: { ...seen },
        expect: { "the stone is gone": seen.gone },
      });
    });

    await t.step("The non-member breaks stone in the unflagged region", async () => {
      const seen = await breakBlock(NON_MEMBER, 18, "stone");
      await t.checkAbsent({
        key: "non-member",
        title: "A non-member cannot break stone in the protected region",
        control: "member",
        window: {
          ms: DELIVERY_MS,
          reason: "a creative break is applied within the tick of the click",
        },
        observe: async () => ({ ...seen }),
        expect: ({ gone }) => ({ "the stone is still there": !gone }),
      });
    });

    await t.step("The region lists dirt as breakable and the non-member breaks dirt", async () => {
      await setFlag(env, "quarry", "breakable-blocks", "dirt");
      const seen = await breakBlock(NON_MEMBER, 18, "dirt");
      t.check({
        key: "listed",
        title: "With breakable-blocks dirt a non-member breaks dirt in the protected region",
        observed: { ...seen },
        expect: { "the dirt is gone": seen.gone },
      });
    });

    await t.step(
      "The region lists dirt as breakable and the member breaks dirt and stone",
      async () => {
        const dirt = await breakBlock(MEMBER, 12, "dirt");
        const stone = await breakBlock(MEMBER, 12, "stone");
        t.check({
          key: "member-listed",
          title: "With breakable-blocks dirt a member still breaks dirt",
          observed: { dirt: dirt.gone },
          expect: { "the dirt is gone": dirt.gone },
        });
        await t.checkAbsent({
          key: "member-unlisted",
          title: "With breakable-blocks dirt a member cannot break stone, which is not listed",
          control: "member-listed",
          window: {
            ms: DELIVERY_MS,
            reason: "a creative break is applied within the tick of the click",
          },
          observe: async () => ({ ...stone }),
          expect: ({ gone }) => ({ "the stone is still there": !gone }),
        });
      },
    );

    await t.step("The non-member breaks stone in the region that lists dirt", async () => {
      const seen = await breakBlock(NON_MEMBER, 18, "stone");
      await t.checkAbsent({
        key: "non-member-unlisted",
        title: "With breakable-blocks dirt a non-member cannot break stone either",
        control: "listed",
        window: {
          ms: DELIVERY_MS,
          reason: "a creative break is applied within the tick of the click",
        },
        observe: async () => ({ ...seen }),
        expect: ({ gone }) => ({ "the stone is still there": !gone }),
      });
    });
  },
});
