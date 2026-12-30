// Proof that stays true: filming again, handing in a game file, git folders and linked folders inside the game.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { proofProblem } from "../lib/records.mjs";
import hand from "../tools/hand_in.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const GREEN = "All green: 3, 41 checks, 2 s\nok   3 others";
const HOW = ["git", "own git", "no git"];
const last = (ctx) => ctx.read().proof.at(-1);
const problem = (ctx) => proofProblem(ctx, last(ctx));
const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "pipe" });

// A game with a small Godot project, committed or without git.
function game(t, how) {
  const ctx = atGrayboxes(t);
  put(ctx, "godot/project.godot", "config_version=5\n");
  put(ctx, "godot/hero.gd", "extends Node\n");
  put(ctx, "godot/.gitignore", ".godot/\nshots/*\n");
  if (how !== "no git") {
    const dir = how === "own git" ? path.join(ctx.game, "godot") : ctx.game;
    git(dir, "init", "-q");
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "start");
  }
  return ctx;
}

for (const how of HOW) {
  test(`a move filmed again to the same file changes nothing (${how})`, (t) => {
    const ctx = game(t, how);
    // The adventure starter: shots/ is hidden from git, and game op=strip writes no .gdignore there.
    hand.run({ files: [put(ctx, "godot/shots/film.png", "first"), put(ctx, "godot/shots/move.mp4", "0000ftypmovie")], test_output: GREEN, by: "b" }, ctx);
    assert.ok(last(ctx).files.slice(0, 2).every((f) => f.path.startsWith("director/proof/")));
    put(ctx, "godot/shots/room.png", "a shot");
    const before = ctx.commit();
    put(ctx, "godot/shots/room.png", "shot again");
    put(ctx, "godot/shots/film.png", "second");
    put(ctx, "godot/shots/move.mp4", "0000ftypagain");
    assert.equal(ctx.commit(), before);
    assert.equal(problem(ctx), null);
  });

  test(`handing in a game file that was already new does not change the game's id (${how})`, (t) => {
    const ctx = game(t, how);
    const files = [put(ctx, "godot/art/hero.png", "sheet"), put(ctx, "godot/game/red.json", "not ok 1")];
    const before = ctx.commit();
    hand.run({ files, test_output: GREEN, by: "b" }, ctx);
    assert.equal(ctx.commit(), before);
    assert.equal(last(ctx).commit, before);
  });
}

for (const how of ["git", "own git"]) {
  test(`a change inside a git folder of its own in the game is seen (${how})`, (t) => {
    const ctx = game(t, how);
    put(ctx, "godot/addons/x/a.gd", "1");
    const dir = path.join(ctx.game, "godot/addons/x");
    git(dir, "init", "-q");
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "addon");
    const before = ctx.commit();
    put(ctx, "godot/addons/x/a.gd", "2");
    assert.notEqual(ctx.commit(), before, "not committed");
    git(dir, "commit", "-qam", "two");
    assert.notEqual(ctx.commit(), before, "committed in that folder");
    put(ctx, "godot/addons/x/a.gd", "1");
    assert.equal(ctx.commit(), before, "put back");
  });
}

test("without git a change behind a linked folder is seen", { skip: process.platform === "win32" }, (t) => {
  const ctx = game(t, "no git");
  put(ctx, "shared/a.gd", "1");
  fs.symlinkSync("../shared", path.join(ctx.game, "godot/shared"));
  fs.symlinkSync("..", path.join(ctx.game, "godot/shared/round")); // a link that goes round in a circle
  const before = ctx.commit();
  put(ctx, "shared/a.gd", "2");
  assert.notEqual(ctx.commit(), before);
});
