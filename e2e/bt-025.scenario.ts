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

const INSIDE = "Ann";
const OUTSIDE = "Cy";
const SPOTS = { [INSIDE]: [15, 15], [OUTSIDE]: [60, 15] } as const;
const READERS = [INSIDE, OUTSIDE, ADMIN] as const;

export default scenario({
  id: "BT-025",
  title:
    "send-death-message: a denied death is shown to nobody even when no player is left to see it",
  skip: "Owner: when every online player is suppressed the MONITOR handler returns at DeathMessageListener.java:147-149 without clearing the death message, so vanilla broadcasts it to everybody. Bug (expected: nobody is shown the message)?",
  bots: [ADMIN, INSIDE, OUTSIDE],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "ra", [10, 10, 20, 20]);
    await setFlag(env, "ra", "send-death-message", "deny");
    await placeAt(env, SPOTS);
    const denied = await killAndRead(env, INSIDE, READERS);
    await t.checkAbsent({
      key: "leak",
      title: "With every player suppressed nobody is shown the death message",
      control: "delivered",
      window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
      observe: async () => readDeaths(env, READERS),
      expect: (seen) => ({
        "the dead player got nothing": gotNone(seen, INSIDE),
        "the player outside got nothing": gotNone(seen, OUTSIDE),
        "the plain player far away got nothing": gotNone(seen, ADMIN),
      }),
    });
    await setFlag(env, "ra", "send-death-message", "");
    await placeAt(env, SPOTS);
    const delivered = await killAndRead(env, INSIDE, READERS);
    t.check({
      key: "delivered",
      title: "Without the flag the same death is shown to the players, once",
      observed: { denied, delivered },
      expect: {
        "the player outside got it once": gotOnce(delivered, OUTSIDE),
        "the plain player far away got it once": gotOnce(delivered, ADMIN),
      },
    });
  },
});
