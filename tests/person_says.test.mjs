import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import next from "../tools/next_step.mjs";
import say from "../tools/person_says.mjs";
import { atGrayboxes } from "./proofs.mjs";

const log = (ctx) => fs.readFileSync(path.join(ctx.game, "director/PERSON.md"), "utf8");

test("keeps the words as they were said, newest on top, with the date", (t) => {
  const ctx = atGrayboxes(t);
  say.run({ words: "  teh jump is Weird!!\n# really  ", kind: "note" }, ctx);
  say.run({ words: "second words", kind: "note" }, ctx);
  assert.equal(ctx.read().says[0].words, "  teh jump is Weird!!\n# really  ");
  assert.equal(ctx.read().says[0].about, "grayboxes");
  const text = log(ctx);
  assert.ok(text.indexOf("second words") < text.indexOf("teh jump is Weird!!"));
  assert.match(text, /^> # really/m);
  assert.ok(text.includes(new Date().toISOString().slice(0, 10)));
});

test("refuses empty, too long, an unknown kind or an unknown step", (t) => {
  const ctx = atGrayboxes(t);
  for (const args of [{}, { words: "  ", kind: "yes" }, { words: "x", kind: "maybe" }, { words: "x".repeat(5000), kind: "note" }, { words: "x", kind: "yes", about: "nowhere" }]) assert.throws(() => say.run(args, ctx));
  assert.equal(ctx.read().says.length, 0);
});

test("a complaint becomes the next step", (t) => {
  const ctx = atGrayboxes(t);
  assert.match(say.run({ words: "it lags", kind: "complaint" }, ctx), /next_step/);
  assert.match(next.run({}, ctx), /\[id fix-1\]/);
});

test("warns the AI never to write a yes, and says when a yes counts for nothing yet", (t) => {
  assert.match(say.description, /never write a yes/i);
  const out = say.run({ words: "yes", kind: "yes" }, atGrayboxes(t));
  assert.match(out, /never write a yes/i);
  assert.match(out, /nothing handed in/);
});

test("a person's own text in PERSON.md is never replaced", (t) => {
  const ctx = atGrayboxes(t);
  say.run({ words: "one", kind: "note" }, ctx);
  fs.appendFileSync(path.join(ctx.game, "director/PERSON.md"), "my own line\n");
  const out = say.run({ words: "two", kind: "note" }, ctx);
  assert.match(out, /kept your/);
  assert.match(log(ctx), /my own line/);
  assert.equal(ctx.read().says.length, 2);
});
