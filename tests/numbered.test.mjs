// The step as a terminal agent reads it: numbered parts in the order one does them, and one word that films.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { film } from "../lib/film.mjs";
import { shorten } from "../lib/go.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import { sha256 } from "../lib/records.mjs";
import { q } from "../lib/commands.mjs";
import judge from "../tools/judge.mjs";
import hand from "../tools/hand_in.mjs";
import next from "../tools/next_step.mjs";
import says from "../tools/person_says.mjs";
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
  assert.equal(run({ trick: [["game", "until", "code=x.position.x > 45 * 24"]] }, "trick", "30"), 0);
  assert.match(fs.readFileSync(path.join(game, "log"), "utf8"), /position\.x > 30 \* 24/);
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

// ---- what the ninth one tripped over ----

test("a yes after a mended complaint is about the complaint, and is not told that it passes nothing", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game);
  ctx.change((s) => { s.idea = { ...IDEA }; s.step = "grayboxes"; s.says.push({ id: 1, kind: "complaint", words: "he climbs on the lamp", at: "2026-01-01T00:00:00.000Z", about: "grayboxes", closed: "2026-01-02T00:00:00.000Z" }); });
  const out = says.run({ words: "good now", kind: "yes" }, ctx);
  assert.match(out, /he climbs on the lamp.*it is mended, and they have seen it/);
  assert.doesNotMatch(out, /passes nothing/);
  assert.equal(ctx.read().says.at(-1).about, "fix-1");
  says.run({ words: "yes to the boxes", kind: "yes" }, ctx);
  assert.equal(ctx.read().says.at(-1).about, "grayboxes", "the next one is about the step again");
});

test("a 3D game is not sent to skills and sheets for flat pictures", () => {
  const idea = { ...IDEA, dimension: "3d", kind: "adventure" };
  const place = fitted({ ...step("first-room", idea), ...special("mend").place }, idea);
  assert.doesNotMatch(JSON.stringify([place.read, step("first-room", idea).use]), /2d-light|tiles-and|make_sheet|make_sprite/);
  assert.match(JSON.stringify(step("first-room", idea).use.comet), /make_3d/);
  assert.match(JSON.stringify(special("mend").place.read), /2d-light/, "a 2D game reads what it did");
});

test("film mine takes a film of one's own under a name that is known", (t) => {
  const game = tmpGame(t), said = [], project = path.join(game, "godot"), log = path.join(game, "log");
  fs.mkdirSync(path.join(project, "shots"), { recursive: true });
  const door = path.join(game, "door.mjs");
  fs.writeFileSync(door, `import fs from "node:fs"; fs.appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join("|") + "\\n");`);
  const run = (...words) => film({ game, project, door, words: ["mine", ...words], say: (s) => said.push(s) });
  assert.equal(run("do=hold right at 1 for 60"), 0);
  assert.match(fs.readFileSync(log, "utf8"), /game\|strip\|do=hold right at 1 for 60\|count=12\|every=6\|to=shots\/film-10\.png[^]*game\|stop/);
  assert.match(said.at(-1), /Put "godot\/shots\/film-10\.png" into the files of hand_in/);
  assert.equal(run("until=scene.x > 20", "every=4", "n=11"), 0);
  assert.match(fs.readFileSync(log, "utf8"), /\.play\(scene, 1\)[^]*code=scene\.x > 20\|n=3600[^]*every=4\|to=shots\/film-11/);
  assert.equal(run(), 1);
  assert.match(said.at(-1), /film mine until=/);
  assert.equal(run("do=x", "n=3"), 1, "film-3 is one of the Director's own names");
});

test("the same commands are not printed twice, and can be had again; a file with nothing new is not written", (t) => {
  const game = tmpGame(t), ctx = Object.assign(ctxFor(game), { terminal: true }), now = () => new Date().toISOString();
  ctx.change((s) => { s.idea = { ...IDEA }; s.plan = { ...PLAN, rooms: 5 }; for (const r of stepList({ idea: IDEA, plan: { rooms: 5 } })) { if (r.id === "grayboxes") break; s.done.push({ id: r.id, at: now() }); } });
  const ask = (args = {}) => inside(game, () => next.run(args, ctx));
  assert.match(ask(), /1\. READ/);
  const file = path.join(game, "director/state.json"), old = new Date(1e12);
  fs.utimesSync(file, old, old);
  const again = ask();
  assert.match(again, /STEP 3[^]*Still missing[^]*The commands are the same as the last time/);
  assert.doesNotMatch(again, /1\. READ/);
  assert.equal(fs.statSync(file).mtimeMs, 1e12, "nothing new, nothing written");
  assert.match(ask({ all: true }), /1\. READ/);
});

