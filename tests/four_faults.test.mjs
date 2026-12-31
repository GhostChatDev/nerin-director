// Four faults that the first whole game found (docs/one-real-game.md): the boss step filmed the wrong thing, the sound
// step passed unheard, the robot knew only the first room, and films made the game folder too big.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { boardText } from "../lib/board.mjs";
import { commandsFor } from "../lib/commands.mjs";
import { ROBOT, TEST } from "../lib/robot.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import hand from "../tools/hand_in.mjs";
import judge from "../tools/judge.mjs";
import next from "../tools/next_step.mjs";
import mark from "../tools/save_mark.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put, said } from "./proofs.mjs";

const roots = { director: ROOT, skills: ROOT, comet: ROOT, remi: ROOT };
const two = { ...IDEA, style: "pixel art" };
const rows = (idea = two) => stepList({ idea, plan: { rooms: 5 } });
const row = (id, idea) => rows(idea).find((r) => r.id === id);
const printed = (t, r, idea = two) => commandsFor(r, { game: tmpGame(t), roots, title: "T", dimension: idea.dimension, kind: idea.kind, style: idea.style });
const GREEN = "All green: 3, 41 checks, 2 s";
// A game with a Godot project that has a test player, at the step `id`: everything before it is done.
function at(t, id, bot = true) {
  const ctx = atGrayboxes(t);
  put(ctx, "godot/project.godot", "[application]");
  if (bot) put(ctx, "godot/tests/bot.gd", "extends RefCounted");
  ctx.change((s) => { for (const r of stepList(s)) { if (r.id === id) break; s.done.push({ id: r.id, at: ctx.now() }); } });
  return ctx;
}
const read = (ctx, rel) => fs.readFileSync(ctx.path(rel), "utf8");

// ---- the film ----

test("rooms and boss: the printed film goes into that very room, in 2D and 3D", (t) => {
  for (const dimension of ["2d", "3d"]) {
    const idea = { ...two, dimension };
    for (const [id, rooms] of [["rooms-2-3", [2, 3]], ["rooms-4", [4]], ["boss", [5]]]) {
      const text = printed(t, row(id, idea), idea);
      assert.deepEqual([...new Set([...text.matchAll(/ game eval .*\.play\(scene, (\d+)\)/g)].map((m) => Number(m[1])))].sort(), rooms, `${dimension} ${id}`);
      assert.doesNotMatch(text, / look move /);
      const [first, last] = [" game eval ", " game until ", " game strip "].map((w) => text.indexOf(w)).reduce(([a, , ok], b, n) => [n ? a : b, b, ok && (!n || b > a)], [0, 0, true]);
      assert.ok(first > text.indexOf(" game input ") && last > first, text);
      for (const n of [1, 2]) {
        assert.match(text, new RegExp(` game strip .*to=shots/film-${n}\\.png`));
        assert.match(text, new RegExp(` hand_in .*shots/film-${n}\\.png`));
      }
      assert.match(row(id, idea).what, /enter_room\(n: int\)/);
    }
  }
});

test("a mend of the boss films the boss again, and its pictures are of the boss room", (t) => {
  for (const name of ["weight", "hits", "fair", "place", "hero"]) {
    const mend = fitted({ ...row("boss"), ...special("mend")[name] }, two);
    const text = printed(t, mend);
    assert.match(text, /\.play\(scene, 5\)/, name);
    assert.doesNotMatch(`${text}${mend.what}`, / look move move|look op=move lays/, name);
    if (name === "place") for (const shot of ["before", "after"]) {
      const upTo = text.slice(0, text.indexOf(` game shot to=shots/${shot}.png`));
      assert.ok(upTo.lastIndexOf(".play(scene, 5)") > upTo.lastIndexOf(" game start "), shot);
    }
  }
});

test("the boss is played by the robot that goes into its room, not by the rounds of the first room", (t) => {
  for (const r of [row("boss"), fitted({ ...row("boss"), ...special("mend").fair }, two)]) {
    const text = printed(t, r);
    assert.match(text, / test run words=every_room /);
    assert.doesNotMatch(text, / test playtest /);
  }
});

