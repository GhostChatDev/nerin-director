// Right and normal things that the Director used to refuse or call old, and clear faults that it let pass.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { buildProblems } from "../lib/build.mjs";
import { weak } from "../lib/cut.mjs";
import { checkPage, licenceFiles, starter } from "../lib/page.mjs";
import { sizeOf } from "../lib/picture.mjs";
import { proofProblem } from "../lib/records.mjs";
import { inside } from "../lib/paths.mjs";
import { stepList } from "../lib/steps.mjs";
import { verdict } from "../phone.mjs";
import check from "../tools/check_plan.mjs";
import hand from "../tools/hand_in.mjs";
import next from "../tools/next_step.mjs";
import numbers from "../tools/player_numbers.mjs";
import mark from "../tools/save_mark.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const GREEN = "All green: 3, 41 checks, 2 s";
const git = (ctx, ...a) => execFileSync("git", ["-C", ctx.game, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { stdio: "pipe" });
const planned = (t, more) => { const ctx = ctxFor(tmpGame(t)); start.run({ ...IDEA, ...PLAN, ...more }, ctx); return ctx; };
// At the step `id` of a game, everything before it done.
function at(t, id) {
  const ctx = atGrayboxes(t);
  ctx.change((s) => { for (const r of stepList(s)) { if (r.id === id) break; s.done.push({ id: r.id, at: ctx.now() }); } });
  next.run({}, ctx);
  return ctx;
}

// ---- is the proof of the game as it is now? ----

function repo(t) {
  const ctx = atGrayboxes(t);
  git(ctx, "init", "-q");
  put(ctx, "godot/project.godot", "[application]");
  put(ctx, "godot/game/main.gd", "extends Node");
  git(ctx, "add", "godot"); git(ctx, "commit", "-qm", "start");
  return ctx;
}
const handed = (ctx) => hand.run({ files: [put(ctx, "films/move.gif")], test_output: GREEN, by: "b" }, ctx);
const stale = (ctx) => proofProblem(ctx, ctx.read().proof.at(-1));

test("committing the very same game after hand_in does not make the proof old", (t) => {
  const ctx = repo(t);
  put(ctx, "godot/game/main.gd", "extends Node # better");
  handed(ctx);
  assert.equal(stale(ctx), null);
  git(ctx, "add", "-A"); git(ctx, "commit", "-qm", "all of it, with the film");
  assert.equal(stale(ctx), null);
  put(ctx, "godot/game/main.gd", "extends Node # other");
  assert.match(stale(ctx), /since/);
  git(ctx, "commit", "-qam", "changed");
  assert.match(stale(ctx), /new commit/);
  put(ctx, "godot/game/main.gd", "extends Node # better");
  git(ctx, "commit", "-qam", "and back");
  assert.equal(stale(ctx), null, "it is the game of the proof again");
});

test("what lies beside the Godot project is not the game: notes, a cover, a new design, a trailer", (t) => {
  const ctx = repo(t);
  handed(ctx);
  for (const f of ["README.md", "store/cover.png", "comet/gem.png", "store/trailer-sheet.jpg", "godot/README.md", "godot/Thumbs.db", "godot/game/main.gd~", "godot/art/hero.blend1"]) put(ctx, f, "new");
  assert.equal(stale(ctx), null);
  git(ctx, "add", "-A"); git(ctx, "commit", "-qm", "notes");
  assert.equal(stale(ctx), null);
  fs.symlinkSync("../shared", ctx.path("godot/shared"));
  put(ctx, "shared/hero.png", "one"); git(ctx, "add", "-A"); git(ctx, "commit", "-qm", "a linked folder");
  handed(ctx);
  put(ctx, "shared/hero.png", "two");
  assert.match(stale(ctx), /changed since/, "a folder linked into the project is the game");
  git(ctx, "checkout", "-q", "shared");
  assert.equal(stale(ctx), null);
  put(ctx, "godot/art/hero.png", "new art");
  assert.match(stale(ctx), /changed since/, "new art is a changed game");
});

// ---- handing in ----

test("a photo of an iPhone is a picture, and its date may be older than the step", (t) => {
  const ctx = at(t, "phone");
  const photo = put(ctx, "phone/IMG_0001.HEIC");
  fs.writeFileSync(ctx.path(photo), Buffer.concat([Buffer.from("00000024", "hex"), Buffer.from("ftypheic")]));
  const old = new Date(Date.now() - 3 * 3600_000);
  fs.utimesSync(ctx.path(photo), old, old);
  assert.match(hand.run({ files: [photo], by: "b" }, ctx), /older than this step/, "it is said, not refused");
  assert.equal(ctx.read().proof.at(-1).files[0].type, "picture");
});

test("names with an apostrophe, a comma or a plus are fine; ways out and commands are not", (t) => {
  const root = tmpGame(t);
  for (const ok of ["shots/Ilka's room.png", "a, b.png", "hero+foe.png", "Tom & Ada.png", "über #2.png"]) assert.ok(inside(root, ok));
  for (const no of ["../x", "/etc/x", "a/../../x", "a\nb", "a`b`", "$(x)", "a;b", "a|b", "a\\b", 'a"b', "a<b", "a*b", "a:b"]) assert.throws(() => inside(root, no), /do not take this path/, no);
});

test("a test run that says FAILED did not pass", (t) => {
  const ctx = atGrayboxes(t);
  assert.match(hand.run({ test_output: `${GREEN}\nFAILED tests/test_jump.gd`, by: "b" }, ctx), /shows a fail/);
});

test("the robot's test run is read as Windows writes it, and a very long one does not stop next_step", (t) => {
  const ctx = at(t, "robot-test");
  ctx.change((s) => { s.robot = "godot/tests/test_every_room.gd"; });
  const text = `${GREEN}\nok   tests\\test_every_room.gd  8 checks, 3 s\n`;
  put(ctx, "director/robot.txt"); fs.writeFileSync(ctx.path("director/robot.txt"), Buffer.from(`\ufeff${text}`, "utf16le"));
  hand.run({ files: ["director/robot.txt"], by: "b" }, ctx);
  assert.match(next.run({}, ctx), /\[id phone\]/);
  const long = at(t, "robot-test");
  long.change((s) => { s.robot = "godot/tests/test_every_room.gd"; });
  hand.run({ files: [put(long, "director/long.txt", `${GREEN}\n${"ok   a line\n".repeat(120_000)}`)], by: "b" }, long);
  assert.match(next.run({}, long), /tests\/test_every_room\.gd/);
});

test("a judge whose name only begins like the builder's may judge; the builder may not, however it is written", (t) => {
  const go = (by, judge) => {
    const ctx = atGrayboxes(t);
    hand.run({ files: [put(ctx, "films/a.gif")], test_output: GREEN, by }, ctx);
    return () => mark.run({ judge, marks: { weight: 8, hits: 8 } }, ctx);
  };
  assert.doesNotThrow(go("Mari", "Marina"));
  for (const judge of ["mari", "M A R I", "Mari (second try)", "judge mari", "Mari2"]) assert.throws(go("Mari", judge), /may not mark/, judge);
});

test("proof with nothing to see gets no marks, and the reason is said right", (t) => {
  const ctx = atGrayboxes(t);
  hand.run({ test_output: GREEN, by: "b" }, ctx);
  assert.throws(() => mark.run({ judge: "other", marks: { weight: 8, hits: 8 } }, ctx), /no picture or film/);
});

// ---- the plan ----

test("ordinary names are asked about, names of other games are refused, also with an accent", (t) => {
  for (const hero of ["Steve, a baker", "a boy called Luigi", "a sonic bat", "Kirby Jones"]) {
    const said = check.run({}, planned(t, { hero }));
    assert.match(said, /^PASS/, hero);
    assert.match(said, /known from another game/, hero);
  }
  for (const hero of ["Super Mario", "Sonic the Hedgehog", "a Pokémon", "Lara Croft"]) assert.match(check.run({}, planned(t, { hero })), /^FAIL[^]*belongs to another game/, hero);
  assert.doesNotMatch(check.run({}, planned(t)), /known from another game/);
});

test("ten minutes are ten minutes, and dots in a feeling are no second sentence", (t) => {
  const rooms = [2.2, 1.1, 3.3, 1.1, 2.3].map((minutes, n) => ({ ...PLAN.rooms[n], minutes }));
  assert.ok(rooms.reduce((n, r) => n + r.minutes, 0) >= 10);
  assert.match(check.run({}, planned(t, { rooms })), /^PASS/);
  for (const feeling of ["calm... then brave", "you vs. the storm"]) assert.match(check.run({}, planned(t, { feeling })), /^PASS/, feeling);
});

test("start_game takes a list written as one line, minutes with a word, and other words for a kind", (t) => {
  const ctx = planned(t, { jobs: "hits, pulls things closer, swings over gaps", foes: "wet crows; rope crabs", rooms: PLAN.rooms.map((r) => ({ ...r, minutes: "2 min" })) });
  assert.match(check.run({}, ctx), /^PASS/);
  assert.equal(ctx.read().idea.jobs.length, 3);
  for (const [kind, as] of [["Endless Runner", "runner"], ["metroidvania", "castle"], ["platformer", "action"], ["run and gun", "run-shoot"], ["fighting", "duel"]]) assert.equal(planned(t, { kind }).read().idea.kind, as);
});

test("start_game asks only for what is empty", (t) => {
  const ctx = ctxFor(tmpGame(t));
  assert.match(start.run({ ...IDEA, ...PLAN, boss: undefined }, ctx), /still empty \(boss\)/);
  assert.match(start.run({ boss: "the bell diver" }, ctx), /Nothing is empty/);
});

// ---- the page ----

const page = (more) => ({ ...starter({ title: "Lamp Road" }, "build"), line: "Pull the lamps of a windy town back to their hooks.", about: "a".repeat(130), controls: { keys: "arrows walk, Z jump", touch: "round buttons" }, credits: ["A maker"], ...more });
const say = (t, more, name) => checkPage(ctxFor(tmpGame(t)), page(more), null).lines.filter((l) => l.name === name);

test("a title in any script is a title, three dots are a style, and a refusal says why", (t) => {
  for (const title of ["Лампа", "灯の道", "طريق", "1984"]) assert.equal(say(t, { title }, "title")[0].ok, true, title);
  assert.equal(say(t, { line: "The lamps went out, and somebody has to walk..." }, "one line")[0].ok, true);
  assert.equal(say(t, { title: "Todo sobre la luna" }, "title")[0].ok, true);
  for (const title of ["TODO", "???", "lorem ipsum"]) assert.match(say(t, { title }, "title")[0].say, /placeholder|name \(title\)/, title);
});

test("beating your own best and going into the next room are no claims", (t) => {
  for (const line of ["Run on, and beat your best time on the roofs.", "Each lamp opens the next room of the windy town."]) assert.deepEqual(say(t, { line }, "honest"), [], line);
  for (const line of ["This is the best game about lamps in a windy town.", "The ultimate game about lamps in a windy town."]) assert.equal(say(t, { line }, "honest").length, 1, line);
  const shot = { film: "a", from: 0, beats: 4, kind: "special" };
  assert.ok(!weak({ bpm: 120, fps: 30, shots: [{ ...shot, words: "beat your best" }], end: { title: "x", beats: 8 } }).some((w) => /claim/.test(w)));
});

test("a game only for thumbs needs no keys; 'none' in the age list is a no", (t) => {
  assert.equal(say(t, { controls: { keys: "", touch: "tap to jump, hold to fly" } }, "controls")[0].ok, "look");
  assert.equal(say(t, { controls: { keys: "", touch: "" } }, "controls")[0].ok, false);
  const age = Object.fromEntries(Object.keys(page().age).map((k, i) => [k, ["no", "none", "never", "Nothing like that", "nein"][i % 5]]));
  assert.match(say(t, { age }, "age")[0].say, /In it: nothing of the list/);
});

test("licence files are found by their kind, and a script called notice.gd is none", (t) => {
  const ctx = ctxFor(tmpGame(t));
  for (const f of ["a/LICENSE_FONT.txt", "b/OFL.txt", "c/LICENSE", "d/notice.gd", "d/notice_board.png", "e/copying-robot.tscn"]) put(ctx, f);
  assert.deepEqual(licenceFiles(ctx.game), ["a/LICENSE_FONT.txt", "b/OFL.txt", "c/LICENSE"]);
});

test("a tall picture counts by its long side; a JPG with filling bytes is read", (t) => {
  const ctx = ctxFor(tmpGame(t)), png = (w, h) => { const b = Buffer.alloc(24); b.writeUInt32BE(13, 8); b.write("IHDR", 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); Buffer.from("89504e470d0a1a0a", "hex").copy(b); return Buffer.concat([b, Buffer.alloc(8)]); };
  fs.writeFileSync(ctx.path("tall.png"), png(540, 960)); fs.writeFileSync(ctx.path("small.png"), png(320, 480));
  const got = checkPage(ctx, page({ pictures: ["tall.png", "small.png"] }), null).lines.filter((l) => /^picture \d/.test(l.name)).map((l) => l.ok);
  assert.deepEqual(got, [true, false]);
  fs.writeFileSync(ctx.path("a.jpg"), Buffer.from(`ffd8ffffffe00004aaaaffffc0001108${"0258"}${"0320"}0300000000000000`, "hex"));
  assert.deepEqual(sizeOf(ctx.path("a.jpg")), { wide: 800, high: 600 });
});

test("a build: what stands in a comment is not asked for, a pack of another name is right, a broken % is no crash", (t) => {
  const dir = tmpGame(t), w = (name, body = "x") => fs.writeFileSync(path.join(dir, name), body);
  for (const f of ["index.js", "index.wasm", "game.pck"]) w(f);
  w("index.html", '<!-- <script src="old.js"></script> --><script src="index.js"></script><script>const c={"executable":"index","mainPack":"game.pck"}</script>');
  assert.deepEqual(buildProblems(dir), []);
  w("index.html", '<img src="100%.png">');
  assert.match(buildProblems(dir).join(), /100%\.png/);
});

test("the phone check: a dark start that lights up is not empty, a game that goes dark for good is", () => {
  const view = { view: "wide", seconds: 1, errors: [], changed: true };
  assert.equal(verdict([{ ...view, colours: 40 }]).ok, true);
  assert.equal(verdict([{ ...view, colours: 1 }]).ok, false);
});

// ---- the players ----

test("a play log saved on Windows loses no line", (t) => {
  const ctx = atGrayboxes(t);
  const text = ["enter", "end"].map((event, n) => JSON.stringify({ run: "a", room: "room1", event, seconds: n * 60 })).join("\r\n");
  for (const [name, data] of [["bom.jsonl", Buffer.from(`\ufeff${text}`)], ["wide.jsonl", Buffer.from(`\ufeff${text.replaceAll('"a"', '"b"')}`, "utf16le")]]) { put(ctx, name); fs.writeFileSync(ctx.path(name), data); }
  const said = numbers.run({ files: ["bom.jsonl", "wide.jsonl"] }, ctx);
  assert.match(said, /2 of 2 runs reached the end/);
  assert.doesNotMatch(said, /could not read/);
});
