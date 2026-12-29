// Faults found when the parts were put together.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import hand from "../tools/hand_in.mjs";
import next from "../tools/next_step.mjs";
import save from "../tools/save_mark.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const by = "builder";
const handed = (ctx, ...files) => hand.run({ files, by }, ctx);

test("a red or empty test run of Remi Studio does not count", (t) => {
  const ctx = atGrayboxes(t);
  for (const text of ["RED: 1 of 2, 5 checks, 3 s\nRED  tests/test_jump.gd  0 checks, 1.0 s\n     never said RESULT: PASS", "All green: 0, 0 checks, 1 s"]) {
    handed(ctx, put(ctx, "out.txt", text));
    assert.equal(ctx.read().proof.at(-1).failed, true, text);
  }
  handed(ctx, put(ctx, "out.txt", "All green: 2, 10 checks, 3 s\nok   tests/test_jump.gd  10 checks, 1.0 s"));
  assert.equal(ctx.read().proof.at(-1).failed, false);
});

test("after a low mark, a file made before the mark is not proof of the mend", async (t) => {
  const ctx = atGrayboxes(t);
  handed(ctx, put(ctx, "before.gif", "1"));
  put(ctx, "spare.gif", "made before the mark");
  const past = new Date(Date.now() - 10_000);
  ctx.change((s) => { s.opened.grayboxes = new Date(Date.now() - 60_000).toISOString(); });
  fs.utimesSync(path.join(ctx.game, "spare.gif"), past, past);
  save.run({ judge: "other", marks: { weight: 4, hits: 8 } }, ctx);
  assert.throws(() => handed(ctx, "spare.gif"), /before the low mark/);
  handed(ctx, put(ctx, "after.gif", "2"));
});

test("leaving files out, or a new commit, does not get the same pictures a second mark", (t) => {
  const ctx = atGrayboxes(t);
  handed(ctx, put(ctx, "a.gif", "a"), put(ctx, "b.gif", "b"));
  save.run({ judge: "other", marks: { weight: 5, hits: 5 } }, ctx);
  ctx.change((s) => { s.marks[0].at = new Date(Date.now() - 60_000).toISOString(); });
  handed(ctx, "a.gif");
  assert.throws(() => save.run({ judge: "third", marks: { weight: 9, hits: 9 } }, ctx), /already/);
});

test("committing the Director's own records keeps the proof; a commit of the game does not", (t) => {
  const ctx = atGrayboxes(t);
  const git = (...args) => execFileSync("git", ["-C", ctx.game, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { stdio: "pipe" });
  git("init", "-q");
  put(ctx, "game.gd", "one");
  git("add", "game.gd");
  git("commit", "-qm", "game");
  handed(ctx, put(ctx, "a.gif"), put(ctx, "out.txt", "All green: 1, 1 check, 0 s"));
  save.run({ judge: "other", marks: { weight: 8, hits: 8 } }, ctx);
  git("add", "director");
  git("commit", "-qm", "records");
  assert.match(next.run({}, ctx), /\[id hero\]/);
  handed(ctx, put(ctx, "hero.png"));
  put(ctx, "game.gd", "two");
  git("commit", "-qam", "game again");
  assert.match(next.run({}, ctx), /new commit/);
});
