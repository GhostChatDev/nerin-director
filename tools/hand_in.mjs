import fs from "node:fs";
import path from "node:path";
import { changedAfter } from "../lib/build.mjs";
import { ignored } from "../lib/changes.mjs";
import { line } from "../lib/plan.mjs";
import { fileType, PASS_MARK, sha256, SHEET, weakest } from "../lib/records.mjs";
import { godotDir } from "../lib/project.mjs";
import { stepList } from "../lib/steps.mjs";
import { plain } from "../lib/words.mjs";
import { dropOld, forget, keepOut } from "../lib/tidy.mjs";

const OWN = /^director\/(game|rooms|road|person|lessons|state[^/]*|board)\.(md|json|html)$/i;
const MOST = 200 * 1024 * 1024;
const PASTED = 1_000_000; // letters
// How a picture or film file starts. A text renamed to .png is not a picture.
const START = {
  png: /^89504e470d0a1a0a/, jpg: /^ffd8ff/, jpeg: /^ffd8ff/, webp: /^52494646.{8}57454250/, gif: /^47494638/,
  webm: /^1a45dfa3/, ogv: /^4f676753/, avi: /^52494646/, mp4: /^.{8}66747970/, m4v: /^.{8}66747970/, heic: /^.{8}66747970/, mov: /^.{8}(66747970|6d6f6f76|6d646174|77696465|66726565)/,
};
// A run passed only when it says so, the way Remi Studio does, and no line says a check failed or none ran.
const PASSED = /^\s*(All green: [1-9]\d*, [1-9]\d* checks?\b|RESULT: PASS\b)/m;
// Lines that say a check failed, or that no check ran at all.
// "RED" and "All green: n, 0 checks" are how Remi Studio says it.
const FAILED = /^\s*(not ok\b|FAIL(ED|URE)?\b|RESULT: FAIL|# fail [1-9]|# tests 0\b|RED\b|All green: \d+, 0 checks)/m;

// After a low mark, only files made since then can show the mend. 0: the last mark was not low.
function lowSince(state) {
  const last = state.marks.findLast((m) => m.step === state.step);
  const asked = stepList(state).find((r) => r.id === state.step)?.marks;
  const low = asked && weakest(last, asked);
  return low && low.value < PASS_MARK ? Date.parse(last.at) : 0;
}

// What a person sends from another device keeps the date of that device, and was perhaps taken before the step was opened.
const SENT = ["phone", "players"];

function look(ctx, rel, since, mended, sent, beside) {
  const file = ctx.path(rel);
  const name = path.relative(ctx.game, file).split(path.sep).join("/");
  if (OWN.test(name)) throw new Error(`${name} is the Director's own record, not proof.`);
  let stat = null;
  try { stat = fs.statSync(file); } catch { /* not there */ }
  if (!stat?.isFile()) throw new Error(`There is no file ${name} in the game.`);
  if (!stat.size) throw new Error(`${name} is empty.`);
  if (stat.size > MOST) throw new Error(`${name} is too big (over 200 MB). Make it shorter or smaller.`);
  const type = fileType(name);
  if (!type || /^director\/((idea|plan|said|marks|proof|hero|film|studios)\.json|STUDIOS\.md)$/i.test(name)) throw new Error(`${name} is no picture, film, test output or play log.`);
  // 2 seconds of slack: some disks keep times roughly.
  const old = stat.mtimeMs < since - 2000;
  if (old && !sent) throw new Error(`${name} is older than this step. Make it again now, from the game as it is.`);
  const early = stat.mtimeMs < mended - 2000;
  if (early && (type === "test" || !beside)) throw new Error(`${name} was made before the low mark. Mend what the judge wrote, then make it again. Was only the film poor? Then a new film and a new test run are enough.`);
  const data = fs.readFileSync(file);
  const start = START[name.split(".").pop().toLowerCase()];
  if (start && !start.test(data.subarray(0, 16).toString("hex"))) throw new Error(`${name} is not really a ${type}: its content is something else.`);
  return { early: early && name, old: old && name, file: { path: name, type, bytes: data.length, sha256: sha256(data) }, failed: type === "test" && (FAILED.test(plain(data)) || !PASSED.test(plain(data))) };
}

// A film shows the game as it was when it was filmed. When the game was changed after that, it shows another game.
// Not asked of what was made on purpose before the change, of a design, and of what comes from other devices.
function fromBefore(ctx, state, got) {
  const dir = godotDir(ctx.game);
  if (dir === null || [...SENT, "publish"].includes(state.step)) return;
  const names = got.map((g) => g.file.path), own = dir ? `${dir}/` : "";
  // Two pictures of the same game show no change, whatever they are called.
  const [before, after] = ["before", "after"].map((w) => names.find((n) => n === `${own}shots/${w}.png`));
  if (before && after && !changedAfter(path.join(ctx.game, dir), fs.statSync(ctx.path(before)).mtimeMs - 2000)) {
    throw new Error(`${before} and ${after} show the same game: nothing in it was changed after ${before} was made. Take the picture before from the game as it was: git stash, film before, git stash pop. Then film after.`);
  }
  for (const { file, early } of got) {
    if (early || /(^|\/)before\b[^/]*$/i.test(file.path) || file.path.startsWith(`${own}art/`) || (state.step === "hero" && file.path.startsWith("comet/"))) continue;
    const late = changedAfter(path.join(ctx.game, dir), fs.statSync(ctx.path(file.path)).mtimeMs);
    if (late && !names.includes(own + late)) throw new Error(`${file.path} is older than your last change of the game (${own}${late}). Make it again, so that it shows the game as it is.`);
  }
}

// A new place in director/proof/ for this step: `write` makes the file and throws when one is there.
function fresh(ctx, step, end, write) {
  const stem = `director/proof/${step}-${ctx.now().replace(/\W/g, "-")}`;
  for (let n = 1; ; n++) {
    const rel = `${stem}-${n}${end}`;
    if (fs.existsSync(ctx.path(`${stem}-${n}`))) continue;
    try {
      write(rel);
      return rel;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    }
  }
}
// The pasted text of a test run, kept as a file of its own. An app with only MCP tools cannot write one.
const keep = (ctx, step, text) => fresh(ctx, step, ".txt", (rel) => {
  if (!ctx.writeNew(rel, text.endsWith("\n") ? text : `${text}\n`)) throw Object.assign(new Error(rel), { code: "EEXIST" });
});

// Filming again writes over the last film. So what comes from a folder that is not part of the game (film frames,
// shots) or is a film.png is kept as a copy in the records, and the copy is the proof.
function safe(ctx, step, file) {
  if (!ignored(ctx.game, file.path) && !/(^|\/)shots\//i.test(file.path) && !SHEET.test(file.path)) return file;
  const rel = fresh(ctx, step, `/${path.posix.basename(file.path)}`, (to) => {
    fs.mkdirSync(path.dirname(ctx.path(to)), { recursive: true });
    fs.copyFileSync(ctx.path(file.path), ctx.path(to), fs.constants.COPYFILE_EXCL);
  });
  return { ...file, path: rel };
}

// A film can only be heard when it holds a sound track. How each kind of file names one.
const SOUND = { mp4: "soun", m4v: "soun", mov: "soun", webm: "A_", ogv: "vorbis", avi: "auds" };
const silent = (ctx, file) => {
  const word = SOUND[file.path.split(".").pop().toLowerCase()];
  return !word || !fs.readFileSync(ctx.path(file.path)).includes(word);
};

export default {
  name: "hand_in",
  description: "Hand in the proof for the open step: ALL its pictures, films, test output or play logs in one call, made after the step was given. No file for the test output? Paste its text as test_output.",
  inputSchema: {
    type: "object",
    properties: {
      files: { type: "array", items: { type: "string" }, description: "paths inside the game folder" },
      test_output: { type: "string", description: "the whole text a test run printed, unchanged. For tests only, never for pictures or films" },
      by: { type: "string", description: "name of who built it" },
    },
    required: ["by"],
  },
  run(args, ctx) {
    const by = line(args.by, 80);
    if (!by) throw new Error("Say who built it (by).");
    const { test_output: pasted, files = [] } = args;
    if (pasted !== undefined && (typeof pasted !== "string" || !pasted.trim() || pasted.length > PASTED)) {
      throw new Error("test_output is the text a test run printed, not empty and at most a million letters.");
    }
    if (!Array.isArray(files) || (!files.length && pasted === undefined) || files.length > 40 || !files.every((f) => typeof f === "string")) {
      throw new Error("Give files (1 to 40 paths inside the game folder), test_output, or both.");
    }
    return ctx.change((state) => {
      if (!state.step) throw new Error("No step is open. Call next_step first.");
      const since = Date.parse(state.opened[state.step]) || 0;
      const mended = lowSince(state);
      // The files first: when one is refused, nothing is written.
      // After a low mark a picture that was good may stay, beside a new one that shows the mend.
      const seen = (rel) => ["picture", "film"].includes(fileType(rel));
      const newer = files.some((rel) => { try { return seen(rel) && fs.statSync(ctx.path(rel)).mtimeMs >= mended - 2000; } catch { return false; } });
      const got = files.map((rel) => look(ctx, rel, since, mended, SENT.includes(state.step), newer));
      fromBefore(ctx, state, got);
      if (pasted !== undefined) got.push(look(ctx, keep(ctx, state.step, pasted), since, mended));
      const failed = got.some((g) => g.failed);
      state.proof.push({ step: state.step, at: ctx.now(), by, commit: ctx.commit(got.map((g) => g.file)), failed, files: got.map((g) => safe(ctx, state.step, g.file)) });
      forget(ctx, state.step); // so that nobody marks pictures of yesterday
      dropOld(ctx, state, state.step);
      keepOut(ctx, state);
      const old = got.filter((g) => g.old).map((g) => g.old);
      const dated = old.length ? `\nThe date of ${old.join(", ")} is older than this step. Ask the person whether it shows the game as it is now.` : "";
      const early = got.filter((g) => g.early).map((g) => g.early);
      const stays = early.length ? `\n${early.join(", ")} is from before the low mark. It counts only beside the new one.` : "";
      const flat = state.step === "hero" && state.idea.dimension !== "3d" && got.filter((g) => g.file.type === "picture").length === 1 ? "\nThere is only one picture. The step asks for the three designs and for the hero in the running game." : "";
      const films = state.proof.at(-1).files.filter((f) => f.type === "film");
      const mute = state.step === "sound" && films.length && films.every((f) => silent(ctx, f)) ? "\nThere is no sound in this film. Hand in one that can be heard (look op=movie, needs ffmpeg)." : "";
      const kept = `Kept ${got.length} file(s) for the step ${state.step}.`;
      const types = got.map((g) => g.file.type), lacks = (stepList(state).find((r) => r.id === state.step)?.proof ?? []).filter((p) => !types.includes(p));
      const gap = lacks.length ? `\nStill missing for this step: ${lacks.join(", ")}. Hand in everything together, in one call.` : "";
      if (failed) return `NOT COUNTED: the step still waits for proof.\nThe test output shows a fail, or no passed run with checks (hand in what Remi Studio's test op=run says). It does not count. Fix the game, never the test, and hand in again. Only when a test of the starter asks for the starter's own map, and the agreed plan wants another room: change what it expects to what the plan says, take no check out, and tell the person.`;
      return `${kept}${mute}${dated}${stays}${flat}${gap}\nA change of the game or of these files makes this proof old. Committing the same game is fine. If the step needs marks: call judge, and let someone who did not build it mark. Then next_step.`;
    });
  },
};
