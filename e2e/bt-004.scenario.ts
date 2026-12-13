import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  TRADE_PACKETS,
  addMembers,
  defineRegion,
  giveTrade,
  grantBypass,
  prepareArena,
  sawTradeWindow,
  setFlag,
  spawn,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
const BYPASSING = "Byp";
/** The concrete event of a click on an entity (the listened class is its parent). */
const INTERACT_EVENT = "PlayerInteractAtEntityEvent";

export default scenario({
  id: "BT-004",
  title: "villager-trade: allow, deny, passthrough and the bypass permission change who trades",
  bots: [
    ADMIN,
    { username: MEMBER, recordPackets: TRADE_PACKETS },
    { username: NON_MEMBER, recordPackets: TRADE_PACKETS },
    { username: BYPASSING, recordPackets: TRADE_PACKETS },
  ],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "shop", [10, 10, 30, 30]);
    await addMembers(env, "shop", MEMBER);
    await env.listen("org.bukkit.event.player.PlayerInteractEntityEvent");
    let row = 0;

    /** One click on a fresh villager inside the region; a villager trades with one player at a time. */
    const click = async (who: string) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      const villager = await spawn(env, "villager", "-", 15, FEET_Y, z);
      await giveTrade(env, villager);
      await env.teleport(who, 14, FEET_Y, z);
      const mark = env.server.mark();
      await env.act(() => bot.useEntity(villager.id), { until: () => sawTradeWindow(bot) });
      return {
        opened: sawTradeWindow(bot),
        cancelled: env
          .events(mark, INTERACT_EVENT)
          .some((e) => e.player === who && e.cancelled === true),
      };
    };

    await t.step("Allow: the flag is allow and the non-member clicks", async () => {
      await setFlag(env, "shop", "villager-trade", "allow");
      const seen = await click(NON_MEMBER);
      t.check({
        key: "allow",
        title: "With villager-trade allow the non-member is shown the trades",
        observed: { opened: seen.opened, cancelled: seen.cancelled },
        expect: {
          "the trade window opened": seen.opened,
          "the interaction was not cancelled": !seen.cancelled,
        },
      });
    });

    await t.step("Deny: the flag is deny and the member clicks", async () => {
      await setFlag(env, "shop", "villager-trade", "deny");
      const seen = await click(MEMBER);
      await t.checkAbsent({
        key: "deny",
        title: "With villager-trade deny even the member is not shown the trades",
        control: "allow",
        window: {
          ms: DELIVERY_MS,
          reason: "the window would be sent within the tick of the click",
        },
        observe: async () => ({ ...seen }),
        expect: ({ opened, cancelled }) => ({
          "no trade window opened": !opened,
          "the interaction was cancelled": cancelled,
        }),
      });
    });

    await t.step("Passthrough: the flag is unset and the region only passes through", async () => {
      await setFlag(env, "shop", "villager-trade", "");
      await setFlag(env, "shop", "passthrough", "allow");
      const seen = await click(NON_MEMBER);
      t.check({
        key: "passthrough",
        title:
          "A region with passthrough allow does not protect: the non-member is shown the trades",
        observed: { opened: seen.opened, cancelled: seen.cancelled },
        expect: {
          "the trade window opened": seen.opened,
          "the interaction was not cancelled": !seen.cancelled,
        },
      });
    });

    await t.step("Back to a protecting region: the non-member clicks", async () => {
      await setFlag(env, "shop", "passthrough", "");
      const seen = await click(NON_MEMBER);
      await t.checkAbsent({
        key: "protected",
        title: "Once the region protects again (no flag, no passthrough) the non-member is refused",
        control: "passthrough",
        window: {
          ms: DELIVERY_MS,
          reason: "the window would be sent within the tick of the click",
        },
        observe: async () => ({ ...seen }),
        expect: ({ opened, cancelled }) => ({
          "no trade window opened": !opened,
          "the interaction was cancelled": cancelled,
        }),
      });
    });

    await t.step("Bypass: a player with worldguard.region.bypass clicks", async () => {
      const granted = await grantBypass(env, BYPASSING);
      const seen = await click(BYPASSING);
      t.check({
        key: "bypass",
        title:
          "A player with the WorldGuard bypass permission is shown the trades in the protected region",
        observed: { granted, ...seen },
        expect: {
          "the bypass permission is in effect": granted,
          "the trade window opened": seen.opened,
          "the interaction was not cancelled": !seen.cancelled,
        },
      });
    });
  },
});
