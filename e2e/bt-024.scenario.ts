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

/** Dies in the region `outer` only. */
const VICTIM = "Dee";
/** Stands in both regions: `inner` (higher priority, isolate deny) lies inside `outer`. */
const NESTED = "Ann";
/** Stands outside every region. */
const OUTSIDE = "Cy";
const SPOTS = { [VICTIM]: [12, 15], [NESTED]: [25, 15], [OUTSIDE]: [60, 15] } as const;
const READERS = [VICTIM, NESTED, OUTSIDE, ADMIN] as const;

export default scenario({
  id: "BT-024",
  title: "isolate-death-message: a nested region with deny does not break the death message",
  skip: "Owner: NoSuchElementException in DeathMessageListener.java:92 when a player stands in the dying player's isolated region and in a higher-priority region with isolate-death-message deny; the vanilla message then goes to everybody. Bug (expected: the handler never throws and the isolation holds)?",
  bots: [ADMIN, VICTIM, NESTED, OUTSIDE],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "outer", [10, 10, 30, 30]);
    await defineRegion(env, "inner", [20, 10, 30, 30]);
    await env.server.run("rg setpriority -w world inner 5", 2_000);
    await setFlag(env, "outer", "isolate-death-message", "allow");
    await setFlag(env, "inner", "isolate-death-message", "deny");
    await placeAt(env, SPOTS);
    const got = await killAndRead(env, VICTIM, READERS);
    await t.checkAbsent({
      key: "isolated",
      title: "The death in the isolated region is not shown to a player outside every region",
      control: "baseline",
      window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
      observe: async () => readDeaths(env, READERS),
      expect: (seen) => ({
        "the player outside got nothing": gotNone(seen, OUTSIDE),
        "the plain player far away got nothing": gotNone(seen, ADMIN),
        "no handler failure was logged": !env.server.lines.some((l) =>
          l.includes("Could not pass event PlayerDeathEvent"),
        ),
      }),
    });
    t.check({
      key: "baseline",
      title: "The player who died in the region itself is shown the message, once",
      observed: { ...got },
      expect: { "the victim got it once": gotOnce(got, VICTIM) },
    });
  },
});