test("the Director's own lists are no proof, and it says so", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game);
  fs.mkdirSync(path.join(game, "director"));
  fs.writeFileSync(path.join(game, "director/idea.json"), "{}");
  ctx.change((s) => { s.idea = { ...IDEA }; s.step = "grayboxes"; s.opened.grayboxes = new Date().toISOString(); });
  assert.throws(() => hand.run({ by: "b", files: ["director/idea.json"] }, ctx), /is no picture, film, test output or play log/);
});

test("after a mended complaint the step asks only for the files that are there, and they are taken", (t) => {
  const game = tmpGame(t), ctx = { ...ctxFor(game), terminal: true }, now = () => new Date().toISOString();
  fs.mkdirSync(path.join(game, "director"));
  fs.writeFileSync(path.join(game, "project.godot"), "x");
  ctx.change((s) => { s.idea = { ...IDEA }; s.plan = { ...PLAN, rooms: 5 }; for (const r of stepList({ idea: IDEA, plan: { rooms: 5 } })) { if (r.id === "grayboxes") break; s.done.push({ id: r.id, at: now() }); } });
  next.run({}, ctx);
  const put = (rel, text) => { fs.writeFileSync(path.join(game, rel), text); return rel; };
  const files = () => [put("a.gif", `GIF89a${Math.random()}`), put("director/test.txt", "All green: 3, 9 checks\n")];
  hand.run({ by: "b", files: files() }, ctx);
  says.run({ words: "too slow", kind: "complaint" }, ctx);
  next.run({}, ctx);
  put("game.gd", "faster");
  hand.run({ by: "b", files: files() }, ctx);
  const text = next.run({}, ctx);
  assert.match(text, /\[id grayboxes\][^]*Nothing has to be made again:\n.* hand_in /);
  assert.doesNotMatch(text, / look move | studio new /);
  const input = JSON.parse(/hand_in '(\{.*?\})'/.exec(text)[1]);
  assert.match(hand.run(input, ctx), /^Kept 2/);
  assert.match(next.run({}, ctx), /a mark for/);
});

// ---- what the tenth one tripped over ----

test("a step with before and after does not film one of them by itself", (t) => {
  const game = tmpGame(t), said = [];
  fs.mkdirSync(path.join(game, "director"));
  fs.writeFileSync(path.join(game, "director/film.json"), JSON.stringify({ before: [["game", "start"]], after: [["game", "start"]] }));
  assert.equal(film({ game, project: game, door: "none", words: [], say: (s) => said.push(s) }), 1);
  assert.match(said.join(), /Say which one\. This step has: film before, film after\. before: while the game is as it was/);
});

test("the pick is the note that was kept, not the later yes, and every mark under 7 is named", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game), now = () => new Date().toISOString();
  ctx.change((s) => {
    s.idea = { ...IDEA }; s.plan = { ...PLAN, rooms: 5 };
    for (const r of stepList({ idea: IDEA, plan: { rooms: 5 } })) { if (r.id === "hero") break; s.done.push({ id: r.id, at: now() }); }
    s.says.push({ id: 1, kind: "note", about: "hero", words: "A, with the feelers", at: now() }, { id: 2, kind: "yes", about: "hero", words: "that is Ona", at: now() });
    s.marks.push({ step: "hero", judge: "k", marks: { hero: 5, own: 6 }, note: "the trick is missing", proof: "x", at: now() });
  });
  const text = next.run({}, ctx);
  assert.match(text, /pick: "A, with the feelers"/);
  assert.match(text, /the hero is clear, 5 of 10\. Also under 7: it is its own idea \(6\)\. The judge wrote: "the trick is missing"/);
});

