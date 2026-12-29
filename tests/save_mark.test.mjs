import assert from "node:assert/strict";
import { test } from "node:test";
import { latestProof, proofKey } from "../lib/records.mjs";
import hand from "../tools/hand_in.mjs";
import next from "../tools/next_step.mjs";
import save from "../tools/save_mark.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const handed = (t, body = "1") => {
  const ctx = atGrayboxes(t);
  hand.run({ files: [put(ctx, "a.gif", body), put(ctx, "out.txt", "All green: 1, 1 check, 0 s")], by: "Builder A" }, ctx);
  return ctx;
};
const GOOD = { weight: 8, hits: 7.5 };

test("stores the mark for exactly this proof and says the weakest", (t) => {
  const ctx = handed(t);
  const out = save.run({ judge: "Judge J", marks: GOOD, note: "lands softly" }, ctx);
  const [m] = ctx.read().marks;
  assert.equal(m.step, "grayboxes");
  assert.equal(m.proof, proofKey(latestProof(ctx.read(), "grayboxes")));
  assert.deepEqual(m.marks, GOOD);
  assert.equal(m.note, "lands softly");
  assert.match(out, /weakest.*hits are felt.*7\.5/i);
  assert.match(out, /cannot know who/);
  assert.match(next.run({}, ctx), /\[id hero\]/);
});

test("the weakest under 7 is said plainly", (t) => {
  assert.match(save.run({ judge: "J", marks: { weight: 10, hits: 6 } }, handed(t)), /under 7/);
});

test("refuses the builder's own name, no name, missing or odd marks", (t) => {
  const ctx = handed(t);
  for (const judge of [undefined, "", "  ", "builder a", "BuilderA "]) assert.throws(() => save.run({ judge, marks: GOOD }, ctx), /name|built/);
  for (const marks of [undefined, {}, { weight: 8 }, { weight: 8, hits: 11 }, { weight: 8, hits: -1 }, { weight: 8, hits: "9" }, { ...GOOD, fun: 9 }]) assert.throws(() => save.run({ judge: "J", marks }, ctx));
  assert.equal(ctx.read().marks.length, 0);
});

test("refuses without proof that counts", (t) => {
  assert.throws(() => save.run({ judge: "J", marks: GOOD }, atGrayboxes(t)), /hand_in/);
  const ctx = handed(t);
  put(ctx, "a.gif", "changed");
  assert.throws(() => save.run({ judge: "J", marks: GOOD }, ctx), /changed/);
});

test("the same files are judged once: no asking again for a better mark", (t) => {
  const ctx = handed(t);
  save.run({ judge: "J", marks: { weight: 5, hits: 5 } }, ctx);
  assert.throws(() => save.run({ judge: "K", marks: GOOD }, ctx), /already/);
  hand.run({ files: ["a.gif"], by: "Builder A" }, ctx);
  assert.throws(() => save.run({ judge: "K", marks: GOOD }, ctx), /already/);
  hand.run({ files: [put(ctx, "a.gif", "2")], by: "Builder A" }, ctx);
  save.run({ judge: "K", marks: GOOD }, ctx);
  assert.equal(ctx.read().marks.length, 2);
});
