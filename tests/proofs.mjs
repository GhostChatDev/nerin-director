// Small real-looking proof files for the tests of hand_in, judge, save_mark, person_says and show_board.
import fs from "node:fs";
import path from "node:path";
import check from "../tools/check_plan.mjs";
import next from "../tools/next_step.mjs";
import say from "../tools/person_says.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, tmpGame } from "./helpers.mjs";

export const HEADS = { png: "89504e470d0a1a0a", jpg: "ffd8ffe0", gif: "474946383961" };
export function put(ctx, rel, body = "x") {
  const file = path.join(ctx.game, rel);
  const head = HEADS[rel.split(".").pop()];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, head ? Buffer.concat([Buffer.from(head, "hex"), Buffer.from(body)]) : body);
  return rel;
}
export const said = (ctx, words, kind) => say.run({ words, kind }, ctx);
// A game with a passed plan the person said yes to, at the step "grayboxes".
export function atGrayboxes(t) {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN }, ctx);
  next.run({}, ctx);
  check.run({}, ctx);
  next.run({}, ctx);
  said(ctx, "yes, build that", "yes");
  next.run({}, ctx);
  ctx.change((s) => { s.says = []; }); // the yes did its work; the tests count their own words
  return ctx;
}
