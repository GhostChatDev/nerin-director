// Every command next_step prints, against the real studios (NERIN_SKILLS, NERIN_COMET, NERIN_REMI): Comet Kit's and
// Ghost Game Skills' are run as printed, Remi Studio's ops and keys are looked up in its own help.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor, q, run } from "../lib/commands.mjs";
import { everyRow, stepList } from "../lib/steps.mjs";
import { IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";

const at = (env, name) => [process.env[env], path.join(ROOT, "..", name)].find((p) => p && fs.existsSync(p));
const roots = { skills: at("NERIN_SKILLS", "ghost-game-skills"), comet: at("NERIN_COMET", "comet-kit"), remi: at("NERIN_REMI", "remi-2d-and-3d-studio"), director: ROOT };

// Every command of every step, mend and fix, in 2D and 3D, each one once.
function printed(game, studio) {
  const rows = ["2d", "3d"].flatMap((dimension) => {
    const idea = { ...IDEA, dimension };
    return [...stepList({ idea, plan: PLAN }), ...everyRow().filter((r) => r.use?.[studio])].map((row) => ({ row, dimension }));
  });
  const lines = rows.flatMap(({ row, dimension }) => commandsFor({ ...row, use: row.use || {} }, { game, roots, title: IDEA.title, dimension }).split("\n"));
  return [...new Set(lines.filter((l) => l.startsWith(`  ${run(roots, studio)} `)).map((l) => l.trim()))];
}
const gameWithProject = (t) => {
  const game = tmpGame(t);
  fs.mkdirSync(path.join(game, "godot"));
  fs.writeFileSync(path.join(game, "godot/project.godot"), "");
  return game;
};

for (const [studio, title] of [["comet", "Comet Kit"], ["skills", "Ghost Game Skills"]]) {
  test(`every printed ${title} command runs as pasted`, { skip: !roots[studio] && "not on this computer" }, (t) => {
    const game = gameWithProject(t);
    const commands = printed(game, studio);
    assert.ok(commands.length > 2);
    // make_hero into the game comes before change_hero, which works on that hero.
    for (const command of commands.sort((a, b) => Number(a.includes(" change_hero ")) - Number(b.includes(" change_hero ")))) {
      const got = spawnSync("sh", ["-c", command], { cwd: game, encoding: "utf8", timeout: 90000 });
      assert.equal(got.status, 0, `${command}\n${got.stdout.slice(0, 400)}${got.stderr.slice(0, 400)}`);
    }
  });
}

test("every printed Remi Studio command names a real op and real keys", { skip: !roots.remi && "not on this computer" }, (t) => {
  const signs = new Map();
  const sign = (words) => {
    if (!signs.has(words)) signs.set(words, spawnSync("sh", ["-c", `${run(roots, "remi")} help ${words}`], { encoding: "utf8", timeout: 30000 }).stdout);
    return signs.get(words);
  };
  const commands = [...printed(tmpGame(t), "remi"), ...printed(gameWithProject(t), "remi")];
  assert.ok(commands.some((c) => c.includes(" studio new ")));
  for (const command of commands) {
    const words = command.slice(run(roots, "remi").length + 1).split(" > ")[0];
    const [tool, op] = words.replace(/^help /, "").split(" ");
    const found = new RegExp(`^${tool} ${op}\\((.*)\\)`, "m").exec(sign(`${tool} ${op}`));
    assert.ok(found, command);
    const keys = found[1].split(",").map((k) => k.trim().replace("?", ""));
    for (const [, key] of words.replace(/'[^']*'/g, "x").matchAll(/ (\w+)=/g)) assert.ok([...keys, "project"].includes(key), `${command}: ${key}`);
  }
});

test("every printed Director command names a real tool", (t) => {
  for (const command of printed(tmpGame(t), "director")) {
    const [, words] = command.split(run(roots, "director"));
    const name = words.trim().split(" ")[0];
    const help = spawnSync("sh", ["-c", `${run(roots, "director")} help ${name === "help" ? words.trim().split(" ")[1] : name} --game ${q(tmpGame(t))}`], { encoding: "utf8" });
    assert.equal(help.status, 0, command);
  }
});
