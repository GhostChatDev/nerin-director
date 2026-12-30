// Proof that is true: pasted test output, and changes that are not committed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { proofProblem } from "../lib/records.mjs";
import hand from "../tools/hand_in.mjs";
import judge from "../tools/judge.mjs";
import next from "../tools/next_step.mjs";
import numbers from "../tools/player_numbers.mjs";
import save from "../tools/save_mark.mjs";
import { ctxFor, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const GREEN = "All green: 3, 41 checks, 2 s\nok   3 others";
const last = (ctx) => ctx.read().proof.at(-1);
const problem = (ctx) => proofProblem(ctx, last(ctx));
const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "pipe" });

// A game with a small Godot project, committed or without git, and proof handed in for the gray boxes.
function game(t, how) {
  const ctx = atGrayboxes(t);
  put(ctx, "godot/project.godot", "config_version=5\n");
  put(ctx, "godot/hero.gd", "extends Node\n");
  put(ctx, "godot/.gitignore", ".godot/\nshots/*\n");
  put(ctx, "godot/icon.svg.import", "one");
  if (how !== "no git") {
    git(how === "own git" ? path.join(ctx.game, "godot") : ctx.game, "init", "-q");
    const dir = how === "own git" ? path.join(ctx.game, "godot") : ctx.game;
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "start");
  }
  hand.run({ files: [put(ctx, "move.gif", "a film")], test_output: GREEN, by: "builder" }, ctx);
  return ctx;
}
const HOW = ["git", "own git", "no git"];

test("pasted test output is kept under director/proof/ and counts", (t) => {
  const ctx = atGrayboxes(t);
  hand.run({ files: [put(ctx, "move.gif", "film")], test_output: GREEN, by: "b" }, ctx);
  const [film, run] = last(ctx).files;
  assert.equal(film.type, "film");
  assert.equal(run.type, "test");
  assert.match(run.path, /^director\/proof\/grayboxes-[\w-]+\.txt$/);
  assert.equal(ctx.readText(run.path), `${GREEN}\n`);
  assert.equal(last(ctx).failed, false);
  assert.equal(problem(ctx), null);
  assert.match(next.run({}, ctx), /a mark for weight, hits/);
  hand.run({ test_output: GREEN, by: "b" }, ctx);
  assert.notEqual(last(ctx).files[0].path, run.path, "a name of its own each time");
  assert.equal(ctx.readText(run.path), `${GREEN}\n`);
});

test("pasted text with a fail or with zero checks does not count", (t) => {
  const ctx = atGrayboxes(t);
  for (const bad of ["not ok 1", "All green: 3, 0 checks", "RED: 1 of 3", "All green: 3, 9 checks\nFAIL: jump", "it all worked, trust me"]) {
    assert.match(hand.run({ test_output: bad, by: "b" }, ctx), /does not count/, bad);
    assert.equal(last(ctx).failed, true, bad);
  }
});

test("test_output is only text: empty, too long or nothing at all is refused, and nothing is written", (t) => {
  const ctx = atGrayboxes(t);
  for (const args of [{}, { test_output: "  " }, { test_output: 5 }, { test_output: "x".repeat(1_000_001) }, { test_output: GREEN, files: ["gone.gif"] }, { test_output: GREEN, files: "move.gif" }]) {
    assert.throws(() => hand.run({ ...args, by: "b" }, ctx), undefined, JSON.stringify(args).slice(0, 80));
  }
  assert.equal(fs.existsSync(path.join(ctx.game, "director/proof")), false);
  // what is pasted is a test run, never a picture or a film
  hand.run({ test_output: "\x89PNG", by: "b" }, ctx);
  assert.equal(last(ctx).files[0].type, "test");
});

for (const how of HOW) {
  test(`a change that is not committed makes proof and marks stale (${how})`, (t) => {
    const ctx = game(t, how);
    assert.equal(problem(ctx), null);
    put(ctx, "godot/hero.gd", "extends Node\nvar broken\n");
    assert.match(problem(ctx), /changed since/);
    assert.throws(() => judge.run({}, ctx), /no longer counts/);
    assert.throws(() => save.run({ judge: "other", marks: { weight: 9, hits: 9 } }, ctx), /no longer counts/);
    put(ctx, "godot/hero.gd", "extends Node\n");
    assert.equal(problem(ctx), null, "put back, it counts again");
    put(ctx, "godot/foe.gd", "new");
    assert.match(problem(ctx), /changed since/, "a new file");
    fs.rmSync(path.join(ctx.game, "godot/foe.gd"));
    fs.rmSync(path.join(ctx.game, "godot/hero.gd"));
    assert.match(problem(ctx), /changed since/, "a file that is gone");
  });

  test(`what tests, filming, Godot and handing in leave behind changes nothing (${how})`, (t) => {
    const ctx = game(t, how);
    const before = ctx.commit();
    put(ctx, "godot/.godot/imported/x.ctex", "cache");
    put(ctx, "godot/icon.svg.import", "written again by Godot");
    put(ctx, "godot/hero.gd.uid", "uid://abc");
    put(ctx, "godot/words.en.translation", "made by the import");
    put(ctx, "godot/look_film/.gitignore", "*\n");
    put(ctx, "godot/look_film/.gdignore", "");
    put(ctx, "godot/look_film/jump/film.png", "frames");
    put(ctx, "godot/clip.mp4", "a film");
    put(ctx, "godot/check.log", "All green");
    put(ctx, "godot/tools/__pycache__/x.cpython-312.pyc", "c");
    put(ctx, "godot/.DS_Store", "mac");
    put(ctx, "director/judge-view/a.gif", "copy");
    put(ctx, "play.jsonl", "{}");
    const now = new Date(Date.now() + 5000);
    fs.utimesSync(path.join(ctx.game, "godot/hero.gd"), now, now);
    hand.run({ test_output: GREEN, by: "b" }, ctx);
    assert.equal(ctx.commit(), before);
    assert.equal(last(ctx).commit, before);
  });

  test(`a proof file that arrives after the change does not make it stale, a game file does (${how})`, (t) => {
    const ctx = game(t, how);
    put(ctx, "godot/hero.gd", "extends Node\n# better jump\n");
    const before = ctx.commit();
    hand.run({ files: [put(ctx, "godot/proof/room.png", "picture"), put(ctx, "godot/proof/run.txt", GREEN)], by: "b" }, ctx);
    assert.equal(last(ctx).commit, before);
    assert.equal(problem(ctx), null);
    // handed in once, changed later: it is a change like any other
    hand.run({ files: [put(ctx, "godot/sheet.png", "hero one")], by: "b" }, ctx);
    hand.run({ test_output: GREEN, by: "b" }, ctx);
    put(ctx, "godot/sheet.png", "hero two");
    assert.match(problem(ctx), /changed since/);
  });
}

