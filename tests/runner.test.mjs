// An endless runner has no rooms and no boss: its plan is road pieces, speed stages and what ends a run.
import assert from "node:assert/strict";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { STUDIOS } from "../lib/connect_apps.mjs";
import { KINDS } from "../lib/plan.mjs";
import { MARKS } from "../lib/records.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import check from "../tools/check_plan.mjs";
import judge from "../tools/judge.mjs";
import next from "../tools/next_step.mjs";
import start from "../tools/start_game.mjs";
import { put, said } from "./proofs.mjs";
import hand from "../tools/hand_in.mjs";
import { ctxFor, IDEA, PLAN, tmpGame } from "./helpers.mjs";

export const RUN = {
  title: "Frog Dash", hero: "a ninja frog", tool: "a short blade and long legs", world: "a wet bamboo wood",
  feeling: "fast and light", style: "pixel art", kind: "runner", dimension: "2d",
  jobs: ["jumps", "cuts crates", "kicks in the air"], foes: ["crates", "beetles"], ending: "the dark behind him catches him, or he falls in a hole",
  pieces: [1, 2, 3, 4, 5].map((n) => ({ what: `piece ${n} of bamboo`, trick: `ask ${n}` })),
  stages: [{ metres: 0, speed: 1 }, { metres: 200, speed: 1.2 }, { metres: 500, speed: 1.4 }],
};
const planned = (t, over = {}) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...RUN, ...over }, ctx);
  return ctx;
};
const roomless = (text, where) => assert.doesNotMatch(text, /\brooms?\b|\bboss\b/i, where);
const fails = (t, over, pattern) => {
  const out = check.run({}, planned(t, over));
  assert.match(out, /^FAIL/);
  assert.match(out, pattern, out);
  roomless(out, out);
};

test("a runner's plan is written as road pieces and speed stages, with what ends a run", (t) => {
  const ctx = planned(t);
  assert.equal(ctx.readText("director/ROOMS.md"), null);
  const game = ctx.readText("director/GAME.md"), road = ctx.readText("director/ROAD.md");
  assert.match(game, /What ends a run: the dark behind him/);
  assert.match(road, /ask 3/);
  assert.match(road, /\| 500 \| 1\.4 \|/);
  roomless(game + road);
  const out = check.run({}, ctx);
  assert.match(out, /^PASS/, out);
  assert.match(out, /road pieces/);
  roomless(out);
  assert.equal(ctx.read().plan.rooms, 5);
});

test("check_plan asks a runner for its own things and never for rooms or a boss", (t) => {
  fails(t, { pieces: RUN.pieces.slice(0, 2) }, /3 road pieces/);
  fails(t, { pieces: RUN.pieces.map((p) => ({ ...p, trick: "jump" })) }, /same thing of the player/);
  fails(t, { pieces: RUN.pieces.map((p, i) => (i === 1 ? { ...p, trick: "" } : p)) }, /Piece 2/);
  fails(t, { stages: RUN.stages.slice(0, 1) }, /2 speed stages/);
  fails(t, { stages: [{ metres: 50, speed: 1 }, { metres: 100, speed: 2 }] }, /metre 0/);
  fails(t, { stages: [{ metres: 0, speed: 1 }, { metres: 0, speed: 2 }] }, /farther/);
  fails(t, { stages: [{ metres: 0, speed: 1 }, { metres: 100, speed: 1 }] }, /faster/);
  fails(t, { ending: "" }, /ends a run/);
  fails(t, { foes: ["crates"] }, /in the way/);
  const cleared = planned(t);
  cleared.writeOwn("director/GAME.md", cleared.readText("director/GAME.md").replace(/^Feeling: .*$/m, "Feeling:"));
  assert.match(check.run({}, cleared), /feeling is missing/);
});