test("the other steps and a runner film as before", (t) => {
  for (const id of ["grayboxes", "first-room"]) assert.match(printed(t, row(id)), / look move move=combo/);
  const runner = { ...two, kind: "runner" };
  for (const r of stepList({ idea: runner, plan: { rooms: 5 } })) assert.doesNotMatch(`${r.what}${printed(t, r, runner)}`, /enter_room|every_room/, r.id);
});

// ---- the robot ----

test("the Director puts its robot into the game when the rooms begin, with the rooms that are to be there", (t) => {
  const ctx = at(t, "rooms-2-3");
  assert.match(next.run({}, ctx), /nerin\/robot\.gd/);
  assert.equal(read(ctx, `godot/${ROBOT}`), fs.readFileSync(path.join(ROOT, "robot/robot.gd"), "utf8"));
  assert.match(read(ctx, `godot/${TEST}`), /^const ROOMS: int = 3 /m);
});

test("a changed robot is the maker's: it stays, and it is said", (t) => {
  const ctx = at(t, "boss");
  put(ctx, `godot/${ROBOT}`, "# mine");
  assert.match(next.run({}, ctx), /nerin\/robot\.gd.*left it/);
  assert.equal(read(ctx, `godot/${ROBOT}`), "# mine");
});

test("the robot never makes proof stale that waits for its mark", (t) => {
  const ctx = at(t, "boss");
  ctx.change((s) => { s.step = "boss"; s.opened.boss = new Date(Date.now() - 1000).toISOString(); });
  hand.run({ files: [put(ctx, "godot/shots/film-1.png")], test_output: GREEN, by: "b" }, ctx);
  assert.match(next.run({}, ctx), /Still missing: a mark/);
  assert.match(next.run({}, ctx), /Still missing: a mark/);
});

test("no test player in the game: nothing is put in, and nothing more is asked", (t) => {
  const ctx = at(t, "robot-test", false);
  next.run({}, ctx);
  assert.ok(!fs.existsSync(ctx.path(`godot/${TEST}`)));
  hand.run({ test_output: GREEN, by: "b" }, ctx);
  assert.match(next.run({}, ctx), /\[id phone\]/);
});

test("the robot step passes only when the robot went through every room", (t) => {
  const ctx = at(t, "robot-test");
  const text = next.run({}, ctx);
  assert.match(text, /test op=run words=every_room/);
  hand.run({ test_output: GREEN, by: "b" }, ctx);
  assert.match(next.run({}, ctx), /\[id robot-test\][^]*Still missing: .*tests\/test_every_room\.gd/);
  hand.run({ test_output: `${GREEN}\nRED: 1 of 1, 3 checks, 5 s\nRED  tests/test_every_room.gd  3 checks`, by: "b" }, ctx);
  assert.match(next.run({}, ctx), /shows a fail/);
  hand.run({ test_output: `${GREEN}\nAll green: 1, 10 checks, 9 s\nok   tests/test_every_room.gd  10 checks, 9 s`, by: "b" }, ctx);
  assert.match(next.run({}, ctx), /\[id phone\]/);
});

test("the plan grew: the robot learns the new number of rooms before the step is proved", (t) => {
  const ctx = at(t, "robot-test");
  next.run({}, ctx);
  ctx.change((s) => { s.plan.rooms = 7; for (const id of ["rooms-4-5", "rooms-6"]) s.done.push({ id, at: ctx.now() }); });
  next.run({}, ctx);
  assert.match(read(ctx, `godot/${TEST}`), /ROOMS: int = 7 /);
});

test("the printed robot run is kept in a file of its own and handed in", (t) => {
  for (const dimension of ["2d", "3d"]) {
    const text = printed(t, row("robot-test", { ...two, dimension }), { ...two, dimension });
    assert.match(text, / test run --project \S+ > \S+director\/test\.txt/);
    assert.match(text, / test run words=every_room --project \S+ > \S+director\/robot\.txt/);
    assert.match(text, / hand_in .*director\/test\.txt.*director\/robot\.txt/);
  }
});

// ---- the sound ----