test("without git a folder of the game named director still counts", (t) => {
  const ctx = game(t, "no git");
  put(ctx, "godot/director/waves.gd", "x");
  assert.match(problem(ctx), /changed since/);
});

test("a film from a folder that filming writes over is kept as a copy, so filming again changes nothing", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "godot/project.godot", "config_version=5\n");
  put(ctx, "godot/look_film/.gdignore", "");
  hand.run({ files: [put(ctx, "godot/look_film/jump/film.png", "first"), put(ctx, "proof/move.gif", "gif")], test_output: GREEN, by: "b" }, ctx);
  const [sheet, gif] = last(ctx).files;
  assert.match(sheet.path, /^director\/proof\/grayboxes-[\w-]+\/film\.png$/);
  assert.equal(sheet.type, "film");
  assert.equal(gif.path, "proof/move.gif", "a file in the game keeps its place");
  put(ctx, "godot/look_film/jump/film.png", "filmed again");
  assert.equal(problem(ctx), null);
  assert.match(judge.run({}, ctx), /judge-view/);
  put(ctx, sheet.path, "changed");
  assert.match(problem(ctx), /was changed/);
});

test("a picture from a .gdignore folder that git does not hide counts right after hand_in", (t) => {
  const ctx = game(t, "git");
  put(ctx, "godot/frames/.gdignore", "");
  hand.run({ files: [put(ctx, "godot/frames/one.png", "one")], test_output: GREEN, by: "b" }, ctx);
  assert.equal(problem(ctx), null);
  put(ctx, "godot/frames/two.png", "two");
  assert.equal(problem(ctx), null, "what Godot does not see is not the game");
});

test("a new play log is not a changed game", (t) => {
  const ctx = game(t, "git");
  const log = (name, run) => put(ctx, name, `{"run":"${run}","room":"r1","event":"end","seconds":9}\n`);
  numbers.run({ files: [log("one.jsonl", "a")] }, ctx);
  numbers.run({ files: [log("two.jsonl", "b")] }, ctx);
  const [a, b] = ctx.read().numbers;
  assert.equal(a.commit, b.commit);
});

test("a repository with no commit yet still sees a change", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "godot/project.godot", "config_version=5\n");
  git(ctx.game, "init", "-q");
  git(path.join(ctx.game, "godot"), "init", "-q");
  hand.run({ test_output: GREEN, by: "b" }, ctx);
  put(ctx, "godot/hero.gd", "x");
  assert.match(problem(ctx), /changed since/);
});

test("a game folder that an outer repository ignores still sees a change", (t) => {
  const outer = tmpGame(t), inner = path.join(outer, "games/one");
  put({ game: inner }, "godot/project.godot", "config_version=5\n");
  put({ game: outer }, ".gitignore", "games/\n");
  git(outer, "init", "-q");
  git(outer, "add", "-A");
  git(outer, "commit", "-qm", "start");
  const ctx = ctxFor(inner);
  const before = ctx.commit();
  put(ctx, "godot/hero.gd", "x");
  assert.notEqual(ctx.commit(), before);
});

test("2,000 files are read in under a second", (t) => {
  for (const how of ["git", "no git"]) {
    const ctx = atGrayboxes(t);
    put(ctx, "godot/project.godot", "config_version=5\n");
    for (let n = 0; n < 2000; n++) put(ctx, `godot/art/${n % 40}/${n}.gd`, "x".repeat(2000));
    if (how === "git") {
      git(ctx.game, "init", "-q");
      git(ctx.game, "add", "-A");
      git(ctx.game, "commit", "-qm", "start");
      for (let n = 0; n < 2000; n += 4) put(ctx, `godot/art/${n % 40}/${n}.gd`, "y");
    }
    const start = Date.now();
    assert.ok(ctx.commit());
    assert.ok(Date.now() - start < 1000, `${how}: ${Date.now() - start} ms`);
  }
});
