import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ctxFor, tmpGame } from "./helpers.mjs";

test("refuses paths that leave the game or have odd letters", (t) => {
  const ctx = ctxFor(tmpGame(t));
  for (const bad of ["../x", "a/../../x", "/etc/passwd", "a\\b", "a\nb", "", "a/$(x)", "C:x"]) assert.throws(() => ctx.path(bad), bad);
  assert.equal(ctx.path("shots/Room 1 (phone).png"), path.join(ctx.game, "shots/Room 1 (phone).png"));
});

test("refuses links that lead out, also dangling ones", (t) => {
  const game = tmpGame(t), outside = tmpGame(t);
  fs.symlinkSync(outside, path.join(game, "out"));
  fs.symlinkSync(path.join(outside, "gone"), path.join(game, "dangling"));
  const ctx = ctxFor(game);
  assert.throws(() => ctx.path("out/file.png"), /outside/);
  assert.throws(() => ctx.path("dangling"), /outside/);
  fs.symlinkSync(outside, path.join(game, "director"));
  assert.throws(() => ctx.change(() => {}), /outside/);
  assert.deepEqual(fs.readdirSync(outside), []);
});

test("writeNew keeps what is there; writeOwn stays in director/", (t) => {
  const ctx = ctxFor(tmpGame(t));
  assert.equal(ctx.writeNew("director/a.md", "one"), true);
  assert.equal(ctx.writeNew("director/a.md", "two"), false);
  assert.equal(ctx.readText("director/a.md"), "one");
  assert.throws(() => ctx.writeOwn("main.gd", "x"), /director/);
});
