import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  defineRegion,
  equip,
  grantBypass,
  positionOf,
  prepareArena,
  setFlag,
} from "./support.ts";

const WEARER = "Non";
const BYPASSING = "Byp";
const MESSAGE = "No helmet here";
/** Where the players wait outside the region, and where they stand in it. */
const OUT_X = 40;
const IN_X = 65;

export default scenario({
  id: "BT-021",
  title:
    "armor-blacklist-*: a listed item in its slot gets the message of the region, on entry and on equip",
  bots: [ADMIN, WEARER, BYPASSING],
  setupCommands: ["gamerule show_advancement_messages false"],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "gear", [60, 10, 70, 20]);
    await setFlag(env, "gear", "armor-blacklist-head", "diamond_helmet");
    await setFlag(env, "gear", "message-on-armor-denied", `&c${MESSAGE}`);
    const wearer = env.bot(WEARER);
    const bypassing = env.bot(BYPASSING);

    const told = (bot: typeof wearer) => bot.messages.filter((m) => m.text === MESSAGE).length;
    /** The player stands outside, wears the item in the slot, and walks (teleports) into the region. */
    const enter = async (who: string, slot: string, item: string) => {
      await equip(env, who, "head", "air");
      await env.teleport(who, OUT_X, FEET_Y, 15);
      await equip(env, who, slot, item);
      await env.act(() => env.teleport(who, IN_X, FEET_Y, 15), {
        until: () => told(env.bot(who)) > 0,
      });
    };

    await t.step("The player wears a diamond helmet and enters the region", async () => {
      await enter(WEARER, "head", "diamond_helmet");
      t.check({
        key: "enter",
        title: "Entering the region with the listed helmet gives the message of the region, once",
        observed: { messages: wearer.received().messages },
        expect: { "the message was shown once": told(wearer) === 1 },
      });
    });

    await t.step("The player wears an iron helmet and enters the region", async () => {
      await enter(WEARER, "head", "iron_helmet");
      await t.checkAbsent({
        key: "other-item",
        title: "Entering with an item that is not listed gives no message",
        control: "enter",
        window: { ms: DELIVERY_MS, reason: "the check runs one tick after the move" },
        observe: async () => ({
          messages: wearer.received().messages,
          x: (await positionOf(env, WEARER)).x,
        }),
        expect: ({ messages, x }) => ({
          "the player is in the region": x >= IN_X - 1,
          "no message was shown": !messages.includes(MESSAGE),
        }),
      });
    });

    await t.step("The listed item is worn in another slot and the player enters", async () => {
      await enter(WEARER, "chest", "diamond_helmet");
      await t.checkAbsent({
        key: "other-slot",
        title: "A diamond helmet worn on the chest does not match the head blacklist",
        control: "enter",
        window: { ms: DELIVERY_MS, reason: "the check runs one tick after the move" },
        observe: async () => ({
          messages: wearer.received().messages,
          x: (await positionOf(env, WEARER)).x,
        }),
        expect: ({ messages, x }) => ({
          "the player is in the region": x >= IN_X - 1,
          "no message was shown": !messages.includes(MESSAGE),
        }),
      });
    });

    await t.step(
      "Inside the region the player puts on an iron helmet and then a diamond helmet",
      async () => {
        await equip(env, WEARER, "chest", "air");
        await env.act(() => equip(env, WEARER, "head", "iron_helmet"));
        const iron = told(wearer);
        await env.act(() => equip(env, WEARER, "head", "diamond_helmet"), {
          until: () => told(wearer) > 0,
        });
        t.check({
          key: "equip",
          title:
            "Putting on the listed helmet inside the region gives the message, once; the iron helmet did not",
          observed: { afterIron: iron, afterDiamond: told(wearer) },
          expect: {
            "the iron helmet gave no message": iron === 0,
            "the diamond helmet gave one": told(wearer) === 1,
          },
        });
      },
    );

    await t.step(
      "A player with the bypass permission enters wearing the listed helmet",
      async () => {
        await grantBypass(env, BYPASSING);
        await enter(BYPASSING, "head", "diamond_helmet");
        await t.checkAbsent({
          key: "bypass",
          title: "A player with the WorldGuard bypass permission gets no message",
          control: "enter",
          window: { ms: DELIVERY_MS, reason: "the check runs one tick after the move" },
          observe: async () => ({ messages: bypassing.received().messages }),
          expect: ({ messages }) => ({ "no message was shown": !messages.includes(MESSAGE) }),
        });
      },
    );
  },
});
