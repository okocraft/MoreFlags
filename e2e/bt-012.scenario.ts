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

/** The victim and a team mate, in the region `ra`. */
const VICTIM = "Ann";
const MATE = "Bea";
/** In the region, in no team. */
const STRANGER = "Cy";
/** Outside the region. */
const OUTSIDE = "Dee";
const SPOTS = {
  [VICTIM]: [15, 15],
  [MATE]: [17, 15],
  [STRANGER]: [15, 17],
  [OUTSIDE]: [60, 15],
} as const;
/** How long the console gets to answer a team command. */
const TEAM_COMMAND_MS = 2_000;
const READERS = [VICTIM, MATE, STRANGER, OUTSIDE, ADMIN] as const;

export default scenario({
  id: "BT-012",
  title:
    "Death messages: the scoreboard team's death message visibility still applies inside an isolated region",
  bots: [ADMIN, VICTIM, MATE, STRANGER, OUTSIDE],
  setupCommands: ["minecraft:team add reds"],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "ra", [10, 10, 20, 20]);
    await setFlag(env, "ra", "isolate-death-message", "allow");
    for (const member of [VICTIM, MATE]) {
      await env.server.run(`minecraft:team join reds ${member}`, TEAM_COMMAND_MS);
    }

    const kill = async (option: string) => {
      await env.server.run(
        `minecraft:team modify reds deathMessageVisibility ${option}`,
        TEAM_COMMAND_MS,
      );
      await placeAt(env, SPOTS);
      return killAndRead(env, VICTIM, READERS);
    };

    await t.step("The team shows its deaths to everybody and the victim dies", async () => {
      const got = await kill("always");
      t.check({
        key: "always",
        title:
          "With visibility always, exactly the players in the region are shown the death message",
        observed: { ...got },
        expect: {
          "the victim got it once": gotOnce(got, VICTIM),
          "the team mate got it once": gotOnce(got, MATE),
          "the stranger in the region got it once": gotOnce(got, STRANGER),
          "the player outside got nothing": gotNone(got, OUTSIDE),
        },
      });
    });

    await t.step("The team hides its deaths from other teams and the victim dies", async () => {
      await kill("hideForOtherTeams");
      await t.checkAbsent({
        key: "other-teams",
        title:
          "With visibility hideForOtherTeams only the victim's team mate is shown the death message",
        control: "always",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => readDeaths(env, READERS),
        expect: (seen) => ({
          "the victim got nothing (as in vanilla, the team's message is for the others)": gotNone(
            seen,
            VICTIM,
          ),
          "the team mate got it once": gotOnce(seen, MATE),
          "the stranger in the region got nothing": gotNone(seen, STRANGER),
          "the player outside got nothing": gotNone(seen, OUTSIDE),
        }),
      });
    });

    await t.step("The team hides its deaths from its own members and the victim dies", async () => {
      await kill("hideForOwnTeam");
      await t.checkAbsent({
        key: "own-team",
        title:
          "With visibility hideForOwnTeam the team is shown nothing and the stranger in the region still is",
        control: "always",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => readDeaths(env, READERS),
        expect: (seen) => ({
          "the victim got nothing": gotNone(seen, VICTIM),
          "the team mate got nothing": gotNone(seen, MATE),
          "the stranger in the region got it once": gotOnce(seen, STRANGER),
          "the player outside got nothing": gotNone(seen, OUTSIDE),
        }),
      });
    });

    await t.step("The team shows nothing and the victim dies", async () => {
      await kill("never");
      await t.checkAbsent({
        key: "never",
        title: "With visibility never nobody is shown the death message",
        control: "always",
        window: { ms: DELIVERY_MS, reason: "a message would be sent within the tick of the death" },
        observe: async () => readDeaths(env, READERS),
        expect: (seen) => ({
          "the victim got nothing": gotNone(seen, VICTIM),
          "the team mate got nothing": gotNone(seen, MATE),
          "the stranger in the region got nothing": gotNone(seen, STRANGER),
          "the player outside got nothing": gotNone(seen, OUTSIDE),
        }),
      });
    });
  },
});
