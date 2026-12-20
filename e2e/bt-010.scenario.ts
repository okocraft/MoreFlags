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

/** Stands in the region `rb` that does not want to receive death messages. */
const INSIDE = "Ann";
/** Stands outside every region and plays the victim. */
const OUTSIDE = "Cy";
/** Stands in `rb` and has the bypass permission. */
const BYPASSING = "Byp";
const SPOTS = { [INSIDE]: [35, 15], [OUTSIDE]: [60, 15], [BYPASSING]: [37, 15] } as const;
const READERS = [INSIDE, OUTSIDE, BYPASSING, ADMIN] as const;

export default scenario({
  id: "BT-010",
  title: "receive-death-message: players in a region with deny are shown no death messages",
  bots: [ADMIN, INSIDE, OUTSIDE, BYPASSING],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "rb", [30, 10, 40, 20]);
    await grantBypass(env, BYPASSING);
    await setFlag(env, "rb", "receive-death-message", "deny");

    await t.step("A player outside the region dies", async () => {
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, OUTSIDE, READERS);
      t.check({
        key: "others",
        title:
          "The bypassing player in the region and the player far away are shown the message once",
        observed: { bypassing: got[BYPASSING], admin: got[ADMIN], outside: got[OUTSIDE] },
        expect: {
          "the bypassing player got it once": gotOnce(got, BYPASSING),
          "the plain player far away got it once": gotOnce(got, ADMIN),
        },
      });
      await t.checkAbsent({
        key: "denied",
        title: "The player in the region with receive-death-message deny is shown nothing",
        control: "others",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => readDeaths(env, READERS),
        expect: (seen) => ({ "the player in the region got nothing": gotNone(seen, INSIDE) }),
      });
    });

    await t.step("The player in the region dies", async () => {
      await placeAt(env, SPOTS);
      const got = await killAndRead(env, INSIDE, READERS);
      t.check({
        key: "sent",
        title:
          "The other players are shown the death of a player who does not receive messages themselves",
        observed: { outside: got[OUTSIDE], admin: got[ADMIN] },
        expect: {
          "the player outside got it once": gotOnce(got, OUTSIDE),
          "the plain player far away got it once": gotOnce(got, ADMIN),
        },
      });
    });

    await t.step("The flag is removed and a player outside dies", async () => {
      await setFlag(env, "rb", "receive-death-message", "");
      await placeAt(env, SPOTS);
      const at = await positionOf(env, INSIDE);
      const got = await killAndRead(env, OUTSIDE, READERS);
      t.check({
        key: "removed",
        title: "Without the flag the player in the region is shown the death message",
        observed: { at: at.x, inside: got[INSIDE] },
        expect: {
          "the player stood in the region": at.x >= 30 && at.x <= 41,
          "the player in the region got it once": gotOnce(got, INSIDE),
        },
      });
    });
  },
});
