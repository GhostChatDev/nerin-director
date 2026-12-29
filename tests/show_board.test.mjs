import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import board from "../tools/show_board.mjs";
import hand from "../tools/hand_in.mjs";
import save from "../tools/save_mark.mjs";
import say from "../tools/person_says.mjs";
import { ctxFor, IDEA, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const page = (ctx) => fs.readFileSync(path.join(ctx.game, "director/board.html"), "utf8");

test("works for an empty game", (t) => {
  const ctx = ctxFor(tmpGame(t));
  const out = board.run({}, ctx);
  assert.match(out, /director\/board\.html/);
  assert.match(page(ctx), /Answer the questions about your idea/);
});

test("shows idea, steps, newest pictures, marks and what waits, with nothing from outside", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "p/a.png", "pic"); put(ctx, "p/b.gif", "film");
  hand.run({ files: ["p/a.png", "p/b.gif"], by: "b" }, ctx);
  save.run({ judge: "J", marks: { weight: 8, hits: 6 }, note: "soft" }, ctx);
  const out = board.run({}, ctx);
  const html = page(ctx);
  for (const word of [IDEA.title, IDEA.feeling, IDEA.hero, "Gray boxes", "data:image/png;base64,", "data:image/gif;base64,", "hits are felt", "viewport", "prefers-color-scheme"]) assert.ok(html.includes(word), word);
  assert.doesNotMatch(html, /<script|<link|<iframe|https?:\/\/|@import|url\(/i);
  assert.match(html, /default-src 'none'/);
  assert.match(out, /grayboxes|Gray boxes/);
});

test("asks for a yes only when there is something to say yes to", (t) => {
  const ctx = atGrayboxes(t);
  ctx.change((s) => { s.step = "hero"; s.done.push({ id: "grayboxes", at: ctx.now() }); s.opened.hero = ctx.now(); });
  assert.doesNotMatch(board.run({}, ctx), /A, B, C/);
  hand.run({ files: [put(ctx, "h.png")], by: "b" }, ctx);
  save.run({ judge: "J", marks: { hero: 9, own: 8 } }, ctx);
  assert.match(board.run({}, ctx), /A, B, C or none/);
  say.run({ words: "yes, the second", kind: "yes" }, ctx);
  assert.doesNotMatch(board.run({}, ctx), /A, B, C/);
});

test("an open complaint is the step now, in the list too", (t) => {
  const ctx = atGrayboxes(t);
  say.run({ words: "it lags", kind: "complaint" }, ctx);
  board.run({}, ctx);
  assert.match(page(ctx), /<li class="now">Mend what you complained about/);
  assert.equal(page(ctx).match(/<li class="now">/g).length, 1);
});

test("all text is escaped, and changed pictures are not shown as proof", (t) => {
  const ctx = atGrayboxes(t);
  ctx.change((s) => { s.idea.hero = "<script>alert(1)</script>"; });
  hand.run({ files: [put(ctx, "a.png", "one")], by: "b" }, ctx);
  say.run({ words: "<img src=x onerror=1>", kind: "note" }, ctx);
  board.run({}, ctx);
  assert.doesNotMatch(page(ctx), /<script|<img src=x/);
  put(ctx, "a.png", "two");
  board.run({}, ctx);
  assert.doesNotMatch(page(ctx), /data:image/);
});

test("a board a person changed is kept", (t) => {
  const ctx = atGrayboxes(t);
  board.run({}, ctx);
  fs.writeFileSync(path.join(ctx.game, "director/board.html"), "mine");
  assert.match(board.run({}, ctx), /kept your/);
  assert.equal(page(ctx), "mine");
});
