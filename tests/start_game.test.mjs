import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, tmpGame } from "./helpers.mjs";

test("asks at most 3 short questions with choices and writes no plan yet", (t) => {
  const ctx = ctxFor(tmpGame(t));
  const out = start.run({ hero: "a fox" }, ctx);
  const questions = out.split("\n").filter((l) => /^\d\. /.test(l));
  assert.equal(questions.length, 3);
  for (const q of questions) assert.match(q, /Choices:/);
  assert.equal(ctx.readText("director/GAME.md"), null);
  assert.equal(ctx.read().idea.hero, "a fox");
});

test("remembers answers and writes the folder when complete", (t) => {
  const ctx = ctxFor(tmpGame(t));
  const { hero, ...rest } = IDEA;
  start.run({ hero }, ctx);
  start.run(rest, ctx);
  assert.match(ctx.readText("director/GAME.md"), /^Hero: a small lamp keeper$/m);
  assert.match(ctx.readText("director/ROOMS.md"), /\| Room \| What happens \| Its own trick \| Foes \| Minutes \|/);
  assert.equal(ctx.read().idea.feeling, IDEA.feeling);
});

test("an unknown kind or dimension is asked again", (t) => {
  const out = start.run({ ...IDEA, dimension: "4d" }, ctxFor(tmpGame(t)));
  assert.match(out, /2D or 3D/);
});

test("a platformer is kept as an action game", (t) => {
  const ctx = ctxFor(tmpGame(t));
  const out = start.run({ ...IDEA, kind: "Platformer" }, ctx);
  assert.doesNotMatch(out, /Ask the person/);
  assert.equal(ctx.read().idea.kind, "action");
  assert.match(ctx.readText("director/GAME.md"), /^Kind: action$/m);
});

test("fills its own untouched files, never a person's text", (t) => {
  const ctx = ctxFor(tmpGame(t));
  start.run(IDEA, ctx);
  start.run(PLAN, ctx);
  assert.match(ctx.readText("director/GAME.md"), /pulls things closer/);
  assert.match(ctx.readText("director/ROOMS.md"), /\| 5 \| room 5 happens \| trick 5 \|/);
  const mine = ctx.readText("director/GAME.md") + "My own note.\n";
  fs.writeFileSync(path.join(ctx.game, "director/GAME.md"), mine);
  const out = start.run({ hero: "someone else" }, ctx);
  assert.match(out, /kept your director\/GAME.md/);
  assert.equal(ctx.readText("director/GAME.md"), mine);
});

test("a file that was there before is kept", (t) => {
  const ctx = ctxFor(tmpGame(t));
  ctx.writeNew("director/ROOMS.md", "my rooms\n");
  start.run({ ...IDEA, ...PLAN }, ctx);
  assert.equal(ctx.readText("director/ROOMS.md"), "my rooms\n");
});
