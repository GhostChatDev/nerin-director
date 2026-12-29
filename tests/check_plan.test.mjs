import assert from "node:assert/strict";
import { test } from "node:test";
import check from "../tools/check_plan.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, tmpGame } from "./helpers.mjs";

const planned = (t, over = {}) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN, ...over }, ctx);
  return ctx;
};
const fails = (t, over, words) => {
  const ctx = planned(t, over);
  const out = check.run({}, ctx);
  assert.match(out, /^FAIL/);
  assert.match(out, words);
  assert.equal(ctx.read().plan, null);
};

test("PASS for a whole plan, and it is remembered", (t) => {
  const ctx = planned(t);
  assert.match(check.run({}, ctx), /^PASS/);
  assert.equal(ctx.read().plan.rooms, 5);
});
test("no plan yet", (t) => assert.match(check.run({}, ctxFor(tmpGame(t))), /^FAIL[\s\S]*start_game/));
test("feeling must be one short line", (t) => fails(t, { feeling: "It should feel calm. Then it gets fast and scary and there is a lot more to it than that, so much more." }, /one short line/));
test("the tool does several jobs", (t) => fails(t, { jobs: ["hits"] }, /at least 3 jobs/));
test("each room has its own trick", (t) => {
  fails(t, { rooms: PLAN.rooms.map((r) => ({ ...r, trick: "jump" })) }, /same trick/);
  fails(t, { rooms: PLAN.rooms.map((r, i) => (i === 2 ? { ...r, trick: "" } : r)) }, /Room 3 has no trick/);
});
test("first game at most 10 minutes", (t) => fails(t, { rooms: PLAN.rooms.map((r) => ({ ...r, minutes: 3 })) }, /15 minutes/));
test("a room without minutes", (t) => fails(t, { rooms: PLAN.rooms.map((r) => ({ ...r, minutes: undefined })) }, /no minutes/));
test("foes, boss and ending", (t) => {
  fails(t, { foes: ["crow"] }, /at least 2 kinds of foe/);
  fails(t, { boss: "" }, /no boss/i);
  fails(t, { ending: "" }, /how it ends/i);
});
test("own names", (t) => fails(t, { hero: "Mario" }, /own name/));
