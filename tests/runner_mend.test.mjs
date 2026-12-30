// What a tester found on the runner: films with nothing in the way, "1,000" read as 1, a plan made before ROAD.md.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor, q, run } from "../lib/commands.mjs";
import { STUDIOS } from "../lib/connect_apps.mjs";
import { readRoad } from "../lib/road.mjs";
import { stepList } from "../lib/steps.mjs";
import board from "../tools/show_board.mjs";
import check from "../tools/check_plan.mjs";
import next from "../tools/next_step.mjs";
import start from "../tools/start_game.mjs";
import { said } from "./proofs.mjs";
import { ctxFor, IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";
import { RUN } from "./runner_idea.mjs";

const roots = Object.fromEntries(Object.keys(STUDIOS).map((k) => [k, `/s/${k}`]));
const printed = (t, id, more = {}, dimension = "2d") => {
  const row = stepList({ idea: { ...RUN, dimension }, plan: { rooms: 5, road: true } }).find((r) => r.id === id);
  return commandsFor(row, { game: tmpGame(t), roots, title: "Frog Dash", dimension, kind: "runner", style: "pixel art", ...more });
};

test("a 2D runner is filmed where things are in the way: the starter's bot plays up to there", (t) => {
  for (const id of ["grayboxes", "first-road", "road-2-3", "speed"]) {
    const text = printed(t, id);
    assert.match(text, /game eval code=.*tests\/bot\.gd[^]* game until code='scene\.room\.far >= \d+[^]* game strip count=12 every=10 to=shots\/film\.png/, `${id}\n${text}`);
  }
  assert.match(printed(t, "speed", { stages: RUN.stages }), /far >= 500 /);
  assert.match(printed(t, "look"), /game until[^]*shots\/before\.png[^]* game start[^]* game until[^]*shots\/after\.png/);
  for (const id of ["first-road", "road-2-3"]) {
    const what = stepList({ idea: RUN, plan: { rooms: 5, road: true } }).find((r) => r.id === id).what;
    assert.match(what, /PIECES in game\/road\.gd/, id);
  }
});

const remi = [process.env.NERIN_REMI, path.join(ROOT, "..", "remi-2d-and-3d-studio")].find((p) => p && fs.existsSync(p));
const real = !remi ? "Remi Studio is not on this computer" : !process.env.NERIN_GODOT && "NERIN_GODOT is not set";

test("on the real starter the printed commands reach a box, and the fastest speed stage", { skip: real }, (t) => {
  // Hooks run in the order they are given: the game ends first, then tmpGame's hook takes its folder away.
  let stop = () => {};
  t.after(() => stop());
  const game = tmpGame(t), own = { ...roots, remi };
  const row = stepList({ idea: RUN, plan: { rooms: 5, road: true } }).find((r) => r.id === "speed");
  const env = { ...process.env, GODOT: process.env.NERIN_GODOT };
  const sh = (command) => spawnSync("sh", ["-c", command], { cwd: game, env, encoding: "utf8", timeout: 90000 });
  const cli = run(own, "remi"), project = path.join(game, "godot");
  stop = () => sh(`${cli} game stop --project ${project}`);
  assert.equal(sh(`${cli} studio new kind=endless-run folder=${project} title=Frog`).status, 0);
  const all = commandsFor(row, { game, roots: own, title: "Frog", dimension: "2d", kind: "runner", stages: RUN.stages }).split("\n");
  const lines = all.map((l) => l.trim()).filter((l) => / game (start|input|eval|until|strip) /.test(l));
  for (const line of lines) {
    const got = sh(line);
    assert.equal(got.status, 0, `${line}\n${got.stdout}${got.stderr}`);
  }
  const at = sh(`${cli} game eval code='[scene.room.far >= 500, scene.room.hero.st != "dead"]' --project ${project}`);
  assert.match(at.stdout, /\[true, true\]/);
  // Something is in the way in the picture that the film begins with, also at the top speed.
  const ahead = 'scene.room.foes.any(func(f): return is_instance_valid(f) and f.st != "dead" and f.position.x > scene.room.hero.position.x and f.position.x < scene.room.hero.position.x + GameData.PICTURE.x * 0.75)';
  const lines2 = lines.filter((l) => !/ game strip /.test(l));
  for (const line of lines2) assert.equal(sh(line).status, 0, line);
  assert.match(sh(`${cli} game eval code=${q(ahead)} --project ${project}`).stdout, /true/);
});

test("metres with thousands are whole numbers, speeds may have a decimal comma", () => {
  const stages = (m) => readRoad(`## Speed stages\n| 1 | 0 | 1 |\n| 2 | ${m} | 1,4 |\n`).stages[1];
  for (const [text, metres] of [["1,000", 1000], ["1.000", 1000], ["1 000 m", 1000], ["12,500", 12500], ["300", 300], ["300 m", 300], ["10,5", 10.5]]) {
    assert.deepEqual(stages(text), { metres, speed: 1.4 }, text);
  }
});

test("a runner planned in ROOMS.md before ROAD.md keeps its plan and its steps", (t) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN, style: "pixel art" }, ctx);
  check.run({}, ctx);
  // As the Director before ROAD.md left a runner: rooms, a boss, and a PASS.
  ctx.writeOwn("director/GAME.md", ctx.readText("director/GAME.md").replace("Kind: action", "Kind: runner"));
  ctx.change((s) => { s.idea.kind = "runner"; });
  assert.match(check.run({}, ctx), /^PASS[^]*table of rooms/);
  said(ctx, "yes, these rooms", "yes");
  ctx.change((s) => { s.done.push(...["idea", "plan", "grayboxes", "hero", "first-room", "look", "rooms-2-3", "rooms-4", "boss", "sound"].map((id) => ({ id }))); });
  assert.match(next.run({}, ctx), /\[id robot-test\]/);
  assert.match(check.run({}, ctx), /^PASS/);
  assert.equal(ctx.readText("director/ROAD.md"), null);
  start.run({ boss: "the old owl" }, ctx);
  assert.equal(ctx.readText("director/ROAD.md"), null);
  assert.match(board.run({}, ctx), /./);
  // Writing ROAD.md is how such a game moves to road pieces.
  ctx.writeNew("director/ROAD.md", "# Road\n\n| 1 | a | ask a |\n");
  assert.match(check.run({}, ctx), /3 road pieces/);
});

test("a 3D runner is not told of a file its starter does not have", (t) => {
  for (const id of ["grayboxes", "first-road", "road-2-3", "speed"]) {
    const what = stepList({ idea: { ...RUN, dimension: "3d" }, plan: { rooms: 5, road: true } }).find((r) => r.id === id).what;
    assert.doesNotMatch(what + printed(t, id, {}, "3d"), /road\.gd|bot\.gd/, id);
  }
  assert.match(stepList({ idea: RUN, plan: null }).find((r) => r.id === "grayboxes").what, /game\/road\.gd/);
});
