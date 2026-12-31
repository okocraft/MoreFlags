import { scenario } from "@okocraft/paper-e2e";
import {
  readDeaths,
  ADMIN,
  DELIVERY_MS,
  defineRegion,
  gotNone,
  gotOnce,
  grantBypass,
  killAndRead,
  placeAt,
  positionOf,
  prepareArena,
  setFlag,
} from "./support.ts";

/** Stands in the region `ra` and is the one who dies there. */
const INSIDE = "Ann";
/** Stands outside every region and plays the other victim. */
const OUTSIDE = "Cy";
/** Stands outside every region and has the bypass permission. */
const BYPASSING = "Byp";
const SPOTS = { [INSIDE]: [15, 15], [OUTSIDE]: [60, 15], [BYPASSING]: [62, 15] } as const;
const READERS = [INSIDE, OUTSIDE, BYPASSING, ADMIN] as const;

export default scenario({
  id: "BT-009",
  title:
    "send-death-message: deaths inside a region with deny are shown to nobody but bypassing players",
  bots: [ADMIN, INSIDE, OUTSIDE, BYPASSING],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "ra", [10, 10, 20, 20]);
    await grantBypass(env, BYPASSING);

    await t.step("A player outside every region dies, no flag is set", async () => {
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, OUTSIDE, READERS);
      t.check({
        key: "baseline",
        title: "Everybody is shown the death message exactly once",
        observed: { ...got },
        expect: {
          "the player in the region got it once": gotOnce(got, INSIDE),
          "the player outside got it once": gotOnce(got, OUTSIDE),
          "the bypassing player got it once": gotOnce(got, BYPASSING),
          "the plain player far away got it once": gotOnce(got, ADMIN),
        },
      });
    });

    await t.step("The region has send-death-message deny and a player in it dies", async () => {
      await setFlag(env, "ra", "send-death-message", "deny");
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, INSIDE, READERS);
      t.check({
        key: "bypass",
        title: "The bypassing player is still shown the death in the denied region, once",
        observed: { bypassing: got[BYPASSING] },
        expect: { "the bypassing player got it once": gotOnce(got, BYPASSING) },
      });
      await t.checkAbsent({
        key: "denied",
        title: "Nobody else is shown the death message, neither the dead player nor the others",
        control: "bypass",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => readDeaths(env, READERS),
        expect: (seen) => ({
          "the dead player got nothing": gotNone(seen, INSIDE),
          "the player outside got nothing": gotNone(seen, OUTSIDE),
          "the plain player far away got nothing": gotNone(seen, ADMIN),
        }),
      });
    });

    await t.step("A player outside the region dies while the flag is set", async () => {
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, OUTSIDE, READERS);
      t.check({
        key: "outside",
        title: "A death outside the region is shown to everybody, once",
        observed: { ...got },
        expect: {
          "the player in the region got it once": gotOnce(got, INSIDE),
          "the player outside got it once": gotOnce(got, OUTSIDE),
          "the bypassing player got it once": gotOnce(got, BYPASSING),
          "the plain player far away got it once": gotOnce(got, ADMIN),
        },
      });
    });

    await t.step("The flag is removed and the player in the region dies", async () => {
      await setFlag(env, "ra", "send-death-message", "");
      await placeAt(env, SPOTS);
      const at = await positionOf(env, INSIDE);
      const got = await killAndRead(env, INSIDE, READERS);
      t.check({
        key: "removed",
        title: "Without the flag the death in the region is shown to the player outside",
        observed: { at: at.x, outside: got[OUTSIDE] },
        expect: {
          "the victim stood in the region": at.x >= 10 && at.x <= 21,
          "the player outside got it once": gotOnce(got, OUTSIDE),
        },
      });
    });
  },
});
