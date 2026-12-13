import { scenario } from "@okocraft/paper-e2e";
import {
  readDeaths,
  ADMIN,
  DELIVERY_MS,
  defineRegion,
  gotNone,
  gotOnce,
  killAndRead,
  placeAt,
  prepareArena,
  setFlag,
} from "./support.ts";

/** The two players in the region `ra`. */
const INSIDE = "Ann";
const INSIDE_TOO = "Bea";
/** The two players outside every region. */
const OUTSIDE = "Cy";
const OUTSIDE_TOO = "Dee";
const SPOTS = {
  [INSIDE]: [15, 15],
  [INSIDE_TOO]: [17, 15],
  [OUTSIDE]: [60, 15],
  [OUTSIDE_TOO]: [62, 15],
} as const;
const READERS = [INSIDE, INSIDE_TOO, OUTSIDE, OUTSIDE_TOO, ADMIN] as const;

export default scenario({
  id: "BT-011",
  title:
    "isolate-death-message: deaths in the region are shown only inside it, and deaths outside only outside",
  bots: [ADMIN, INSIDE, INSIDE_TOO, OUTSIDE, OUTSIDE_TOO],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "ra", [10, 10, 20, 20]);

    await t.step("A player in the unflagged region dies", async () => {
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, INSIDE, READERS);
      t.check({
        key: "baseline",
        title: "Without the flag everybody is shown the message, once",
        observed: { ...got },
        expect: {
          "Ann got it once": gotOnce(got, INSIDE),
          "Bea got it once": gotOnce(got, INSIDE_TOO),
          "Cy got it once": gotOnce(got, OUTSIDE),
          "Dee got it once": gotOnce(got, OUTSIDE_TOO),
          "the plain player far away got it once": gotOnce(got, ADMIN),
        },
      });
    });

    await t.step("The region has isolate-death-message allow and a player in it dies", async () => {
      await setFlag(env, "ra", "isolate-death-message", "allow");
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, INSIDE, READERS);
      t.check({
        key: "inside",
        title: "The other player in the region is shown the death message, once",
        observed: { insideToo: got[INSIDE_TOO] },
        expect: {
          "the other player in the region got it once": gotOnce(got, INSIDE_TOO),
        },
      });
      await t.checkAbsent({
        key: "inside-hidden",
        title: "Nobody outside the region is shown the death message",
        control: "inside",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => ({
          outside: got[OUTSIDE],
          outsideToo: got[OUTSIDE_TOO],
          admin: got[ADMIN],
        }),
        expect: ({ outside, outsideToo, admin }) => ({
          "the first player outside got nothing": outside?.length === 0,
          "the second player outside got nothing": outsideToo?.length === 0,
          "the plain player far away got nothing": admin?.length === 0,
        }),
      });
    });

    await t.step("A player outside the region dies while the flag is set", async () => {
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, OUTSIDE, READERS);
      t.check({
        key: "outside",
        title: "The other players outside the region are shown the death message, once",
        observed: { outsideToo: got[OUTSIDE_TOO], outside: got[OUTSIDE], admin: got[ADMIN] },
        expect: {
          "the other player outside got it once": gotOnce(got, OUTSIDE_TOO),
          "the plain player far away got it once": gotOnce(got, ADMIN),
        },
      });
      await t.checkAbsent({
        key: "outside-hidden",
        title: "Nobody in the region is shown a death from outside it",
        control: "outside",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => readDeaths(env, READERS),
        expect: (seen) => ({
          "the first player in the region got nothing": gotNone(seen, INSIDE),
          "the second player in the region got nothing": gotNone(seen, INSIDE_TOO),
        }),
      });
    });
  },
});
