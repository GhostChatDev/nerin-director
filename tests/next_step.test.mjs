import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { KINDS } from "../lib/plan.mjs";
import { proofKey, sha256 } from "../lib/records.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import check from "../tools/check_plan.mjs";
import next from "../tools/next_step.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, tmpGame } from "./helpers.mjs";

const planned = (t) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN }, ctx);
  check.run({}, ctx);
  ctx.change((s) => s.says.push({ id: 0, at: ctx.now(), words: "yes, this plan", kind: "yes", about: "plan", closed: null }));
  return ctx;
};
const step = (ctx) => next.run({}, ctx);
const id = (ctx) => /\[id ([\w-]+)\]/.exec(step(ctx))[1];
let n = 0;
// What hand_in, save_mark and person_says will store (the shapes of DESIGN.md).
function handIn(ctx, types) {
  const files = types.map((type) => {
    const rel = `proof/${++n}.${{ picture: "png", film: "gif", test: "txt", data: "jsonl" }[type]}`;
    fs.mkdirSync(path.join(ctx.game, "proof"), { recursive: true });
    fs.writeFileSync(path.join(ctx.game, rel), `proof ${n}`);
    return { path: rel, type, bytes: 7, sha256: sha256(`proof ${n}`) };
  });
  ctx.change((s) => s.proof.push({ step: s.step, at: ctx.now(), by: "builder", commit: ctx.commit(), files }));
  return files;
}
const mark = (ctx, marks) => ctx.change((s) => s.marks.push({ step: s.step, at: ctx.now(), judge: "other", proof: proofKey(s.proof.at(-1)), marks }));
const say = (ctx, words, kind, about) => ctx.change((s) => s.says.push({ id: s.says.length + 1, at: ctx.now(), words, kind, about: about ?? s.step, closed: null }));
const ALL = { hero: 8, weight: 8, hits: 8, place: 8, fair: 8, own: 8 };

test("one step at a time: idea, then plan, then gray boxes", (t) => {
  const ctx = ctxFor(tmpGame(t));
  assert.equal(id(ctx), "idea");
  start.run(IDEA, ctx);
  assert.equal(id(ctx), "plan");
  start.run(PLAN, ctx);
  assert.equal(id(ctx), "plan", "not passed yet");
  check.run({}, ctx);
  assert.equal(id(ctx), "plan", "the person has not said yes");
  say(ctx, "yes, build it", "yes", "plan");
  assert.equal(id(ctx), "grayboxes");
});

