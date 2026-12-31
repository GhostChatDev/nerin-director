// Films are big. Of all the tries of a step the first and the newest film stay on the disk; the records keep the
// fingerprint and the marks of every one. Only copies that hand_in made itself are ever taken away.
import fs from "node:fs";
import path from "node:path";
import { writeIfOurs } from "./own.mjs";

const IGNORE = `# Written by Nerin Director. Films and pictures handed in are big, and git would keep every one for ever.
# They stay on this disk. Everything written (the plan, the marks, your words) goes into git.
# The board holds pictures too: show_board makes it again at any time.
/proof/*/
/judge-view/
/page/
/go.mjs
/film.json
/shown.txt
/board.html
`;
export const keepOut = (ctx, state) => writeIfOurs(ctx, state, "director/.gitignore", IGNORE);

// hand_in names the folder of a copy by the step and the time. A folder with any other name is somebody's own.
const made = (step, f) => new RegExp(`^director/proof/${step}-\\d{4}-\\d\\d-\\d\\dT[\\d-]+Z-\\d+/[^/]+$`).test(f.path);

export function dropOld(ctx, state, step) {
  const mine = state.proof.filter((p) => p.step === step);
  const kept = new Set([mine[0], mine.at(-1), ...state.proof.filter((p) => p.step !== step)].flatMap((p) => p.files.map((f) => f.path)));
  for (const f of mine.slice(1, -1).flatMap((p) => p.files)) {
    if (kept.has(f.path) || !made(step, f)) continue;
    const file = ctx.path(f.path);
    fs.rmSync(file, { force: true });
    try { fs.rmdirSync(path.dirname(file)); } catch { /* something else is in it, or it is gone */ }
  }
}

// The judge's copies of a step: wrong after new proof, needless after the step is done.
export function forget(ctx, step) {
  const old = "director/judge-view";
  let names = [];
  try { names = fs.readdirSync(ctx.path(old)); } catch { /* never judged */ }
  for (const name of names) {
    if (name.startsWith(`${step}-`) && /^(picture|film)-\d+\.\w+$/.test(name.slice(step.length + 1))) fs.rmSync(ctx.path(`${old}/${name}`), { force: true });
  }
}
