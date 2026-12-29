import assert from "node:assert/strict";
import { test } from "node:test";
import { MARKS } from "../lib/records.mjs";
import hand from "../tools/hand_in.mjs";
import judge from "../tools/judge.mjs";
import next from "../tools/next_step.mjs";
import say from "../tools/person_says.mjs";
import { IDEA } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

test("refuses without proof or with proof that no longer counts", (t) => {
  const ctx = atGrayboxes(t);
  assert.throws(() => judge.run({}, ctx), /hand_in/);
  hand.run({ files: [put(ctx, "a.gif")], by: "b" }, ctx);
  put(ctx, "a.gif", "other");
  assert.throws(() => judge.run({}, ctx), /changed/);
});

test("gives pictures, the feeling and the questions, never the builder's or the person's words", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "proof/a.gif"); put(ctx, "proof/shot.png"); put(ctx, "proof/out.txt", "PASS: secretword\nRESULT: PASS");
  hand.run({ files: ["proof/a.gif", "proof/shot.png", "proof/out.txt"], by: "Bilder Bob" }, ctx);
  say.run({ words: "I love it already", kind: "note" }, ctx);
  const out = judge.run({}, ctx);
  assert.ok(out.includes("director/judge-view/grayboxes-film-1.gif") && out.includes("director/judge-view/grayboxes-picture-1.png"));
  assert.ok(out.includes(IDEA.feeling));
  assert.ok(out.includes(`weight: ${MARKS.weight}`) && out.includes(`hits: ${MARKS.hits}`));
  assert.ok(!out.includes(`own: ${MARKS.own}`), "only this step's marks");
  for (const secret of ["Bilder Bob", "secretword", "out.txt", "proof/a.gif", "I love it", "Gray boxes"]) assert.ok(!out.includes(secret), secret);
  assert.match(out, /did not build/);
  assert.match(out, /cannot know who/);
  assert.match(out, /save_mark/);
});

test("says when a step has no marks", (t) => {
  const ctx = atGrayboxes(t);
  say.run({ words: "the jump sticks", kind: "complaint" }, ctx);
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif")], by: "b" }, ctx);
  assert.match(judge.run({}, ctx), /no marks/);
});
