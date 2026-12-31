import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  beaconOutcome,
  buildBeacon,
  clearEffects,
  defineRegion,
  grantBypass,
  prepareArena,
  setFlag,
  waitBeaconCycle,
} from "./support.ts";

/** Stands in `court`, the region that contains the beacon. */
const INSIDE = "In";
/** Stands outside every region, within the beacon's range. */
const OUTSIDE = "Out";
/** Stands outside every region and has the bypass permission. */
const BYPASSING = "Byp";

export default scenario({
  id: "BT-008",
  title:
    "passthrough-inside-beacon: a region can refuse the effect of its own beacon to players outside",
  bots: [ADMIN, INSIDE, OUTSIDE, BYPASSING],
  async run(env, t) {
    await prepareArena(env);
    await buildBeacon(env);
    await defineRegion(env, "court", [15, 15, 25, 25]);
    await grantBypass(env, BYPASSING);
    await env.teleport(INSIDE, 22, FEET_Y, 20);
    await env.teleport(OUTSIDE, 8, FEET_Y, 20);
    await env.teleport(BYPASSING, 8, FEET_Y, 22);

    await t.step("The court refuses the effect of its beacon to players outside", async () => {
      await setFlag(env, "court", "passthrough-inside-beacon", "deny");
      // Cycles before the flag may have given the effect (it lasts several seconds): start from none.
      await clearEffects(env, INSIDE, OUTSIDE, BYPASSING);
      const mark = env.server.mark();
      const cycle = await waitBeaconCycle(env, mark, INSIDE, OUTSIDE, BYPASSING);
      const seen = {
        inside: await beaconOutcome(env, mark, INSIDE),
        bypassing: await beaconOutcome(env, mark, BYPASSING),
      };
      t.check({
        key: "control",
        title: "A player in the court and a bypassing player outside it get the effect",
        observed: { cycle, inside: seen.inside, bypassing: seen.bypassing },
        expect: {
          "the beacon ran its effect for everyone": cycle,
          "the player in the court got the effect": seen.inside.effect,
          "the bypassing player outside got it": seen.bypassing.effect,
        },
      });
      await t.checkAbsent({
        key: "refused",
        title: "A player outside the court gets no effect and the event is cancelled",
        control: "control",
        window: { ms: DELIVERY_MS, reason: "the effect is applied within the tick of the event" },
        observe: async () => ({ ...(await beaconOutcome(env, mark, OUTSIDE)) }),
        expect: ({ cancelled, effect }) => ({
          "the effect event was called and cancelled":
            cancelled.length > 0 && cancelled.every((c) => c === true),
          "the player has no effect": !effect,
        }),
      });
    });

    await t.step("The flag is removed and the beacon cycles again", async () => {
      await setFlag(env, "court", "passthrough-inside-beacon", "");
      await clearEffects(env, INSIDE, OUTSIDE, BYPASSING);
      const mark = env.server.mark();
      const cycle = await waitBeaconCycle(env, mark, OUTSIDE);
      const outside = await beaconOutcome(env, mark, OUTSIDE);
      t.check({
        key: "removed",
        title: "Without the flag the player outside gets the effect of the beacon",
        observed: { cycle, cancelled: outside.cancelled, effect: outside.effect },
        expect: {
          "the beacon ran its effect for the player": cycle,
          "the player got the effect": outside.effect,
        },
      });
    });
  },
});
