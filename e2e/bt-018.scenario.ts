import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  addMembers,
  defineRegion,
  grantBypass,
  prepareArena,
  setFlag,
  setGamemode,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
const BYPASSING = "Byp";
const CHARGES = 3;
const EVENT = "ProjectileLaunchEvent";

export default scenario({
  id: "BT-018",
  title:
    "wind-charge: a region with deny stops players from launching wind charges, by group if asked",
  setupCommands: ["time set day", "gamerule spawn_mobs false"],
  bots: [ADMIN, MEMBER, NON_MEMBER, BYPASSING],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "pad", [10, 10, 30, 30]);
    await addMembers(env, "pad", MEMBER);
    await setGamemode(env, "survival", MEMBER, NON_MEMBER, BYPASSING);
    await env.listen("org.bukkit.event.entity.ProjectileLaunchEvent");
    let row = 0;

    /** One launch, straight up; returns the cancelled flags of the launch events and how many charges the player has left. */
    const launch = async (who: string, x: number) => {
      const bot = env.bot(who);
      const z = 12 + 2 * row++;
      await env.teleport(who, x, FEET_Y, z);
      await env.hold(who, "wind_charge", CHARGES);
      await bot.lookUp();
      const mark = env.server.mark();
      await env.act(() => bot.useHeldItem(), { until: () => env.events(mark, EVENT).length > 0 });
      return {
        cancelled: env
          .events(mark, EVENT)
          .filter((e) => e.entity === "WIND_CHARGE")
          .map((e) => e.cancelled),
        left: bot.inventoryCount("wind_charge"),
      };
    };

    await t.step("A non-member launches a wind charge outside every region", async () => {
      await setFlag(env, "pad", "wind-charge", "deny");
      const seen = await launch(NON_MEMBER, 60);
      t.check({
        key: "outside",
        title: "Outside every region the wind charge is launched",
        observed: { ...seen },
        expect: {
          "the launch was not cancelled":
            seen.cancelled.length > 0 && seen.cancelled.every((c) => c === false),
          "a charge was used": seen.left === CHARGES - 1,
        },
      });
    });

    await t.step(
      "The region has wind-charge deny and a non-member and a member launch",
      async () => {
        const non = await launch(NON_MEMBER, 18);
        const member = await launch(MEMBER, 12);
        await t.checkAbsent({
          key: "denied",
          title:
            "In the region with wind-charge deny the launch is cancelled for everyone and no charge is used",
          control: "outside",
          window: {
            ms: DELIVERY_MS,
            reason: "a charge would be launched within the tick of the click",
          },
          observe: async () => ({ non, member }),
          expect: (seen) => ({
            "the non-member's launch was cancelled":
              seen.non.cancelled.length > 0 && seen.non.cancelled.every((c) => c === true),
            "the non-member kept every charge": seen.non.left === CHARGES,
            "the member's launch was cancelled":
              seen.member.cancelled.length > 0 && seen.member.cancelled.every((c) => c === true),
            "the member kept every charge": seen.member.left === CHARGES,
          }),
        });
      },
    );

    await t.step("A player with the bypass permission launches in the denied region", async () => {
      const granted = await grantBypass(env, BYPASSING);
      const seen = await launch(BYPASSING, 18);
      t.check({
        key: "bypass",
        title:
          "A player with the WorldGuard bypass permission launches the wind charge in the region",
        observed: { granted, ...seen },
        expect: {
          "the bypass is in effect": granted,
          "the launch was not cancelled":
            seen.cancelled.length > 0 && seen.cancelled.every((c) => c === false),
          "a charge was used": seen.left === CHARGES - 1,
        },
      });
    });

    await t.step("The flag is deny for non-members only", async () => {
      await setFlag(env, "pad", "wind-charge", "deny", "nonmembers");
      const member = await launch(MEMBER, 12);
      const non = await launch(NON_MEMBER, 18);
      t.check({
        key: "group-member",
        title: "With wind-charge deny -g nonmembers a member launches the wind charge",
        observed: { cancelled: member.cancelled, left: member.left },
        expect: {
          "the member's launch was not cancelled":
            member.cancelled.length > 0 && member.cancelled.every((c) => c === false),
          "a charge was used": member.left === CHARGES - 1,
        },
      });
      await t.checkAbsent({
        key: "group-non-member",
        title: "With wind-charge deny -g nonmembers a non-member's launch is cancelled",
        control: "group-member",
        window: {
          ms: DELIVERY_MS,
          reason: "a charge would be launched within the tick of the click",
        },
        observe: async () => ({ cancelled: non.cancelled, left: non.left }),
        expect: (seen) => ({
          "the non-member's launch was cancelled":
            seen.cancelled.length > 0 && seen.cancelled.every((c) => c === true),
          "the non-member kept every charge": seen.left === CHARGES,
        }),
      });
    });
  },
});
