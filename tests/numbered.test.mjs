// The step as a terminal agent reads it: numbered parts in the order one does them, and one word that films.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { film } from "../lib/film.mjs";
import { shorten } from "../lib/go.mjs";
import { stepList } from "../lib/steps.mjs";
import { sha256 } from "../lib/records.mjs";
import { q } from "../lib/commands.mjs";
import judge from "../tools/judge.mjs";
import next from "../tools/next_step.mjs";
import { ctxFor, IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";

const roots = { director: ROOT, skills: "/s/skills", comet: "/s/comet", remi: "/s/remi" };
const step = (id, idea = IDEA) => stepList({ idea, plan: { rooms: 5 } }).find((r) => r.id === id);
const printed = (game, id, idea = IDEA) => commandsFor(step(id, idea), { game, roots, title: "T", dimension: idea.dimension, kind: idea.kind, style: idea.style });

test("the parts are numbered without a gap, and each stands before the next", (t) => {
  for (const dimension of ["2d", "3d"]) for (const row of stepList({ idea: { ...IDEA, dimension }, plan: { rooms: 5 } })) {
    if (row.check) continue;
    const got = [...printed(tmpGame(t), row.id, { ...IDEA, dimension }).matchAll(/^(\d+)\. ([A-Z ,]+)$/gm)];
    assert.ok(got.length >= 1, `${dimension} ${row.id}`);
    assert.deepEqual(got.map((m) => Number(m[1])), got.map((_, n) => n + 1), `${dimension} ${row.id}`);
  }
});

test("the game is made before anything in it is changed, and saved before it is filmed", (t) => {
  const boxes = printed(tmpGame(t), "grayboxes");
  assert.ok(boxes.indexOf(" studio new ") < boxes.indexOf("arms.py"), boxes);
  assert.ok(boxes.indexOf("git add -A") < boxes.indexOf(" look move "), boxes);
  const look = printed(tmpGame(t), "look");
  const at = ["shots/before.png", "MAKE YOUR CHANGE", "git add -A", "shots/after.png"].map((w) => look.indexOf(w));
  assert.deepEqual(at, at.toSorted((a, b) => a - b));
  assert.ok(at[0] > 0);
});

test("a toy example stands only where it is the work itself", (t) => {
  assert.doesNotMatch(printed(tmpGame(t), "first-room"), /"gem"/);
  assert.match(printed(tmpGame(t), "first-room"), /comet.* help make_sound/);
  assert.match(printed(tmpGame(t), "sound"), / make_sound /);
});

// ---- one word that films ----

const inside = (game, fn) => { const was = process.cwd(); process.chdir(game); try { return fn(); } finally { process.chdir(was); } };

test("many commands that play and film become one word, and the tests stay beside it", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game);
  for (const [id, words] of [["first-room", ["film", "trick"]], ["look", ["before", "after"]], ["boss", ["film"]]]) {
    const text = inside(game, () => ctx.change((state) => shorten(ctx, state, printed(game, id), { roots, q })));
    for (const w of words) assert.match(text, new RegExp(`go\\.mjs film${w === "film" ? "$" : ` ${w}`}`, "m"), `${id} ${w}`);
    assert.doesNotMatch(text, /go\.mjs remi game /, id);
    const sets = JSON.parse(fs.readFileSync(path.join(game, "director/film.json"), "utf8"));
    assert.deepEqual(Object.keys(sets), words, id);
    if (id === "boss") assert.match(text, /go\.mjs remi test run > director\/test\.txt/);
  }
  assert.match(fs.readFileSync(path.join(game, "director/.gitignore"), "utf8"), /^\/film\.json$/m);
});