test("a person's own change of ROAD.md is what is checked, and a changed road must pass again", (t) => {
  const ctx = planned(t);
  check.run({}, ctx);
  const hash = ctx.read().plan.hash;
  ctx.writeOwn("director/ROAD.md", ctx.readText("director/ROAD.md").replace("ask 2", "ask 1"));
  assert.match(check.run({}, ctx), /same thing of the player/);
  assert.equal(ctx.read().plan.hash, hash);
});

test("the steps of a runner are road pieces, speed and the end of a run, with a feeling mark", () => {
  const rows = stepList({ idea: RUN, plan: { rooms: 5 } });
  assert.deepEqual(rows.map((r) => r.id), ["idea", "plan", "grayboxes", "hero", "first-road", "look", "road-2-3", "road-4-5", "speed", "sound", "robot-test", "phone", "players"]);
  for (const row of rows) {
    roomless([row.id, row.title, row.what, row.why, row.done].join(" "), row.id);
    assert.ok(!row.read?.includes("boss-fight-design"), row.id);
  }
  for (const id of ["first-road", "road-2-3", "speed"]) assert.ok(rows.find((r) => r.id === id).marks.includes("feeling"), id);
  assert.equal(MARKS.feeling, "it has the feeling");
  const unplanned = stepList({ idea: RUN, plan: null }).find((r) => r.id === "road");
  roomless(unplanned.title);
});

test("every other kind keeps its rooms, boss and marks", () => {
  for (const kind of KINDS.filter((k) => k !== "runner")) {
    const rows = stepList({ idea: { ...IDEA, kind }, plan: { rooms: 5 } });
    for (const id of ["first-room", "rooms-2-3", "rooms-4", "boss"]) assert.ok(rows.some((r) => r.id === id), `${kind} ${id}`);
    assert.ok(!rows.some((r) => r.marks?.includes("feeling")), kind);
  }
});

test("a low feeling mark is mended, in 2D and 3D, with a film of the run", () => {
  for (const dimension of ["2d", "3d"]) {
    const row = fitted({ id: "speed", ...special("mend").feeling }, { ...RUN, dimension });
    assert.ok(row.use.remi.includes("game op=strip"), dimension);
    roomless(row.what);
  }
});

test("runner commands film the running game and picture it, past the title", (t) => {
  const roots = Object.fromEntries(Object.keys(STUDIOS).map((k) => [k, `/s/${k}`]));
  for (const row of stepList({ idea: RUN, plan: { rooms: 5 } })) {
    const text = commandsFor(row, { game: tmpGame(t), roots, title: "Frog Dash", dimension: "2d", kind: "runner", style: "pixel art" });
    assert.ok(!/ look (scene|move) /.test(text), `${row.id}\n${text}`);
    if (row.proof?.includes("film") && row.id !== "sound") assert.match(text, /game input do='tap jump at 40'[^]* game strip .*shots\/film\.png/, row.id);
    // A run never ends, so every round of the robot player lasts its whole time: 20 rounds take many minutes.
    if (text.includes(" test playtest")) assert.match(text, / test playtest times=3 /, row.id);
    if (row.id === "speed") assert.match(text, /shots\/film\.png/);
  }
});

test("a runner idea goes from idea to the later steps, and the judge is asked for the feeling", (t) => {
  const ctx = ctxFor(tmpGame(t));
  const step = () => next.run({}, ctx);
  assert.match(step(), /\[id idea\]/);
  start.run(RUN, ctx);
  assert.match(step(), /\[id plan\]/);
  check.run({}, ctx);
  assert.match(step(), /road pieces/);
  said(ctx, "yes, this run", "yes");
  assert.match(step(), /\[id grayboxes\]/);
  ctx.change((s) => { s.done.push({ id: "grayboxes" }, { id: "hero" }); });
  const out = step();
  assert.match(out, /\[id first-road\]/);
  assert.match(out, /Marks: .*feeling/);
  roomless(out);
  hand.run({ files: [put(ctx, "shots/room.png"), put(ctx, "shots/film.png")], by: "builder" }, ctx);
  assert.match(judge.run({}, ctx), /- feeling: it has the feeling/);
});
