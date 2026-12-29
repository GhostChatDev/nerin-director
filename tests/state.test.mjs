import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ctxFor, tmpGame } from "./helpers.mjs";

test("state has a version and is written whole", (t) => {
  const ctx = ctxFor(tmpGame(t));
  ctx.change((s) => { s.says.push({ words: "hi" }); });
  const saved = JSON.parse(ctx.readText("director/state.json"));
  assert.equal(saved.version, 1);
  assert.equal(saved.says[0].words, "hi");
  assert.deepEqual(fs.readdirSync(path.join(ctx.game, "director")), ["state.json"]);
});

test("a change that fails saves nothing", (t) => {
  const ctx = ctxFor(tmpGame(t));
  assert.throws(() => ctx.change((s) => { s.says.push(1); throw new Error("no"); }));
  assert.equal(ctx.readText("director/state.json"), null);
});

test("a damaged file is kept beside and said, once", (t) => {
  const ctx = ctxFor(tmpGame(t));
  ctx.writeNew("director/state.json", "{broken");
  assert.deepEqual(ctx.read().says, []);
  assert.match(ctx.notices.join(" "), /damaged/);
  const kept = fs.readdirSync(path.join(ctx.game, "director")).filter((f) => f.startsWith("state.damaged"));
  assert.equal(kept.length, 1);
  assert.equal(ctx.readText(`director/${kept[0]}`), "{broken");
});

test("a state from a newer Director is left alone", (t) => {
  const ctx = ctxFor(tmpGame(t));
  ctx.writeNew("director/state.json", '{"version":99}');
  assert.throws(() => ctx.read(), /newer/);
  assert.equal(ctx.readText("director/state.json"), '{"version":99}');
});
