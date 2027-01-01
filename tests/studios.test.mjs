// The studios as a terminal gets them: connect.mjs ghost-code writes director/STUDIOS.md, and next_step prints
// command lines that can be pasted. Over MCP next_step names the tools only. Stand-in studios, so no setup is needed.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { STUDIOS } from "../lib/connect_apps.mjs";
import { commandsFor, q } from "../lib/commands.mjs";
import { stepList } from "../lib/steps.mjs";
import { IDEA, PLAN, ROOT, SERVER, serve, tmpGame } from "./helpers.mjs";

const node = (args, cwd) => spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: 60000 });
const connect = (args) => node([path.join(ROOT, "connect.mjs"), ...args]);
const lines = (text) => text.split("\n").filter((l) => /^ {2}(node|mv) /.test(l)).map((l) => l.trim());

function fakes(t) {
  const top = tmpGame(t);
  for (const s of Object.values(STUDIOS)) {
    for (const file of [s.server, s.door]) {
      fs.mkdirSync(path.dirname(path.join(top, s.repo, file)), { recursive: true });
      fs.writeFileSync(path.join(top, s.repo, file), "// stand-in\n");
    }
  }
  return top;
}

test("connect ghost-code shows first, writes director/STUDIOS.md with --write, and off takes it out", (t) => {
  const game = tmpGame(t), from = fakes(t), md = path.join(game, "director/STUDIOS.md");
  const args = ["ghost-code", "--game", game, "--from", from];
  const shown = connect(args);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.match(shown.stdout, /--write/);
  assert.ok(!fs.existsSync(md));

  const got = connect([...args, "--write"]);
  assert.equal(got.status, 0, got.stdout + got.stderr);
  const text = fs.readFileSync(md, "utf8"), root = (repo, file) => q(path.join(from, repo, file)), godot = q(path.join(game, "godot"));
  for (const command of [
    `node ${root("comet-kit", "studio.mjs")} list_heroes '{}' --out ${q(path.join(game, "comet"))} --project ${godot}`,
    `node ${root("ghost-game-skills", "studio.mjs")} recommend_skills '{"task":"my boss fight feels weak"}' --game ${godot}`,
    `node ${root("remi-2d-and-3d-studio", "tools/godot/cli.mjs")} help studio new`,
    `node ${root("nerin-director", "studio.mjs")} next_step --game ${q(game)}`,
  ]) assert.ok(text.includes(`\n  ${command}\n`), command);

  assert.equal(connect(["off", ...args, "--write"]).status, 0);
  assert.ok(!fs.existsSync(md) && !fs.existsSync(path.join(game, "director/studios.json")));
});

test("connect ghost-code leaves a STUDIOS.md of your own alone", (t) => {
  const game = tmpGame(t), md = path.join(game, "director/STUDIOS.md");
  fs.mkdirSync(path.dirname(md));
  fs.writeFileSync(md, "my notes\n");
  const got = connect(["ghost-code", "--game", game, "--from", fakes(t), "--write"]);
  assert.equal(got.status, 1);
  assert.match(got.stdout, /left alone/);
  assert.equal(fs.readFileSync(md, "utf8"), "my notes\n");
});

test("MCP apps get Comet pointed at the Godot project", (t) => {
  const game = tmpGame(t);
  assert.equal(connect(["claude-code", "--game", game, "--from", fakes(t), "--write"]).status, 0);
  const comet = JSON.parse(fs.readFileSync(path.join(game, ".mcp.json"), "utf8")).mcpServers["comet-kit"];
  assert.deepEqual(comet.args.slice(1), ["--out", path.join(game, "comet"), "--project", path.join(game, "godot")]);
});

test("next_step prints whole command lines in a terminal, and tool names over MCP", async (t) => {
  const game = tmpGame(t), from = fakes(t);
  assert.equal(connect(["ghost-code", "--game", game, "--from", from, "--write"]).status, 0);
  const short = node([path.join(ROOT, "studio.mjs"), "next_step"], game).stdout;
  assert.ok(lines(short).includes("node director/go.mjs director start_game @director/idea.json"), short);
  const first = node([path.join(ROOT, "studio.mjs"), "next_step", "--game", game], path.dirname(game)).stdout; // from anywhere else: whole lines
  const start = `node ${q(path.join(ROOT, "studio.mjs"))} start_game ${q(`@${path.join(game, "director/idea.json")}`)} --game ${q(game)}`;
  assert.ok(lines(first).includes(start), first);
  assert.ok(lines(first).some((l) => l.includes(path.join(from, "ghost-game-skills/studio.mjs")) && l.includes(" get_skill ")), first);

  const ask = serve(t, SERVER, ["--game", game]);
  await ask("initialize", { protocolVersion: "2025-03-26" });
  const over = (await ask("tools/call", { name: "next_step", arguments: {} })).result.content[0].text;
  assert.match(over, /Nerin Director tools and ops: start_game/);
  assert.doesNotMatch(over, /studio\.mjs|Commands/);
});

