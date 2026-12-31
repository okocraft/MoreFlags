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
  id: "BT-020",
  title:
    "placeable-blocks: in a region with the flag only the listed blocks can be placed, by anyone",
  bots: [ADMIN, MEMBER, NON_MEMBER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "site", [10, 10, 30, 30]);
    await addMembers(env, "site", MEMBER);
    await setGamemode(env, "creative", MEMBER, NON_MEMBER);
    let row = 0;

    /** The player places the held block on the floor next to them and says whether it is there. */
    const place = async (who: string, x: number, block: string) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      await env.teleport(who, x, FEET_Y, z);
      await env.hold(who, block, 5);
      await env.act(() => bot.rightClickBlock(x + 1, FEET_Y - 1, z, { face: "up" }));
      return { placed: await isBlock(env, block, x + 1, FEET_Y, z) };
    };

    await t.step("The member places stone in the unflagged region", async () => {
      const seen = await place(MEMBER, 12, "stone");
      t.check({
        key: "member",
        title: "A member places stone in the region",
        observed: { ...seen },
        expect: { "the stone is there": seen.placed },
      });
    });

    await t.step("The non-member places stone in the unflagged region", async () => {
      const seen = await place(NON_MEMBER, 18, "stone");
      await t.checkAbsent({
        key: "non-member",
        title: "A non-member cannot place stone in the protected region",
        control: "member",
        window: { ms: DELIVERY_MS, reason: "a placement is applied within the tick of the click" },
        observe: async () => ({ ...seen }),
        expect: ({ placed }) => ({ "no stone was placed": !placed }),
      });
    });

    await t.step("The region lists dirt as placeable and the non-member places dirt", async () => {
      await setFlag(env, "site", "placeable-blocks", "dirt");
      const seen = await place(NON_MEMBER, 18, "dirt");
      t.check({
        key: "listed",
        title: "With placeable-blocks dirt a non-member places dirt in the protected region",
        observed: { ...seen },
        expect: { "the dirt is there": seen.placed },
      });
    });

    await t.step(
      "The region lists dirt as placeable and the member places dirt and stone",
      async () => {
        const dirt = await place(MEMBER, 12, "dirt");
        const stone = await place(MEMBER, 12, "stone");
        t.check({
          key: "member-listed",
          title: "With placeable-blocks dirt a member still places dirt",
          observed: { dirt: dirt.placed },
          expect: { "the dirt is there": dirt.placed },
        });
        await t.checkAbsent({
          key: "member-unlisted",
          title: "With placeable-blocks dirt a member cannot place stone, which is not listed",
          control: "member-listed",
          window: {
            ms: DELIVERY_MS,
            reason: "a placement is applied within the tick of the click",
          },
          observe: async () => ({ ...stone }),
          expect: ({ placed }) => ({ "no stone was placed": !placed }),
        });
      },
    );

    await t.step("The non-member places stone in the region that lists dirt", async () => {
      const seen = await place(NON_MEMBER, 18, "stone");
      await t.checkAbsent({
        key: "non-member-unlisted",
        title: "With placeable-blocks dirt a non-member cannot place stone either",
        control: "listed",
        window: { ms: DELIVERY_MS, reason: "a placement is applied within the tick of the click" },
        observe: async () => ({ ...seen }),
        expect: ({ placed }) => ({ "no stone was placed": !placed }),
      });
    });
  },
});
