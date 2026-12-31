// What the records say: proof, marks, the person's words. Code only, no one's word for it.
import { createHash } from "node:crypto";
import fs from "node:fs";

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");

// The marks. feeling is asked of a runner. The judge tool and save_mark use these names.
export const MARKS = {
  hero: "the hero is clear", weight: "movement has weight", hits: "hits are felt",
  place: "the place is beautiful", fair: "it is fair", own: "it is its own idea",
  feeling: "it has the feeling",
};
export const PASS_MARK = 7;

const TYPES = { picture: ["png", "jpg", "jpeg", "webp", "heic"], film: ["gif", "mp4", "m4v", "webm", "mov", "ogv", "avi"], test: ["txt", "log", "md", "xml", "json"], data: ["jsonl"] };
// film.png is the frame sheet Remi Studio makes of a move: every step of it is one cell. A long fight takes more than one: film-1.png, film-2.png.
export const SHEET = /(^|\/)film(-\d{1,2})?\.png$/i;
export const fileType = (rel) => SHEET.test(String(rel)) ? "film" : Object.keys(TYPES).find((t) => TYPES[t].includes(String(rel).split(".").pop().toLowerCase())) || null;

export const latestProof = (state, step) => state.proof.findLast((p) => p.step === step) || null;
export const proofKey = (proof) => sha256(JSON.stringify([proof.at, proof.commit, proof.files.map((f) => [f.path, f.sha256])]));

// null when the proof still counts, else why not.
export function proofProblem(ctx, proof) {
  if (proof.failed) return "the test output shows a fail";
  const now = ctx.commit();
  if (proof.commit !== now && !ctx.sameGame(proof.commit)) {
    const committed = (c) => String(c ?? "").split("~")[0], what = ctx.changedSince?.(proof.commit) ?? [];
    const which = what.length ? `: ${what[0]}${what.length > 1 ? ` and ${what.length - 1} more` : ""}` : "";
    return committed(proof.commit) === committed(now) ? `the game's files were changed since (not committed)${which}` : `the game has a new commit since, and it is another game${which}`;
  }
  for (const f of proof.files) {
    let data = null;
    try { data = fs.readFileSync(ctx.path(f.path)); } catch { /* gone */ }
    if (!data) return `${f.path} is gone`;
    if (sha256(data) !== f.sha256) return `${f.path} was changed`;
  }
  return null;
}

export const markFor = (state, step, proof) => (proof ? state.marks.findLast((m) => m.step === step && m.proof === proofKey(proof)) || null : null);

// The weakest of the asked marks: { name, value }, or null when one of them is not given.
export function weakest(mark, asked) {
  if (!mark || !asked.every((k) => Number.isFinite(mark.marks[k]))) return null;
  return asked.map((name) => ({ name, value: mark.marks[name] })).sort((a, b) => a.value - b.value)[0];
}

// The person's last yes or no about a step counts, and only if said after what it is about.
export function saidYes(state, step, after = "") {
  const last = state.says.findLast((s) => s.about === step && (s.kind === "yes" || s.kind === "no"));
  return last?.kind === "yes" && last.at >= after;
}

export const openComplaint = (state) => state.says.find((s) => s.kind === "complaint" && !s.closed) || null;
