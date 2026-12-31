import { scenario } from "@okocraft/paper-e2e";
import {
  ADMIN,
  addMembers,
  defineRegion,
  grantBypass,
  prepareArena,
  rideEast,
  setFlag,
} from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
const BYPASSING = "Byp";
/** The region spans x 30 to 40 (blocks, inclusive: 30.0 to 41.0); a ride that bounces stops west of it. */
const REGION_WEST = 30;
const REGION_EAST = 41;
const CART = "MINECART";
/** Margin after the ride was followed to a standstill, for a bounce that is still returning the rider. */
const BOUNCE_WINDOW_MS = 1_000;

export default scenario({
  id: "BT-006",
  title: "vehicle-entry: a minecart rider can only enter a protected region as a member",
  bots: [ADMIN, MEMBER, NON_MEMBER, BYPASSING],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "yard", [30, 10, 40, 30]);
    await addMembers(env, "yard", MEMBER);

    await t.step("The member rides east through the region", async () => {
      const end = await rideEast(env, MEMBER, 12);
      t.check({
        key: "member",
        title: "A member's minecart crosses the region and the member stays on it",
        observed: { x: end.x, vehicle: end.vehicle },
        expect: {
          "the member ended east of the region": end.x > REGION_EAST,
          "the member rides the cart": end.vehicle === CART,
        },
      });
    });

    await t.step("The non-member rides east towards the region", async () => {
      const end = await rideEast(env, NON_MEMBER, 14);
      await t.checkAbsent({
        key: "non-member",
        title:
          "A non-member's minecart is turned back at the border and the rider ends west of the region",
        control: "member",
        window: {
          ms: BOUNCE_WINDOW_MS,
          reason: "the bounce is finished when the ride was followed to a standstill",
        },
        observe: async () => ({ x: end.x, maxX: end.maxX, vehicle: end.vehicle }),
        expect: ({ x, maxX, vehicle }) => ({
          "the cart reached the border": maxX >= REGION_WEST - 1,
          "the rider is still west of the region": x < REGION_WEST,
          "the rider sits on the cart again": vehicle === CART,
        }),
      });
    });

    await t.step("The flag is allow and the non-member rides again", async () => {
      await setFlag(env, "yard", "vehicle-entry", "allow");
      const end = await rideEast(env, NON_MEMBER, 16);
      t.check({
        key: "allow",
        title: "With vehicle-entry allow a non-member's minecart crosses the region",
        observed: { x: end.x, vehicle: end.vehicle },
        expect: { "the rider ended east of the region": end.x > REGION_EAST },
      });
    });

    await t.step("The flag is deny and the member rides", async () => {
      await setFlag(env, "yard", "vehicle-entry", "deny");
      const end = await rideEast(env, MEMBER, 18);
      await t.checkAbsent({
        key: "deny",
        title: "With vehicle-entry deny even a member is turned back",
        control: "allow",
        window: {
          ms: BOUNCE_WINDOW_MS,
          reason: "the bounce is finished when the ride was followed to a standstill",
        },
        observe: async () => ({ x: end.x, maxX: end.maxX, vehicle: end.vehicle }),
        expect: ({ x, maxX, vehicle }) => ({
          "the cart reached the border": maxX >= REGION_WEST - 1,
          "the rider is still west of the region": x < REGION_WEST,
          "the rider sits on the cart again": vehicle === CART,
        }),
      });
    });

    await t.step("The flag is unset, the rider has the bypass permission", async () => {
      await setFlag(env, "yard", "vehicle-entry", "");
      const granted = await grantBypass(env, BYPASSING);
      const end = await rideEast(env, BYPASSING, 20);
      t.check({
        key: "bypass",
        title: "A player with the WorldGuard bypass permission crosses the protected region",
        observed: { granted, x: end.x },
        expect: {
          "the bypass is in effect": granted,
          "the rider ended east of the region": end.x > REGION_EAST,
        },
      });
    });

    await t.step("The non-member rides along a rail line that no region touches", async () => {
      const end = await rideEast(env, NON_MEMBER, 60);
      t.check({
        key: "outside",
        title: "Outside every region a non-member's minecart is not stopped",
        observed: { x: end.x },
        expect: { "the rider ended at the far end of the rails": end.x > REGION_EAST },
      });
    });
  },
});
