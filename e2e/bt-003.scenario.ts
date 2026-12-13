import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  TRADE_PACKETS,
  addMembers,
  defineRegion,
  giveTrade,
  prepareArena,
  sawTradeWindow,
  spawn,
} from "./support.ts";

/** The concrete event of a click on an entity (the listened class is its parent). */
const INTERACT_EVENT = "PlayerInteractAtEntityEvent";
const MEMBER = "Mem";
const NON_MEMBER = "Non";

export default scenario({
  id: "BT-003",
  title: "villager-trade: in a protected region only members trade; outside regions everybody does",
  bots: [
    ADMIN,
    { username: MEMBER, recordPackets: TRADE_PACKETS },
    { username: NON_MEMBER, recordPackets: TRADE_PACKETS },
  ],
  async run(env, t) {
    const [mem, non] = [env.bot(MEMBER), env.bot(NON_MEMBER)];
    await prepareArena(env);
    await defineRegion(env, "shop", [10, 10, 30, 30]);
    await addMembers(env, "shop", MEMBER);
    // One villager per click: a villager trades with one player at a time, and the member's window stays open.
    const forMember = await spawn(env, "villager", "-", 15, FEET_Y, 15);
    const forNonMember = await spawn(env, "villager", "-", 15, FEET_Y, 18);
    const outside = await spawn(env, "villager", "-", 60, FEET_Y, 15);
    for (const villager of [forMember, forNonMember, outside]) {
      await giveTrade(env, villager);
    }
    await env.listen("org.bukkit.event.player.PlayerInteractEntityEvent");

    await t.step("The member clicks the villager inside the region", async () => {
      await env.teleport(MEMBER, 14, FEET_Y, 15);
      const mark = env.server.mark();
      await env.act(() => mem.useEntity(forMember.id), { until: () => sawTradeWindow(mem) });
      t.check({
        key: "member",
        title: "The member of the region is shown the villager's trades",
        observed: { packets: mem.received(), events: env.events(mark, INTERACT_EVENT) },
        expect: {
          "the trade window opened": sawTradeWindow(mem),
          "the interaction event was not cancelled": env
            .events(mark, INTERACT_EVENT)
            .some((e) => e.player === MEMBER && e.cancelled === false),
        },
      });
    });

    await t.step("The non-member clicks the villager inside the region", async () => {
      await env.teleport(NON_MEMBER, 14, FEET_Y, 18);
      const mark = env.server.mark();
      await env.act(() => non.useEntity(forNonMember.id));
      await t.checkAbsent({
        key: "non-member",
        title: "The non-member is not shown the trades and the interaction is cancelled",
        control: "member",
        window: {
          ms: DELIVERY_MS,
          reason: "the window would be sent within the tick of the click",
        },
        observe: async () => ({
          opened: sawTradeWindow(non),
          events: env.events(mark, INTERACT_EVENT),
        }),
        expect: ({ opened, events }) => ({
          "no trade window opened": !opened,
          "the interaction event ended up cancelled": events.some(
            (e) => e.player === NON_MEMBER && e.cancelled === true,
          ),
        }),
      });
    });

    await t.step("The non-member clicks the villager outside any region", async () => {
      await env.teleport(NON_MEMBER, 59, FEET_Y, 15);
      await env.act(() => non.useEntity(outside.id), { until: () => sawTradeWindow(non) });
      t.check({
        key: "outside",
        title: "Outside every region the non-member is shown the villager's trades",
        observed: { packets: non.received() },
        expect: { "the trade window opened": sawTradeWindow(non) },
      });
    });
  },
});