test("the sound step waits for a person who listened", (t) => {
  const ctx = at(t, "sound");
  next.run({}, ctx);
  const loud = put(ctx, "film/room.mp4");
  fs.writeFileSync(ctx.path(loud), Buffer.concat([Buffer.from("0000001866747970", "hex"), Buffer.from("hdlrsoun")]));
  hand.run({ files: [loud], by: "b" }, ctx);
  assert.match(next.run({}, ctx), /\[id sound\][^]*Still missing: .*listen/);
  assert.match(boardText(ctx, ctx.read()).waits, /sound on/);
  said(ctx, "yes, I heard them all", "yes");
  assert.match(next.run({}, ctx), /\[id robot-test\]/);
  for (const kind of ["action", "runner"]) assert.ok(stepList({ idea: { ...two, kind }, plan: PLAN }).find((r) => r.id === "sound").yes, kind);
});

test("a film without a sound track is told at once in the sound step", (t) => {
  const ctx = at(t, "sound");
  next.run({}, ctx);
  assert.match(hand.run({ files: [put(ctx, "film/room.gif")], by: "b" }, ctx), /no sound/i);
  const loud = put(ctx, "film/loud.webm", "");
  fs.writeFileSync(ctx.path(loud), Buffer.concat([Buffer.from("1a45dfa3", "hex"), Buffer.from("V_VP9 A_OPUS")]));
  assert.doesNotMatch(hand.run({ files: [loud], by: "b" }, ctx), /no sound/i);
});

// ---- the size ----

const film = (ctx, body) => hand.run({ files: [put(ctx, "godot/shots/film.png", body)], test_output: GREEN, by: "builder" }, ctx);
const copies = (ctx) => ctx.read().proof.flatMap((p) => p.files).filter((f) => f.type === "film").map((f) => [f.sha256, fs.existsSync(ctx.path(f.path))]);

test("of many tries of one step the first and the newest film stay; the marks of the others stay too", (t) => {
  const ctx = atGrayboxes(t);
  for (const n of [1, 2, 3, 4]) {
    film(ctx, `try ${n}`);
    if (n < 4) { judge.run({}, ctx); mark.run({ judge: "other", marks: { weight: n, hits: 9 } }, ctx); }
  }
  assert.deepEqual(copies(ctx).map(([, there]) => there), [true, false, false, true]);
  assert.equal(ctx.read().marks.length, 3);
  assert.equal(ctx.read().proof.length, 4, "the records stay whole");
  film(ctx, "try 2");
  assert.throws(() => mark.run({ judge: "other", marks: { weight: 9, hits: 9 } }, ctx), /already have their marks/, "an old film is still known");
});

test("only the Director's own copies go: the maker's files, other steps and shared copies stay", (t) => {
  const ctx = atGrayboxes(t);
  const mine = put(ctx, "films/mine.gif", "mine"), beside = put(ctx, "director/proof/notes.txt", "mine");
  const forged = put(ctx, "director/proof/hero-x-1/film.png", "of the hero");
  ctx.change((s) => { s.proof.push({ step: "hero", at: ctx.now(), files: [{ path: forged, type: "film", sha256: "x" }] }); });
  hand.run({ files: [put(ctx, "godot/shots/film.png", "a")], by: "b" }, ctx);
  const own = "director/proof/mine/film.png";
  hand.run({ files: [mine, put(ctx, own, "handed in by hand")], by: "b" }, ctx);
  for (const n of ["c", "d"]) film(ctx, n);
  for (const f of [mine, beside, forged, own]) assert.ok(fs.existsSync(ctx.path(f)), f);
});

test("a finished step takes the judge's copies away, the proof itself stays", (t) => {
  const ctx = atGrayboxes(t);
  film(ctx, "good");
  judge.run({}, ctx);
  const view = ctx.path("director/judge-view/grayboxes-film-1.png");
  assert.ok(fs.existsSync(view));
  mark.run({ judge: "other", marks: { weight: 9, hits: 9 } }, ctx);
  assert.match(next.run({}, ctx), /\[id hero\]/);
  assert.ok(!fs.existsSync(view));
  assert.ok(copies(ctx).every(([, there]) => there));
});

test("git leaves films, the judge's copies and the packed page out; the person's own .gitignore stays", (t) => {
  const ctx = atGrayboxes(t);
  film(ctx, "a");
  const rules = read(ctx, "director/.gitignore").split("\n");
  for (const rule of ["/proof/*/", "/judge-view/", "/page/"]) assert.ok(rules.includes(rule), rule);
  const other = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN }, other);
  put(other, "director/.gitignore", "mine");
  next.run({}, other);
  assert.equal(read(other, "director/.gitignore"), "mine");
});