test("film runs the commands one by one, stops at the first that fails and says why", (t) => {
  const game = tmpGame(t), said = [];
  fs.mkdirSync(path.join(game, "director"));
  const door = path.join(game, "door.mjs");
  fs.writeFileSync(door, `import fs from "node:fs"; const w = process.argv.slice(2); fs.appendFileSync(${JSON.stringify(path.join(game, "log"))}, w.join("|") + "\\n");
if (w.includes("bad")) { console.log("the engine broke"); process.exit(1); }
console.log(w.some((x) => x.includes("play(scene, 9)")) ? '"room 9 is not built"' : "fine");`);
  const run = (sets, ...words) => { said.length = 0; fs.writeFileSync(path.join(game, "director/film.json"), JSON.stringify(sets)); return film({ game, project: path.join(game, "godot"), door, words, say: (s) => said.push(s) }); };
  const shot = ["game", "shot", "to=shots/room.png"];
  assert.equal(run({ film: [["game", "start"], shot] }), 0);
  assert.match(said.join("\n"), /Made: godot\/shots\/room\.png/);
  assert.equal(run({ film: [shot, ["game", "bad"], ["game", "never"]] }), 1);
  assert.match(said.join("\n"), /STOPPED at 2 of 3: game bad\nthe engine broke\nMade before that: godot\/shots\/room\.png/);
  assert.doesNotMatch(fs.readFileSync(path.join(game, "log"), "utf8"), /never/);
  assert.equal(run({ film: [["game", "eval", 'code=load("r").play(scene, 9)'], shot] }), 1);
  assert.match(said.join("\n"), /room 9 is not built/);
  assert.equal(run({ trick: [["game", "until", "code=x.position.x > 1100"]] }, "trick", "700"), 0);
  assert.match(fs.readFileSync(path.join(game, "log"), "utf8"), /position\.x > 700/);
  assert.equal(run({ film: [shot] }, "nope"), 1);
  assert.match(said.join(), /It has: film/);
  assert.equal(run({}), 1);
  assert.match(said.join(), /next_step/);
});

// ---- what a step says ----

test("a proof stays good when only the Director's own robot files change", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game), git = (...a) => assert.equal(spawnSync("git", ["-C", game, "-c", "user.name=a", "-c", "user.email=a@b", ...a]).status, 0);
  fs.mkdirSync(path.join(game, "tests"));
  fs.writeFileSync(path.join(game, "project.godot"), "x");
  const robot = path.join(game, "tests/test_every_room.gd");
  fs.writeFileSync(robot, "one");
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "a");
  const then = ctx.commit();
  fs.writeFileSync(robot, "two");
  assert.equal(ctx.sameGame(then), false, "a file somebody else changed is a change");
  ctx.change((s) => { s.written["tests/test_every_room.gd"] = sha256("two"); });
  assert.equal(ctx.sameGame(then), true);
  git("add", "-A"); git("commit", "-qm", "b");
  assert.equal(ctx.sameGame(then), true, "also when it is committed");
  fs.writeFileSync(robot, "three");
  assert.equal(ctx.sameGame(then), false);
});

test("after the pick the hero step asks no more for three designs, and after a mended complaint it says that its films serve", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game), now = () => new Date().toISOString();
  ctx.change((s) => {
    s.idea = { ...IDEA }; s.plan = { ...PLAN, rooms: 5 };
    for (const r of stepList({ idea: IDEA, plan: { rooms: 5 } })) { if (r.id === "hero") break; s.done.push({ id: r.id, at: now() }); }
    s.says.push({ id: 1, kind: "note", about: "hero", words: "B, please", at: now() });
  });
  const text = next.run({}, ctx);
  assert.match(text, /The person's pick: "B, please" The designs are done then/);
  fs.writeFileSync(path.join(game, "a.txt"), "x");
  const files = [{ path: "a.txt", type: "picture", bytes: 1, sha256: sha256("x") }];
  ctx.change((s) => { s.proof.push({ step: "hero", at: "2020-01-01T00:00:00.000Z", by: "b", commit: "gone", files }, { step: "fix-9", at: now(), by: "b", commit: ctx.commit(), files }); });
  assert.match(next.run({}, ctx), /What you just filmed and tested for the complaint may serve here too/);
});

test("the judge is told what the cells of a sheet are", (t) => {
  assert.match(judge.run.toString() + fs.readFileSync(path.join(ROOT, "tools/judge.mjs"), "utf8"), /the number in it counts the steps/);
});
