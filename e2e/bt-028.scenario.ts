import { scenario } from "@okocraft/paper-e2e";
import { ADMIN, addMembers, defineRegion, prepareArena, rideEast } from "./support.ts";

const MEMBER = "Mem";
const NON_MEMBER = "Non";
/** The rails start west of the region and run beyond its east side (x 41). */
const REGION_EAST = 41;
/** The cart starts inside the region (x 30 to 40), a few blocks from its west side. */
const START_INSIDE = 33.5;

export default scenario({
  id: "BT-028",
  title:
    "vehicle-entry: a cart that is already inside the region is not turned back when it first moves",
  skip: "Owner: VehicleMoveListener.java:76-93 treats a vehicle it has not seen before as coming from outside, so a non-member's cart that starts inside a region (boarded there, or after a restart or chunk reload) is bounced at its first block change. Bug (expected: only crossing the border is refused)?",
  bots: [ADMIN, MEMBER, NON_MEMBER],
  async run(env, t) {
    await prepareArena(env);
    await defineRegion(env, "yard", [30, 10, 40, 30]);
    await addMembers(env, "yard", MEMBER);
    const member = await rideEast(env, MEMBER, 12, START_INSIDE);
    t.check({
      key: "member",
      title: "A member's cart that starts inside the region leaves it on the east side",
      observed: { x: member.x },
      expect: { "the member ended east of the region": member.x > REGION_EAST },
    });
    const non = await rideEast(env, NON_MEMBER, 14, START_INSIDE);
    t.check({
      key: "non-member",
      title: "A non-member's cart that starts inside the region leaves it on the east side as well",
      observed: { x: non.x },
      expect: { "the non-member ended east of the region": non.x > REGION_EAST },
    });
  },
});