test("every printed command can be pasted as it is", (t) => {
  for (const dimension of ["2d", "3d"]) for (const row of stepList({ idea: { ...IDEA, dimension }, plan: { rooms: 5 } })) {
    if (row.check) continue;
    for (const line of printed(tmpGame(t), row.id, { ...IDEA, dimension }).split("\n").filter((l) => /^ {2}(node|python3|git|mv|\S*godot) /.test(l))) {
      assert.equal(spawnSync("sh", ["-n", "-c", line], { encoding: "utf8" }).stderr, "", `${dimension} ${row.id}: ${line}`);
    }
  }
});

test("what is painted by several commands is one word, bake, and it stops at a broken script", (t) => {
  const game = tmpGame(t), said = [], tool = path.join(game, "godot.mjs");
  fs.mkdirSync(path.join(game, "director"));
  fs.writeFileSync(tool, 'console.log(process.argv.includes("place=bad") ? "SCRIPT ERROR: Parse Error: line 3" : "fine")');
  const run = (list) => { said.length = 0; fs.writeFileSync(path.join(game, "director/film.json"), JSON.stringify({ bake: list })); return film({ game, project: game, door: "none", words: ["bake"], say: (s) => said.push(s) }); };
  assert.equal(run([[process.execPath, tool, "place=good"], [process.execPath, tool, "--import"]]), 0);
  assert.equal(said.join("|"), "place=good: done|import: done");
  assert.equal(run([[process.execPath, tool, "place=bad"], [process.execPath, tool, "--import"]]), 1);
  assert.match(said.join(), /STOPPED at place=bad\nSCRIPT ERROR: Parse Error: line 3/);
  assert.equal(film({ game, project: game, door: "none", words: [], say: (s) => said.push(s) }), 1, "bake is no film");
});

// ---- what the thirteenth one tripped over ----

test("a room is asked whether it is the planned one, and an old answer in a file is not saved again", (t) => {
  assert.ok(step("rooms-2-3").marks.includes("own"));
  const game = tmpGame(t), run = (...a) => spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), ...a], { cwd: game, encoding: "utf8" });
  fs.mkdirSync(path.join(game, "director"));
  const file = path.join(game, "director/said.json"), old = new Date(Date.now() - 60000);
  run("next_step");
  fs.writeFileSync(file, '{"words":"yes","kind":"yes"}');
  assert.equal(run("person_says", "@director/said.json").status, 0);
  fs.utimesSync(file, old, old);
  const again = run("person_says", "@director/said.json");
  assert.equal(again.status, 1);
  assert.match(again.stdout, /still holds what was saved the last time/);
  fs.writeFileSync(file, '{"words":"yes","kind":"yes"}');
  assert.equal(run("person_says", "@director/said.json").status, 0, "the same words, said again now");
});

test("a yes to a mend that is given before next_step is not asked for once more", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game);
  ctx.change((s) => { s.idea = { ...IDEA }; s.says.push({ id: 1, kind: "complaint", words: "too dark", at: "2026-01-01T00:00:00.000Z", about: "look", closed: "2026-01-03T00:00:00.000Z" }, { id: 2, kind: "yes", words: "good", at: "2026-01-02T00:00:00.000Z", about: "fix-1", closed: null }); });
  assert.doesNotMatch(next.run({}, ctx), /not yet seen/);
});

test("the large copy of a design in comet/ is proof of the hero step, though the game was painted after it", (t) => {
  const game = tmpGame(t), ctx = ctxFor(game), old = new Date(Date.now() - 60000);
  for (const [f, text] of [["comet/big.png", Buffer.from("89504e470d0a1a0a01", "hex")], ["shots/hero.png", Buffer.from("89504e470d0a1a0a02", "hex")], ["project.godot", "x"], ["game/hero_body.gd", "new"]]) { fs.mkdirSync(path.dirname(path.join(game, f)), { recursive: true }); fs.writeFileSync(path.join(game, f), text); }
  fs.utimesSync(path.join(game, "comet/big.png"), old, old);
  ctx.change((s) => { s.idea = { ...IDEA }; s.step = "hero"; s.opened.hero = new Date(Date.now() - 120000).toISOString(); });
  assert.match(hand.run({ by: "b", files: ["comet/big.png", "shots/hero.png"] }, ctx), /^Kept 2/);
});
