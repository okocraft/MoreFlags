import { scenario } from "@okocraft/paper-e2e";
import {
  COMMAND_ANSWER_MS,
  readDeaths,
  ADMIN,
  DELIVERY_MS,
  gotNone,
  gotOnce,
  killAndRead,
  placeAt,
  prepareArena,
} from "./support.ts";

const VICTIM = "Cy";
const OTHER = "Ann";
const SPOTS = { [VICTIM]: [60, 15], [OTHER]: [62, 15] } as const;
const READERS = [VICTIM, OTHER, ADMIN] as const;

export default scenario({
  id: "BT-029",
  title: "Death messages: the show_death_messages game rule still hides every death message",
  skip: "Owner: only the LOW handler checks the game rule (DeathMessageListener.java:50); the MONITOR filter re-sends whatever message the event still carries (from line 141), so with show_death_messages false the plugin may show the message anyway. Bug (expected: no message)?",
  bots: [ADMIN, VICTIM, OTHER],
  async run(env, t) {
    await prepareArena(env);
    await env.server.run("minecraft:gamerule show_death_messages true", COMMAND_ANSWER_MS);
    await placeAt(env, SPOTS);
    const shown = await killAndRead(env, VICTIM, READERS);
    t.check({
      key: "rule-on",
      title: "With the game rule on everybody is shown the death message once",
      observed: { ...shown },
      expect: {
        "the dead player got it once": gotOnce(shown, VICTIM),
        "the other player got it once": gotOnce(shown, OTHER),
        "the plain player far away got it once": gotOnce(shown, ADMIN),
      },
    });
    await env.server.run("minecraft:gamerule show_death_messages false", COMMAND_ANSWER_MS);
    await placeAt(env, SPOTS);
    await killAndRead(env, VICTIM, READERS);
    await t.checkAbsent({
      key: "rule-off",
      title: "With the game rule off nobody is shown a death message",
      control: "rule-on",
      window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
      observe: async () => readDeaths(env, READERS),
      expect: (seen) => ({
        "the dead player got nothing": gotNone(seen, VICTIM),
        "the other player got nothing": gotNone(seen, OTHER),
        "the plain player far away got nothing": gotNone(seen, ADMIN),
      }),
    });
  },
});
