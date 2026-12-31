// What a walk through a whole game found (tests/whole_game.test.mjs), kept here so that it stays mended.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { stepList } from "../lib/steps.mjs";
import check from "../tools/check_plan.mjs";
import say from "../tools/person_says.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";

// Stand-ins: only the words of the commands are read, nothing is run.
const roots = { director: ROOT, skills: ROOT, comet: ROOT, remi: ROOT };
const idea = (dimension, kind = "action") => ({ ...IDEA, style: "pixel art", dimension, kind });
function printed(t, what, id) {
  const game = tmpGame(t);
  fs.mkdirSync(path.join(game, "godot"));
  fs.writeFileSync(path.join(game, "godot/project.godot"), "");
  const row = stepList({ idea: what, plan: { rooms: 5 } }).find((r) => r.id === id);
  return commandsFor(row, { game, roots, title: what.title, dimension: what.dimension, kind: what.kind, style: what.style });
}
const lines = (text, word) => text.split("\n").filter((l) => l.startsWith("  node ") && l.includes(word));

test("a 2D picture or moving film is never of the title screen", (t) => {
  for (const kind of ["action", "castle", "duel"]) {
    const two = idea("2d", kind);
    for (const row of stepList({ idea: two, plan: { rooms: 5 } })) {
      const text = printed(t, two, row.id);
      assert.deepEqual(lines(text, " look scene "), [], `${kind} ${row.id}`);
      for (const movie of lines(text, " look movie ")) assert.match(movie, / do='tap jump at 40,/, `${kind} ${row.id}`);
    }
  }
  const room = printed(t, idea("2d"), "first-room");
  const order = [" game start ", " game input ", " game step ", " game shot to=shots/room.png"].map((w) => room.indexOf(w));
  assert.ok(order.every((at, n) => at > 0 && at > (order[n - 1] ?? 0)), room);
  assert.match(room, /hand_in .*godot\/shots\/room\.png/);
  const look = printed(t, idea("2d"), "look");
  assert.ok(look.indexOf("shots/before.png") < look.indexOf("shots/after.png"));
  assert.match(look, /Make your change before the second game start/);
});

test("the person's yes is asked after the proof is handed in, or it counts for nothing", (t) => {
  for (const dimension of ["2d", "3d"]) {
    for (const row of stepList({ idea: idea(dimension), plan: { rooms: 5 } }).filter((r) => r.yes && r.proof?.length)) {
      const text = printed(t, idea(dimension), row.id);
      const hand = text.indexOf("studio.mjs hand_in "), yes = text.indexOf("studio.mjs person_says ");
      assert.ok(hand > 0 && yes > hand, `${dimension} ${row.id}\n${text}`);
    }
  }
});

test("a studio with nothing to run gets no empty heading", (t) => {
  for (const dimension of ["2d", "3d"]) {
    for (const { id } of stepList({ idea: idea(dimension), plan: { rooms: 5 } })) {
      const lines = printed(t, idea(dimension), id).split("\n");
      lines.forEach((l, i) => { if (/^(Remi Studio|Comet Kit|Ghost Game Skills|Nerin Director).*:$/.test(l)) assert.match(lines[i + 1] ?? "", /^ {2}\S/, `${dimension} ${id}: ${l}`); });
    }
  }
  assert.doesNotMatch(printed(t, idea("2d"), "publish"), /Comet Kit/);
});

test("2D: the film of one move is not passed off as the new rooms or the boss", (t) => {
  for (const id of ["rooms-2-3", "boss"]) assert.match(printed(t, idea("2d"), id), /look move films the hero's own blows, not your new room or boss.*game op=strip/, id);
  assert.doesNotMatch(printed(t, idea("3d"), "boss"), /look move films/);
});

test("a long answer in a terminal is cut between lines, never inside a command", (t) => {
  // A deep folder makes long commands, as a long home folder does on a person's computer.
  const game = path.join(tmpGame(t), "g".repeat(200), "h".repeat(200));
  fs.mkdirSync(game, { recursive: true });
  const ctx = ctxFor(game);
  start.run({ ...IDEA, ...PLAN, dimension: "3d" }, ctx);
  check.run({}, ctx);
  say.run({ words: "SIMULATED yes: a test", kind: "yes", about: "plan" }, ctx);
  const got = spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), "next_step", "--game", game], { encoding: "utf8" });
  const [shown, rest] = got.stdout.split("\n... the rest is in ");
  assert.ok(rest, got.stdout);
  const whole = fs.readFileSync(rest.trim(), "utf8");
  t.after(() => fs.rmSync(path.dirname(rest.trim()), { recursive: true, force: true }));
  const all = whole.split("\n"), lines = shown.split("\n").filter((l) => !l.startsWith("(Commands are left out here"));
  assert.ok(whole.startsWith(`${lines[0]}\n`));
  for (const l of lines) assert.ok(all.includes(l), `cut inside a line: ${l.slice(0, 160)}`);
  assert.ok(lines.length < all.length && lines.some((l) => l.includes(" hand_in ")), "the way out of the step is shown");
});

test("3D hero: the starter's own hero has to be moved aside, also for an app that gets no commands", () => {
  const row = stepList({ idea: idea("3d", "adventure"), plan: { rooms: 3 } }).find((r) => r.id === "hero");
  assert.match(row.what, /rename art\/hero\.glb to art\/hero\.glb\.starter/);
});
