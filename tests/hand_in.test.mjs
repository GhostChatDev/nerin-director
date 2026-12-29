import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { sha256 } from "../lib/records.mjs";
import hand from "../tools/hand_in.mjs";
import next from "../tools/next_step.mjs";
import { ctxFor, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

test("stores files with their SHA-256, the step, the builder and the commit", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "proof/move.gif", "abc");
  const out = hand.run({ files: ["proof/move.gif"], by: "builder one" }, ctx);
  const [p] = ctx.read().proof;
  assert.equal(p.step, "grayboxes");
  assert.equal(p.by, "builder one");
  assert.equal(p.commit, ctx.commit());
  assert.equal(p.failed, false);
  assert.deepEqual(p.files, [{ path: "proof/move.gif", type: "film", bytes: 9, sha256: sha256(fs.readFileSync(path.join(ctx.game, "proof/move.gif"))) }]);
  assert.match(out, /judge/);
});

test("refuses without an open step, without files or without a name", (t) => {
  const bare = ctxFor(tmpGame(t));
  put(bare, "a.gif");
  assert.throws(() => hand.run({ files: ["a.gif"], by: "b" }, bare), /next_step/);
  const ctx = atGrayboxes(t);
  put(ctx, "a.gif");
  for (const args of [{ by: "b" }, { files: [], by: "b" }, { files: [3], by: "b" }, { files: ["a.gif"] }, { files: ["a.gif"], by: "  " }]) assert.throws(() => hand.run(args, ctx));
  assert.equal(ctx.read().proof.length, 0);
});

test("refuses files that are missing, empty, old, outside, of no known kind or not what they say", (t) => {
  const ctx = atGrayboxes(t);
  const no = (rel, why) => assert.throws(() => hand.run({ files: [rel], by: "b" }, ctx), why);
  no("gone.gif", /no file/);
  fs.writeFileSync(path.join(ctx.game, "empty.gif"), "");
  no("empty.gif", /empty/);
  put(ctx, "old.gif");
  const past = new Date(Date.now() - 60_000);
  fs.utimesSync(path.join(ctx.game, "old.gif"), past, past);
  no("old.gif", /older than/);
  no("../x.gif", /do not take this path/);
  no("/etc/hostname", /do not take this path/);
  put(ctx, "thing.exe");
  no("thing.exe", /picture, film, test/);
  fs.writeFileSync(path.join(ctx.game, "fake.png"), "just words");
  no("fake.png", /not really/);
  put(ctx, "director/notes.txt", "ok");
  no("director/GAME.md", /Director's own/);
  put(ctx, "good.gif");
  assert.throws(() => hand.run({ files: ["good.gif", "gone.gif"], by: "b" }, ctx), /no file/);
  assert.equal(ctx.read().proof.length, 0, "all or nothing");
});

test("a test output with a fail or with zero checks is marked failed", (t) => {
  const ctx = atGrayboxes(t);
  const run = (text) => { put(ctx, "out.txt", text); hand.run({ files: ["out.txt"], by: "b" }, ctx); return ctx.read().proof.at(-1).failed; };
  for (const bad of ["ok 1\nnot ok 2 - jump", "PASS: a\nFAIL: the jump\n", "# tests 3\n# fail 1", "RESULT: FAIL", "# tests 0\n# fail 0"]) assert.equal(run(bad), true, bad);
  assert.equal(run("PASS: failing is not possible\n# tests 3\n# fail 0\nRESULT: PASS"), false);
  assert.match(hand.run({ files: [put(ctx, "out.txt", "FAIL: x")], by: "b" }, ctx), /shows a fail/);
  assert.match(next.run({}, ctx), /no longer counts/);
});
