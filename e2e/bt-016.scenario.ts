import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  addMembers,
  defineRegion,
  placeBlankSign,
  prepareArena,
  setFlag,
  signLine,
  writeSign,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
const TEXT = "hello";
/** The packet that opens the sign editor. */
const OPEN_EDITOR = /open_sign/;
/** A blank front line as the data command prints it (quotes differ by version). */
const BLANK = /^'?"{2}'?$/;
const EDITED = new RegExp(`^'?"${TEXT}"'?$`);

export default scenario({
  id: "BT-016",
  title:
    "sign-edit: allow lets a non-member open and write a sign in a protected region, deny stops even a member",
  bots: [
    ADMIN,
    { username: MEMBER, recordPackets: OPEN_EDITOR },
    { username: NON_MEMBER, recordPackets: OPEN_EDITOR },
  ],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "board", [10, 10, 30, 30]);
    await addMembers(env, "board", MEMBER);
    let row = 0;

    /** A player right-clicks a blank sign (which opens the editor) and sends the text the editor would give. */
    const edit = async (who: string, x: number) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      await placeBlankSign(env, x + 1, FEET_Y, z);
      await env.teleport(who, x, FEET_Y, z);
      await env.act(() => bot.rightClickBlock(x + 1, FEET_Y, z, { face: "west" }), {
        until: () => bot.packets.length > 0,
      });
      const opened = bot.packets.length > 0;
      const wrote = await writeSign(bot, x + 1, FEET_Y, z, TEXT);
      await env.settle();
      return { opened, wrote, line: await signLine(env, x + 1, FEET_Y, z) };
    };

    await t.step("The member edits a sign in the unflagged region", async () => {
      const seen = await edit(MEMBER, 12);
      t.check({
        key: "member",
        title: "A member opens the sign editor and the text is written",
        observed: { ...seen },
        expect: {
          "the editor opened": seen.opened,
          "the sign carries the text": EDITED.test(seen.line),
        },
      });
    });

    await t.step("The non-member edits a sign in the unflagged region", async () => {
      const seen = await edit(NON_MEMBER, 18);
      await t.checkAbsent({
        key: "non-member",
        title: "A non-member cannot open the sign editor and the sign stays blank",
        control: "member",
        window: {
          ms: DELIVERY_MS,
          reason: "the editor would be opened within the tick of the click",
        },
        observe: async () => ({ ...seen }),
        expect: ({ opened, line }) => ({
          "no editor opened": !opened,
          "the sign is blank": BLANK.test(line),
        }),
      });
    });

    await t.step("The non-member edits a sign outside every region", async () => {
      const seen = await edit(NON_MEMBER, 60);
      t.check({
        key: "outside",
        title: "Outside every region a non-member opens the editor and the text is written",
        observed: { ...seen },
        expect: {
          "the editor opened": seen.opened,
          "the sign carries the text": EDITED.test(seen.line),
        },
      });
    });

    await t.step("The flag is allow and the non-member edits a sign", async () => {
      await setFlag(env, "board", "sign-edit", "allow");
      const seen = await edit(NON_MEMBER, 18);
      t.check({
        key: "allow",
        title: "With sign-edit allow a non-member opens the editor and the text is written",
        observed: { ...seen },
        expect: {
          "the editor opened": seen.opened,
          "the sign carries the text": EDITED.test(seen.line),
        },
      });
    });

    await t.step("The flag is deny and the member edits a sign", async () => {
      await setFlag(env, "board", "sign-edit", "deny");
      const seen = await edit(MEMBER, 12);
      await t.checkAbsent({
        key: "deny",
        title: "With sign-edit deny even a member cannot open the editor and the sign stays blank",
        control: "allow",
        window: {
          ms: DELIVERY_MS,
          reason: "the editor would be opened within the tick of the click",
        },
        observe: async () => ({ ...seen }),
        expect: ({ opened, line }) => ({
          "no editor opened": !opened,
          "the sign is blank": BLANK.test(line),
        }),
      });
    });
  },
});
