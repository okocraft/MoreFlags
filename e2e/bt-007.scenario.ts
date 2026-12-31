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

/** Stands inside the `zone` region (x 25 to 35), outside which the beacon at x = 20 is. */
const INSIDE = "In";
/** Stands outside every region, within the beacon's range. */
const OUTSIDE = "Out";
/** Stands inside `zone` and has the bypass permission. */
const BYPASSING = "Byp";
/** Stands inside `court`, the region that contains the beacon. */
const IN_COURT = "Cov";

export default scenario({
  id: "BT-007",
  title:
    "passthrough-outside-beacon: a region can refuse the effect of a beacon that is outside it",
  bots: [ADMIN, INSIDE, OUTSIDE, BYPASSING, IN_COURT],
  async run(env, t) {
    await prepareArena(env);
    await buildBeacon(env);
    await defineRegion(env, "zone", [25, 15, 35, 25]);
    await defineRegion(env, "court", [15, 15, 22, 25]);
    await grantBypass(env, BYPASSING);
    await env.teleport(INSIDE, 30, FEET_Y, 20);
    await env.teleport(BYPASSING, 30, FEET_Y, 22);
    await env.teleport(OUTSIDE, 10, FEET_Y, 20);
    await env.teleport(IN_COURT, 17, FEET_Y, 20);

    await t.step("The zone refuses the effect of a beacon outside it", async () => {
      await setFlag(env, "zone", "passthrough-outside-beacon", "deny");
      // Cycles before the flag may have given the effect (it lasts several seconds): start from none.
      await clearEffects(env, INSIDE, OUTSIDE, BYPASSING, IN_COURT);
      const mark = env.server.mark();
      const cycle = await waitBeaconCycle(env, mark, INSIDE, OUTSIDE, BYPASSING, IN_COURT);
      const seen = {
        outside: await beaconOutcome(env, mark, OUTSIDE),
        inside: await beaconOutcome(env, mark, INSIDE),
        bypassing: await beaconOutcome(env, mark, BYPASSING),
        court: await beaconOutcome(env, mark, IN_COURT),
      };
      t.check({
        key: "control",
        title:
          "A player outside the zone, a bypassing player in it and a player in the region of the beacon get the effect",
        observed: { cycle, ...seen },
        expect: {
          "the beacon ran its effect for everyone": cycle,
          "the player outside got the effect": seen.outside.effect,
          "the bypassing player in the zone got it": seen.bypassing.effect,
          "the player in the region that holds the beacon got it": seen.court.effect,
        },
      });
      await t.checkAbsent({
        key: "refused",
        title:
          "A player in the zone, which has passthrough-outside-beacon deny, gets no effect and the event is cancelled",
        control: "control",
        window: { ms: DELIVERY_MS, reason: "the effect is applied within the tick of the event" },
        observe: async () => ({ ...(await beaconOutcome(env, mark, INSIDE)) }),
        expect: ({ cancelled, effect }) => ({
          "the effect event was called and cancelled":
            cancelled.length > 0 && cancelled.every((c) => c === true),
          "the player has no effect": !effect,
        }),
      });
    });

    await t.step("The flag is removed and the beacon cycles again", async () => {
      await setFlag(env, "zone", "passthrough-outside-beacon", "");
      await clearEffects(env, INSIDE, OUTSIDE, BYPASSING, IN_COURT);
      const mark = env.server.mark();
      const cycle = await waitBeaconCycle(env, mark, INSIDE);
      const inside = await beaconOutcome(env, mark, INSIDE);
      t.check({
        key: "removed",
        title: "Without the flag the player in the zone gets the effect of the beacon",
        observed: { cycle, cancelled: inside.cancelled, effect: inside.effect },
        expect: {
          "the beacon ran its effect for the player": cycle,
          "the player got the effect": inside.effect,
        },
      });
    });
  },
});
