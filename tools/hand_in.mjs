import fs from "node:fs";
import path from "node:path";
import { line } from "../lib/plan.mjs";
import { fileType, PASS_MARK, sha256, weakest } from "../lib/records.mjs";
import { stepList } from "../lib/steps.mjs";

const OWN = /^director\/(game|rooms|person|lessons|state[^/]*|board)\.(md|json|html)$/i;
const MOST = 200 * 1024 * 1024;
// How a picture or film file starts. A text renamed to .png is not a picture.
const START = {
  png: /^89504e470d0a1a0a/, jpg: /^ffd8ff/, jpeg: /^ffd8ff/, webp: /^52494646.{8}57454250/, gif: /^47494638/,
  webm: /^1a45dfa3/, ogv: /^4f676753/, avi: /^52494646/, mp4: /^.{8}66747970/, mov: /^.{8}(66747970|6d6f6f76|6d646174|77696465|66726565)/,
};
// A run passed only when it says so, the way Remi Studio does, and no line says a check failed or none ran.
const PASSED = /^\s*(All green: [1-9]\d*, [1-9]\d* checks?\b|RESULT: PASS\b)/m;
// Test output as plain text: Windows may save it as UTF-16, a terminal puts colour codes into it.
function plain(data) {
  const mark = data.subarray(0, 2).toString("hex");
  const text = mark === "fffe" ? data.toString("utf16le") : mark === "feff" ? Buffer.from(data).swap16().toString("utf16le") : data.toString("utf8");
  return text.replace(/^\uFEFF/, "").replace(/\x1b\[[0-9;]*m/g, "");
}
// Lines that say a check failed, or that no check ran at all.
// "RED" and "All green: n, 0 checks" are how Remi Studio says it.
const FAILED = /^\s*(not ok\b|FAIL\b|RESULT: FAIL|# fail [1-9]|# tests 0\b|RED\b|All green: \d+, 0 checks)/m;

// After a low mark, only files made since then can show the mend. 0: the last mark was not low.
function lowSince(state) {
  const last = state.marks.findLast((m) => m.step === state.step);
  const asked = stepList(state).find((r) => r.id === state.step)?.marks;
  const low = asked && weakest(last, asked);
  return low && low.value < PASS_MARK ? Date.parse(last.at) : 0;
}

function look(ctx, rel, since, mended) {
  const file = ctx.path(rel);
  const name = path.relative(ctx.game, file).split(path.sep).join("/");
  if (OWN.test(name)) throw new Error(`${name} is the Director's own record, not proof.`);
  let stat = null;
  try { stat = fs.statSync(file); } catch { /* not there */ }
  if (!stat?.isFile()) throw new Error(`There is no file ${name} in the game.`);
  if (!stat.size) throw new Error(`${name} is empty.`);
  if (stat.size > MOST) throw new Error(`${name} is too big (over 200 MB). Make it shorter or smaller.`);
  const type = fileType(name);
  if (!type) throw new Error(`${name} is no picture, film, test output or play log.`);
  // 2 seconds of slack: some disks keep times roughly.
  if (stat.mtimeMs < since - 2000) throw new Error(`${name} is older than this step. Make it again now, from the game as it is.`);
  if (stat.mtimeMs < mended - 2000) throw new Error(`${name} was made before the low mark. Mend the game, then make it again.`);
  const data = fs.readFileSync(file);
  const start = START[name.split(".").pop().toLowerCase()];
  if (start && !start.test(data.subarray(0, 16).toString("hex"))) throw new Error(`${name} is not really a ${type}: its content is something else.`);
  return { file: { path: name, type, bytes: data.length, sha256: sha256(data) }, failed: type === "test" && (FAILED.test(plain(data)) || !PASSED.test(plain(data))) };
}

export default {
  name: "hand_in",
  description: "Hand in the proof for the open step: ALL its pictures, films, test output or play logs in one call, made after the step was given.",
  inputSchema: {
    type: "object",
    properties: {
      files: { type: "array", items: { type: "string" }, description: "paths inside the game folder" },
      by: { type: "string", description: "name of who built it" },
    },
    required: ["files", "by"],
  },
  run(args, ctx) {
    const by = line(args.by, 80);
    if (!by) throw new Error("Say who built it (by).");
    if (!Array.isArray(args.files) || !args.files.length || args.files.length > 40 || !args.files.every((f) => typeof f === "string")) {
      throw new Error("Give files: 1 to 40 paths inside the game folder.");
    }
    return ctx.change((state) => {
      if (!state.step) throw new Error("No step is open. Call next_step first.");
      const since = Date.parse(state.opened[state.step]) || 0;
      const mended = lowSince(state);
      const got = args.files.map((rel) => look(ctx, rel, since, mended));
      const failed = got.some((g) => g.failed);
      state.proof.push({ step: state.step, at: ctx.now(), by, commit: ctx.commit(), failed, files: got.map((g) => g.file) });
      const kept = `Kept ${got.length} file(s) for the step ${state.step}.`;
      if (failed) return `${kept}\nThe test output shows a fail, or no passed run with checks (hand in what Remi Studio's test op=run says). It does not count. Fix the game, never the test, and hand in again.`;
      return `${kept}\nA changed file or a new commit makes this proof invalid. If the step needs marks: call judge, and let someone who did not build it mark. Then next_step.`;
    });
  },
};
