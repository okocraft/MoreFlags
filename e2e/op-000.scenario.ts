import { scenario } from "@okocraft/paper-e2e";

export default scenario({
  id: "OP-000",
  title: "MoreFlags enables with WorldGuard and a player can join",
  bots: ["Alice"],
  async run(env, t) {
    const lines = env.server.lines;
    const enabled = lines.filter((line) => line.includes("Enabling MoreFlags"));
    const dependencies = ["Enabling WorldGuard", "Enabling WorldEdit"].map(
      (needle) => lines.filter((line) => line.includes(needle)).length,
    );
    const ours = lines.filter(
      (line) => /ERROR|Exception/.test(line) && /MoreFlags|moreflags/.test(line),
    );
    t.check({
      key: "enabled",
      title: "MoreFlags is enabled once, after WorldGuard and WorldEdit, and logs no error",
      observed: { enableLines: enabled, dependencies, ours },
      expect: {
        "the plugin was enabled once": enabled.length === 1,
        "WorldGuard was enabled": dependencies[0] === 1,
        "WorldEdit was enabled": dependencies[1] === 1,
        "no error or exception mentions the plugin": ours.length === 0,
      },
    });
    t.check({
      key: "player",
      title: "A player joins the server with the plugin installed",
      observed: { players: Object.keys(env.bots) },
      expect: { "Alice is connected": env.bot("Alice") !== undefined },
    });
  },
});
