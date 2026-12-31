import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  addMembers,
  attack,
  defineRegion,
  grantBypass,
  healthOf,
  prepareArena,
  setFlag,
  setGamemode,
  spawn,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
const BYPASSING = "Byp";
/** A husk's health: it does not burn in daylight (a zombie does), so any change is the hit. */
const FULL_HEALTH = 20;
/** Whether the mob lost health (a dead mob reads as gone). */
const hurt = (seen: { health: number | "gone" }) => seen.health !== FULL_HEALTH;
/** The name that makes the mob protected; the unnamed control has none (`-`). */
const NAME = "Pet";

export default scenario({
  id: "BT-005",
  title: "damage-named-entity: a named mob in a protected region can only be hit by members",
  bots: [ADMIN, MEMBER, NON_MEMBER, BYPASSING],
  setupCommands: ["difficulty normal", "time set day", "gamerule spawn_mobs false"],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "yard", [10, 10, 30, 30]);
    await addMembers(env, "yard", MEMBER);
    await setGamemode(env, "survival", MEMBER, NON_MEMBER, BYPASSING);
    await env.listen("org.bukkit.event.entity.EntityDamageByEntityEvent");
    let row = 0;

    /** One hit by `who` on a fresh husk next to the player; returns whether it was hurt and whether the damage event ended up cancelled. */
    const hit = async (who: string, name: string, x: number) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      const husk = await spawn(env, "husk", name, x + 1, FEET_Y, z);
      await env.teleport(who, x, FEET_Y, z);
      await env.hold(who, "diamond_sword", 1);
      const mark = env.server.mark();
      await env.act(() => attack(bot, husk));
      return {
        health: await healthOf(env, husk),
        cancelled: env
          .events(mark, "EntityDamageByEntityEvent")
          .some((e) => e.entity === "HUSK" && e.cancelled === true),
      };
    };
    await t.step("The member hits a named husk inside the region", async () => {
      const seen = await hit(MEMBER, NAME, 12);
      t.check({
        key: "member",
        title: "A member hurts the named mob in the region",
        observed: { health: seen.health, cancelled: seen.cancelled },
        expect: {
          "the husk lost health": hurt(seen),
          "the damage was not cancelled": !seen.cancelled,
        },
      });
    });

    await t.step("The non-member hits a named husk inside the region", async () => {
      const seen = await hit(NON_MEMBER, NAME, 18);
      await t.checkAbsent({
        key: "non-member",
        title: "A non-member does not hurt the named mob in the region",
        control: "member",
        window: { ms: DELIVERY_MS, reason: "damage is applied within the tick of the hit" },
        observe: async () => ({ health: seen.health, cancelled: seen.cancelled }),
        expect: ({ health, cancelled }) => ({
          "the husk kept its health": health === FULL_HEALTH,
          "the damage was cancelled": cancelled,
        }),
      });
    });

    await t.step("The non-member hits an unnamed husk inside the region", async () => {
      const seen = await hit(NON_MEMBER, "-", 18);
      t.check({
        key: "unnamed",
        title: "A non-member hurts an unnamed mob in the region (only named mobs are protected)",
        observed: { health: seen.health, cancelled: seen.cancelled },
        expect: {
          "the husk lost health": hurt(seen),
          "the damage was not cancelled": !seen.cancelled,
        },
      });
    });

    await t.step("The non-member hits a named husk outside any region", async () => {
      const seen = await hit(NON_MEMBER, NAME, 60);
      t.check({
        key: "outside",
        title: "Outside every region a non-member hurts the named mob",
        observed: { health: seen.health, cancelled: seen.cancelled },
        expect: {
          "the husk lost health": hurt(seen),
          "the damage was not cancelled": !seen.cancelled,
        },
      });
    });

    await t.step(
      "A player with the bypass permission hits a named husk inside the region",
      async () => {
        const granted = await grantBypass(env, BYPASSING);
        const seen = await hit(BYPASSING, NAME, 18);
        t.check({
          key: "bypass",
          title: "A player with the WorldGuard bypass permission hurts the named mob in the region",
          observed: { granted, health: seen.health, cancelled: seen.cancelled },
          expect: { "the bypass is in effect": granted, "the husk lost health": hurt(seen) },
        });
      },
    );

    await t.step("The flag is allow and the non-member hits a named husk", async () => {
      await setFlag(env, "yard", "damage-named-entity", "allow");
      const seen = await hit(NON_MEMBER, NAME, 18);
      t.check({
        key: "allow",
        title: "With damage-named-entity allow a non-member hurts the named mob",
        observed: { health: seen.health, cancelled: seen.cancelled },
        expect: {
          "the husk lost health": hurt(seen),
          "the damage was not cancelled": !seen.cancelled,
        },
      });
    });

    await t.step("The flag is deny and the member hits a named and an unnamed husk", async () => {
      await setFlag(env, "yard", "damage-named-entity", "deny");
      const named = await hit(MEMBER, NAME, 12);
      const plain = await hit(MEMBER, "-", 12);
      await t.checkAbsent({
        key: "deny",
        title:
          "With damage-named-entity deny even a member does not hurt the named mob, but hurts an unnamed one",
        control: "allow",
        window: { ms: DELIVERY_MS, reason: "damage is applied within the tick of the hit" },
        observe: async () => ({
          named: named.health,
          namedCancelled: named.cancelled,
          unnamed: plain.health,
        }),
        expect: ({ named: n, namedCancelled, unnamed }) => ({
          "the named husk kept its health": n === FULL_HEALTH,
          "the damage to it was cancelled": namedCancelled,
          "the unnamed husk lost health": unnamed !== FULL_HEALTH,
        }),
      });
    });
  },
});
