import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  DELIVERY_MS,
  FEET_Y,
  defineRegion,
  grantBypass,
  positionOf,
  prepareArena,
  setFlag,
} from "./support.ts";

const TRAVELLER = "Non";
const BYPASSING = "Byp";
const NETHER = "minecraft:the_nether";
const OVERWORLD = "minecraft:overworld";
const NEAR = 1.5;

export default scenario({
  id: "BT-027",
  title: "teleport-to-spawn-on-entry: a player with the bypass permission is not sent away",
  skip: "Owner: TeleportToSpawnFlagHandler never asks for the WorldGuard bypass, so a bypassing player is teleported like everybody else (every other flag of the plugin that acts on players honours it). Bug (expected: a bypassing player stays)?",
  bots: [ADMIN, TRAVELLER, BYPASSING],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "gate", [60, 10, 70, 20]);
    await setFlag(env, "gate", "teleport-to-spawn-on-entry", NETHER);
    const granted = await grantBypass(env, BYPASSING);

    await env.teleport(TRAVELLER, 40, FEET_Y, 15);
    await env.act(() => env.teleport(TRAVELLER, 65, FEET_Y, 15));
    const sent = await env.waitUntil(
      async () => (await positionOf(env, TRAVELLER)).world === NETHER,
    );
    t.check({
      key: "teleported",
      title: "A player without the bypass is sent to the nether when entering the region",
      observed: { sent },
      expect: { "the player is in the nether": sent },
    });

    await env.teleport(BYPASSING, 40, FEET_Y, 15);
    await env.act(() => env.teleport(BYPASSING, 65, FEET_Y, 15));
    await t.checkAbsent({
      key: "bypass",
      title: "A player with the bypass permission stays in the region",
      control: "teleported",
      window: { ms: DELIVERY_MS, reason: "the handler teleports within a tick of the move" },
      observe: async () => ({ granted, ...(await positionOf(env, BYPASSING)) }),
      expect: ({ granted: has, world, x }) => ({
        "the bypass is in effect": has,
        "the player is still in the overworld": world === OVERWORLD,
        "the player stayed at the entry spot": Math.abs(x - 65.5) < NEAR,
      }),
    });
  },
});