const rows = (idea) => stepList({ idea: { ...IDEA, ...idea }, plan: PLAN });
const ctx = (t, game = tmpGame(t)) => ({ game, roots: Object.fromEntries(Object.keys(STUDIOS).map((k) => [k, `/s/${k}`])), title: "Bob's Road" });

test("every tool a step names has a command line, with the real paths", (t) => {
  for (const dimension of ["2d", "3d"]) {
    for (const row of rows({ dimension })) {
      const all = lines(commandsFor(row, ctx(t)));
      for (const [studio, uses] of Object.entries(row.use || {})) {
        for (const use of uses) {
          const [name] = use.split(" "), op = /op=(\w+)/.exec(use)?.[1];
          const word = studio === "remi" ? `${name} ${op}` : name;
          assert.ok(all.some((l) => l.includes(`/s/${studio}/`) && l.includes(` ${word}`)), `${dimension} ${row.id}: ${use}\n${all.join("\n")}`);
        }
      }
      for (const skill of row.read || []) assert.ok(all.some((l) => l.includes(`get_skill '{"name":"${skill}"}'`)), skill);
      if (row.marks) for (const tool of ["judge", "save_mark @"]) assert.ok(all.some((l) => l.includes(` ${tool}`)), `${row.id} ${tool}`);
      if (row.yes) assert.ok(all.some((l) => l.includes(" person_says @")), row.id);
      if (row.proof?.length) assert.ok(all.some((l) => l.includes(" hand_in ")), row.id);
    }
  }
});

test("a quoted word survives the shell, and a studio that is not there is said", (t) => {
  for (const word of ["a b", "it's", "$HOME", "x;y", "[1]"]) {
    assert.equal(spawnSync("sh", ["-c", `printf %s ${q(word)}`], { encoding: "utf8" }).stdout, word);
  }
  const lost = ctx(t);
  lost.roots.comet = null;
  const text = commandsFor(rows({}).find((r) => r.id === "hero"), lost);
  assert.match(text, /Comet Kit is not found.*\n {2}node .*connect\.mjs ghost-code --game \S+ --write/);
});

test("the 3D hero is made from words with make_hero and becomes art/hero.glb", (t) => {
  const hero = rows({ dimension: "3d" }).find((r) => r.id === "hero");
  assert.deepEqual(hero.use.comet, ["list_heroes", "make_hero for=remi-adventure", "change_hero"]);
  const c = ctx(t), art = path.join(c.game, "godot/art");
  fs.mkdirSync(art, { recursive: true });
  fs.writeFileSync(path.join(c.game, "godot/project.godot"), "");
  fs.writeFileSync(path.join(art, "hero.glb"), "stand-in");
  const all = lines(commandsFor(hero, c));
  assert.ok(all.includes(`mv -n ${q(path.join(art, "hero.glb"))} ${q(path.join(art, "hero.glb.starter"))}`), all.join("\n"));
  assert.ok(all.some((l) => l.includes(`make_hero '{"words":"red ninja","for":"remi-adventure","into":"art","as":"hero"}'`)), all.join("\n"));
  const film = lines(commandsFor(hero, { ...c, dimension: "3d" })).find((l) => l.includes(" game strip "));
  assert.match(film, /do='hold down at 1 for 40, tap jump at 50, tap x at 95' count=12 every=10 around=hero to=shots\/hero\.png/);
  fs.writeFileSync(path.join(art, "hero_hero.json"), "{}");
  assert.ok(!lines(commandsFor(hero, c)).some((l) => l.startsWith("mv ")), "a hero Comet Kit made is remade, not moved");
});

test("the 2D hero step says what a Comet sheet can be used for", () => {
  const hero = rows({ dimension: "2d", style: "pixel art" }).find((r) => r.id === "hero");
  assert.match(hero.what, /game\/hero_body\.gd/);
  assert.match(hero.what, /your own scenes/);
  assert.ok(hero.use.comet.includes("change_part"));
});

test("3D never names test op=playtest, which does not end on Remi's 3D starter", () => {
  for (const row of rows({ dimension: "3d" })) assert.ok(!row.use?.remi?.includes("test op=playtest"), row.id);
});