test("says what, why, studio, tools, done and proof", (t) => {
  const out = step(planned(t));
  for (const word of [/^STEP \d+ of \d+/, /What:/, /Why:/, /Remi Studio/, /studio op=new/, /Done when:/, /Proof to hand in:/]) assert.match(out, word);
  assert.equal(out.match(/\[id /g).length, 1);
});

test("a changed plan must pass again before it is left", (t) => {
  const ctx = planned(t);
  fs.appendFileSync(path.join(ctx.game, "director/GAME.md"), "more\n");
  assert.equal(id(ctx), "plan");
});

test("no next step while proof, mark or yes is missing", (t) => {
  const ctx = planned(t);
  assert.equal(id(ctx), "grayboxes");
  assert.equal(id(ctx), "grayboxes");
  handIn(ctx, ["film", "test"]);
  assert.match(step(ctx), /Still missing: a mark/);
  mark(ctx, { weight: 8, hits: 7 });
  assert.equal(id(ctx), "hero");
  handIn(ctx, ["picture"]);
  mark(ctx, ALL);
  assert.match(step(ctx), /Still missing: the person's yes/);
  say(ctx, "the second one", "yes");
  assert.equal(id(ctx), "first-room");
});

test("proof of the wrong type, a changed file and a failed test do not count", (t) => {
  const ctx = planned(t);
  step(ctx);
  handIn(ctx, ["picture", "test"]);
  assert.match(step(ctx), /Still missing: proof \(film\)/);
  const [film] = handIn(ctx, ["film", "test"]);
  fs.writeFileSync(path.join(ctx.game, film.path), "changed");
  assert.match(step(ctx), /no longer counts.*changed/);
  handIn(ctx, ["film", "test"]);
  ctx.change((s) => { s.proof.at(-1).failed = true; });
  assert.match(step(ctx), /no longer counts.*fail/i);
});

test("a yes older than the newest proof does not count", async (t) => {
  const ctx = planned(t);
  step(ctx); handIn(ctx, ["film", "test"]); mark(ctx, ALL); step(ctx);
  say(ctx, "yes to anything", "yes");
  await new Promise((r) => setTimeout(r, 5));
  handIn(ctx, ["picture"]); mark(ctx, ALL);
  assert.match(step(ctx), /Still missing: the person's yes/);
});

test("the weakest mark counts; under 7 the step is mending it", (t) => {
  const ctx = planned(t);
  step(ctx); handIn(ctx, ["film", "test"]); mark(ctx, { weight: 10, hits: 6 });
  const out = step(ctx);
  assert.match(out, /Mend the weakest: hits are felt \(6 of 10\)/);
  assert.match(out, /\[id grayboxes\]/);
  handIn(ctx, ["film", "test"]);
  assert.match(step(ctx), /Still missing: a mark/);
});

test("twice less than 0.3 better: try two other ideas side by side", (t) => {
  const ctx = planned(t);
  step(ctx);
  for (const hits of [5, 5.2]) { handIn(ctx, ["film", "test"]); mark(ctx, { weight: 9, hits }); }
  assert.doesNotMatch(step(ctx), /two other ideas/);
  handIn(ctx, ["film", "test"]); mark(ctx, { weight: 9, hits: 5.3 });
  assert.match(step(ctx), /two other ideas side by side/);
});

test("a complaint comes before anything new", async (t) => {
  const ctx = planned(t);
  step(ctx);
  say(ctx, "the jump feels stuck", "complaint");
  const out = step(ctx);
  assert.match(out, /\[id fix-2\]/);
  assert.match(out, /"the jump feels stuck"/);
  await new Promise((r) => setTimeout(r, 5));
  handIn(ctx, ["film", "test"]);
  assert.equal(id(ctx), "grayboxes");
  assert.ok(ctx.read().says.at(-1).closed);
});

test("rooms two by two, then boss to players, then finished", (t) => {
  const ctx = planned(t);
  const seen = [];
  for (let i = 0; i < 20; i++) {
    const out = step(ctx);
    if (/^FINISHED/.test(out)) break;
    seen.push(ctx.read().step);
    handIn(ctx, ["picture", "film", "test", "data"]); mark(ctx, ALL); say(ctx, "good", "yes");
  }
  assert.deepEqual(seen, ["grayboxes", "hero", "first-room", "look", "rooms-2-3", "rooms-4", "boss", "sound", "robot-test", "phone", "players", "publish"]);
  assert.match(step(ctx), /^FINISHED/);
});

test("kinds of games and 3D change the step", () => {
  const rows = (kind, dimension) => stepList({ idea: { ...IDEA, kind, dimension }, plan: null });
  const get = (list, key) => list.find((r) => r.id === key);
  assert.ok(get(rows("duel", "2d"), "grayboxes").use.remi.join().includes("kind=duel"));
  assert.ok(get(rows("action", "3d"), "hero").use.comet.includes("make_hero for=remi-adventure"));
  assert.ok(get(rows("action", "3d"), "grayboxes").use.remi.includes("studio op=new kind=adventure folder=godot"));
});

const STARTERS = { action: "side-action", adventure: "side-action", castle: "castle", duel: "duel", runner: "endless-run", "run-shoot": "run-shoot", rhythm: "jazz" };
const boxes = (idea) => stepList({ idea: { ...IDEA, ...idea }, plan: null }).find((r) => r.id === "grayboxes");
const made = (row) => row.use.remi.filter((u) => u.startsWith("studio op=new"));

test("every kind in 2D and 3D starts exactly one game, from a kind Remi really has", () => {
  assert.deepEqual(Object.keys(STARTERS), KINDS);
  for (const kind of KINDS) {
    assert.deepEqual(made(boxes({ kind, dimension: "2d" })), [`studio op=new kind=${STARTERS[kind]} folder=godot`], `${kind} 2d`);
    const deep = boxes({ kind, dimension: "3d" });
    assert.deepEqual(made(deep), ["studio op=new kind=adventure folder=godot"], `${kind} 3d`);
    assert.ok(!deep.use.remi.some((u) => u.startsWith("scene op=new")), "no scene without a project");
    assert.match(deep.what, /one 3D starter/, `${kind} 3d says so`);
    assert.match(deep.what, /game\/data\.gd/, `${kind} 3d says what to change`);
  }
});

test("3D says what to change for this kind of game", () => {
  const all = KINDS.map((kind) => boxes({ kind, dimension: "3d" }).what);
  assert.equal(new Set(all).size, KINDS.length);
});

test("a 2D adventure starts from castle when the words are about one, else from side-action", () => {
  const starter = (words) => made(boxes({ kind: "adventure", dimension: "2d", ...words }))[0];
  for (const words of [{ world: "an old castle" }, { world: "Dungeons under the sea" }, { jobs: ["opens new ways to explore"] }, { ending: "the top of the tower" }, { title: "The Maze of Moss" }]) {
    assert.match(starter(words), /kind=castle /, JSON.stringify(words));
  }
  // "keeper" is not a keep, "carve" is not a cave
  for (const words of [{}, { hero: "a lamp keeper", tool: "a carving knife" }]) assert.match(starter(words), /kind=side-action /, JSON.stringify(words));
  assert.match(boxes({ kind: "adventure", dimension: "2d" }).what, /kind=castle/, "the other one is named");
  assert.match(boxes({ kind: "adventure", dimension: "2d", world: "a castle" }).what, /kind=side-action/);
  assert.match(made(boxes({ kind: "action", dimension: "2d", world: "a castle" }))[0], /kind=side-action /, "only an adventure chooses by words");
});

test("a new commit makes handed-in proof invalid", (t) => {
  const ctx = planned(t);
  const git = (...a) => execFileSync("git", ["-C", ctx.game, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "pipe" });
  git("init", "-q");
  git("commit", "-q", "--allow-empty", "-m", "one");
  step(ctx); handIn(ctx, ["film", "test"]); mark(ctx, ALL);
  git("commit", "-q", "--allow-empty", "-m", "two");
  assert.match(step(ctx), /no longer counts, the game has a new commit/);
});

test("a later FAIL of the plan does not lose the rooms", (t) => {
  const ctx = planned(t);
  step(ctx);
  fs.writeFileSync(path.join(ctx.game, "director/GAME.md"), "# Broken\n");
  assert.match(check.run({}, ctx), /^FAIL/);
  assert.ok(stepList(ctx.read()).some((r) => r.id === "rooms-2-3"));
});

test("3D films with game op=strip: look op=move cannot film on Remi's 3D starter", () => {
  for (const kind of KINDS) {
    const idea = { ...IDEA, kind, dimension: "3d" };
    const rows = [...stepList({ idea, plan: PLAN }), ...[special("fix"), ...Object.values(special("mend"))].map((r) => fitted(r, idea))];
    for (const row of rows.filter((r) => r.use?.remi)) assert.ok(!row.use.remi.includes("look op=move"), `${kind} ${row.title || row.what}`);
    for (const row of [boxes({ kind, dimension: "3d" }), fitted(special("mend").hits, idea)]) {
      const at = (op) => row.use.remi.indexOf(`game op=${op}`);
      // The starter waits on its title screen: a jump leaves it, then the film shows a jump, a walk and cuts.
      assert.ok(at("start") >= 0 && at("start") < at("input") && at("input") < at("strip"), row.use.remi.join());
      assert.match(row.what, /game op=input do="tap jump at 40"/);
      assert.match(row.what, /game op=strip do="tap jump at 8, hold up at 40 for 30, tap x at 84, tap x at 102" count=12 every=10 to=shots\/film\.png/);
      assert.doesNotMatch(row.what, /look op=move makes/);
    }
  }
  const flat = { ...IDEA, dimension: "2d" };
  const hits = fitted(special("mend").hits, flat).use.remi;
  assert.ok(hits.includes("look op=move") && !hits.includes("game op=strip"), "2D films with look op=move as before");
});

test("next_step mends a 3D game without look op=move too", (t) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN, dimension: "3d" }, ctx);
  check.run({}, ctx);
  say(ctx, "yes, this plan", "yes", "plan");
  step(ctx); handIn(ctx, ["film", "test"]); mark(ctx, { weight: 8, hits: 4 });
  const out = step(ctx);
  assert.match(out, /Mend the weakest/);
  assert.match(out, /game op=strip/);
  assert.doesNotMatch(out, /tools and ops:.*look op=move/);
});
