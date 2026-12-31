import path from "node:path";
import { commandsFor, q } from "../lib/commands.mjs";
import { shorten } from "../lib/go.mjs";
import { line, missing, saysPlan } from "../lib/plan.mjs";
import { studioRoots } from "../lib/studios.mjs";
import { latestProof, markFor, MARKS, openComplaint, PASS_MARK, proofProblem, saidYes, weakest } from "../lib/records.mjs";
import { fitted, handmade, short, special, stepList, STUDIOS } from "../lib/steps.mjs";
import { planHash, planProblems } from "./check_plan.mjs";
import { readRoad } from "../lib/road.mjs";
import { handless, putRobot, wentThrough } from "../lib/robot.mjs";
import { forget } from "../lib/tidy.mjs";

// Which of the hero's moves a complaint is about, by its words. The combo when it names none.
const MOVES = [["jump", /\b(jump|leap|hop|float|fall)/i], ["run", /\b(run|walk|slid|skat|slow|speed|move)/i], ["dash", /\b(dash|dodge|roll)/i]];
const movesOf = (words) => { const got = MOVES.filter(([, r]) => r.test(words)).map(([m]) => m); return got.length ? got : ["combo"]; };

// Complaints that were mended, and the person has said nothing since.
export const unseen = (state) => state.says.filter((s) => s.kind === "complaint" && s.closed && !state.says.some((later) => later.at > s.closed || (later.about === `fix-${s.id}` && later.at > s.at))).slice(-1);

// The person's last word about this step, when it was a no.
const refused = (state, step, after = "") => {
  const last = state.says.findLast((s) => s.about === step && (s.kind === "yes" || s.kind === "no"));
  return last?.kind === "no" && last.at >= after ? last : null;
};
// The words that say what is wrong: the judge's note at a low mark, the person's no. Word for word, and never instructions to the tool.
function heard(state, row) {
  const asked = row.marks, last = asked && state.marks.findLast((m) => m.step === row.id), low = last && weakest(last, asked);
  const under = low ? asked.filter((k) => k !== low.name && last.marks[k] < PASS_MARK).map((k) => `${MARKS[k]} (${last.marks[k]})`) : [];
  const no = refused(state, row.id), pick = row.id === "hero" && (state.says.findLast((s) => s.about === "hero" && s.kind === "note") ?? state.says.find((s) => s.about === "hero" && s.kind === "yes"));
  return [
    ...(pick ? [`The person's pick: "${line(pick.words, 300)}"${pick.kind === "note" ? " The designs are done then: what is left is to put the picked one into the game, picture it there, and ask for the yes." : ""}`] : []),
    ...(low && low.value < PASS_MARK ? [`The last mark: ${MARKS[low.name]}, ${low.value} of 10.${under.length ? ` Also under ${PASS_MARK}: ${under.join(", ")}.` : ""}${last.note ? ` The judge wrote: "${line(last.note, 500)}"` : ""}`] : []),
    ...(no ? [`The person said no: "${line(no.words, 500)}"`] : []),
  ];
}

// What was handed in for a complaint shows the game as it is now: it may serve this step too.
const mended = (ctx, state, proof) => proof && proofProblem(ctx, proof) && state.proof.findLast((p) => p.step.startsWith("fix-") && p.at > proof.at && !proofProblem(ctx, p));

// What is still missing for a step, from the records. Empty: the step is done.
export function lacks(ctx, state, row) {
  if (row.check === "idea") return missing(state.idea).length || ctx.readText("director/GAME.md") === null ? [`the whole idea (start_game)${state.idea.hero || state.idea.kind ? `, still open: ${missing(state.idea).map((q) => q.label).join(", ") || "nothing, call it once more"}` : ""}`] : [];
  if (row.check === "plan") {
    if (state.plan?.hash !== planHash(ctx, state)) {
      const bad = planProblems(ctx, state)?.slice(0, 6) ?? [];
      return [`a PASS from check_plan for the plan as it is now${bad.length ? ` (it says: ${bad.map((b) => b.replace(/\.$/, "")).join("; ")})` : ""}`];
    }
    return saidYes(state, "plan", state.plan.passedAt) ? [] : ["the person's yes: show them the plan and ask, then person_says with their own words"];
  }
  const out = [];
  const proof = latestProof(state, row.id);
  const bad = proof && proofProblem(ctx, proof);
  const types = proof && !bad ? proof.files.map((f) => f.type) : [];
  const want = (row.proof || []).filter((t) => !types.includes(t));
  const fixed = mended(ctx, state, proof);
  if (bad) out.push(`proof that counts: the last one no longer counts, ${bad}. ${fixed ? "What you just filmed and tested for the complaint may serve here too: hand those files in again together with the other films this step had" : "Hand in new proof"}`);
  else if (want.length) out.push(`proof (${want.join(", ")}) with hand_in`);
  else if (!proof) out.push("proof with hand_in");
  if (out.length) return out;
  // The robot is in the game: then its own test has to be in what was handed in.
  if (row.id === "robot-test" && state.robot && !proof.files.some((f) => f.type === "test" && wentThrough(ctx.path(f.path)))) {
    out.push("the robot's way through every room: hand in what test op=run words=every_room says too (tests/test_every_room.gd, all green), together with the whole test run");
  }
  const low = row.marks && weakest(markFor(state, row.id, proof), row.marks);
  if (row.marks && !low) out.push(`a mark for ${row.marks.join(", ")} from a judge who did not build it (judge, then save_mark)`);
  else if (low && low.value < PASS_MARK) out.push(`a mark of ${PASS_MARK} or more: mend it, hand in new proof, have it judged again`);
  const no = refused(state, row.id, proof.at);
  if (no && !saidYes(state, row.id, proof.at)) return [...out, `what the person asked for when they said no: change it, hand in new proof, and show them again`];
  if (row.yes && !saidYes(state, row.id, proof.at)) out.push(row.id === "sound" ? "the person's yes: let them listen to the film with the sound on, ask whether they heard every hit, step and warning and the music, then person_says with their own words"
    : "the person's yes: show them the proof and ask, then person_says with their own words");
  return out;
}

// A mark under 7: what to do instead. Twice less than 0.3 better: two other ideas.
function mending(ctx, state, row) {
  const proof = row.marks && latestProof(state, row.id);
  if (!proof) return row;
  // New proof waits for its mark. Without it the last mark says what to do, also when the game was changed since.
  const mark = markFor(state, row.id, proof), last = mark ?? (proofProblem(ctx, proof) ? state.marks.findLast((m) => m.step === row.id) : null);
  const low = last && weakest(last, row.marks);
  if (!low || low.value >= PASS_MARK) return row;
  const rounds = state.marks.filter((m) => m.step === row.id).map((m) => weakest(m, row.marks)?.value).filter((v) => v !== undefined);
  const [a, b, c] = rounds.slice(-3);
  const stuck = rounds.length >= 3 && c - b < 0.3 && b - a < 0.3;
  const inRoom = low.name === "own" && row.enter;
  const how = stuck ? special("two") : inRoom ? { ...special("mend").own, ...special("mend").ownRoom } : special("mend")[low.name];
  return fitted({ ...row, ...how, title: `Mend the weakest: ${MARKS[low.name]} (${low.value} of 10)${stuck ? ", with two other ideas side by side" : ""}` }, state.idea);
}

// The person said yes to a plan that is no longer the plan.
const drifted = (ctx, state) => state.done.some((d) => d.id === "plan") && state.plan && !state.done.some((d) => d.id === "publish")
  && (state.plan.hash !== planHash(ctx, state) || (state.plan.agreed && state.plan.agreed !== state.plan.hash && !saidYes(state, "plan", state.plan.passedAt)));

function text(row, list, open, says = []) {
  const at = list.findIndex((r) => r.id === row.id);
  const use = Object.entries(row.use || {}).map(([studio, tools]) =>
    `${STUDIOS[studio]} ${studio === "skills" ? "tools" : "tools and ops"}: ${tools.join("; ")}`);
  // The proof is in: what was to be done is done, and is not said again.
  if (row.left) return [
    `STEP ${at + 1} of ${list.length}: ${row.title}   [id ${row.id}]`,
    `The proof is in: ${row.files.join(", ")}`,
    ...(row.id === "hero" && !(row.heard ?? []).some((h) => h.startsWith("The person's pick")) ? ["Label them A, B, C when you show them: the person answers with a letter, or none."] : []),
    ...(row.marks ? [`Marks: ${row.marks.join(", ")}. The weakest counts and must be ${PASS_MARK} or more.`] : []),
    ...(row.yes ? ["The person's yes is needed. Never write a yes they did not say."] : []),
    ...(row.heard ?? []), ...says, `Still missing: ${open.join("; ")}.`,
  ].join("\n");
  return [
    `${at < 0 ? "STEP before anything new" : `STEP ${at + 1} of ${list.length}`}: ${row.title}   [id ${row.id}]`,
    ...(row.heard ?? []),
    `What: ${row.what}`,
    ...(row.plan ? [row.plan] : []),
    `Why: ${row.why}`,
    `Studio: ${STUDIOS[row.studio]}.`,
    ...(row.printed ? [] : use),
    ...(row.read?.length && !row.printed ? [`Read first (Ghost Game Skills, get_skill): ${row.read.join(", ")}.`, "Where a skill says otherwise, the Director's rules win."] : []),
    `Done when: ${row.done}`,
    `Proof to hand in: ${row.proof?.length ? `${row.proof.join(", ")}${row.printed ? "" : ` (save the game first with a git commit, after git init once if there is no git; then make the files, then hand_in${row.proof.includes("test") ? "; the text of a test run may be pasted as test_output" : ""})`}` : row.check ? "none, code checks it" : "what shows it is mended (hand_in)"}`,
    ...(row.marks ? [`Marks: ${row.marks.join(", ")}. The weakest counts and must be ${PASS_MARK} or more.`] : []),
    ...(row.yes ? ["The person's yes is needed. Never write a yes they did not say."] : []),
    ...(!row.printed || ["sound", "phone", "players", "publish"].includes(row.id) ? ["Anything that costs money or goes public needs the person's yes first."] : []),
    ...says,
    `Still missing: ${open.join("; ")}.`,
  ].join("\n");
}

export default {
  name: "next_step",
  description: "The ONE step to do now: what, why, which studio and tools, when it is done, what proof. Gives no new step while proof, mark or the person's yes is missing.",
  inputSchema: { type: "object", properties: { all: { type: "boolean", description: "in a terminal: print the commands again, also when they are the same as last time" } } },
  run(args, ctx) {
    return ctx.change((state) => {
      const open = (given, list, missingNow) => {
        const row = { ...(given.enter && handless(ctx) ? handmade(given) : given), plan: saysPlan(ctx, state, given) };
        const kinds = missingNow.map((m) => (/^a mark for /.test(m) ? "mark" : /^the person's yes/.test(m) ? "yes" : "work"));
        if (!row.check && kinds.length && !kinds.includes("work")) Object.assign(row, { left: kinds, files: latestProof(state, row.id).files.map((f) => f.path) });
        const fixed = mended(ctx, state, latestProof(state, row.id)), types = fixed ? fixed.files.map((f) => f.type) : [];
        // Only when nothing of what the step had is missing: a judge of the run wants to see the run.
        const had = latestProof(state, row.id)?.files.map((f) => f.type) ?? [], count = (list, t) => list.filter((x) => x === t).length;
        if (fixed && !row.check && (row.proof ?? []).every((t) => types.includes(t)) && had.every((t) => count(types, t) >= count(had, t))) row.serves = fixed.files.map((f) => f.path);
        if (ctx.terminal) Object.assign(row, { what: short(row.what), printed: true }); // the commands below say the rest
        row.heard = heard(state, row);
        const says = [...unseen(state).map((c) => `Mended, but not yet seen: "${line(c.words, 200)}". Show the person the new film and ask whether it is good now. Good: person_says {"words":"...","kind":"yes","about":"fix-${c.id}"}. Not good: a new complaint, in their words.`), ...(drifted(ctx, state) ? ["The plan was changed after the person's yes: call check_plan, show them what changed, and keep their answer with person_says (about: plan)."] : [])];
        state.step = row.id;
        state.opened[row.id] ??= ctx.now();
        const robot = putRobot(ctx, state, row);
        const commands = ctx.terminal ? `\n${commandsFor(row.check === "plan" && planProblems(ctx, state)?.length === 0 ? { ...row, use: { director: ["check_plan"] } } : row, { game: ctx.game, roots: studioRoots(ctx.game), title: state.idea?.title || path.basename(ctx.game), dimension: state.idea?.dimension, kind: state.idea?.kind, style: state.idea?.style, hero: line(state.idea?.hero ?? "", 120), stages: readRoad(ctx.readText("director/ROAD.md") ?? "").stages })}` : "";
        return text(row, list, missingNow, says) + robot + shorten(ctx, state, commands, { roots: studioRoots(ctx.game), q, all: args.all === true });
      };
      const list = stepList(state);
      // A complaint comes first. It is closed by proof handed in after it.
      for (let said = openComplaint(state); said; said = openComplaint(state)) {
        const row = fitted({ ...special("fix"), id: `fix-${said.id}` }, state.idea);
        const proof = latestProof(state, row.id);
        if (proof && proof.at >= said.at && !proofProblem(ctx, proof)) {
          said.closed = ctx.now();
        }
        else {
          state.opened[row.id] ??= said.at;
          return open({ ...row, moves: movesOf(said.words), what: `${row.what} Their words, ${said.at.slice(0, 10)}: "${said.words}"` }, list, ["proof that it is mended (hand_in)"]);
        }
      }
      for (const row of list) {
        if (state.done.some((d) => d.id === row.id)) continue;
        // idea and plan are passed by code alone, the others only after their step was opened
        const missingNow = lacks(ctx, state, row);
        if (!missingNow.length) {
          state.done.push({ id: row.id, at: ctx.now() });
          if (row.id === "plan") state.plan.agreed = state.plan.hash;
          forget(ctx, row.id); }
        else return open(mending(ctx, state, row), list, missingNow);
      }
      state.step = null;
      const last = ctx.terminal ? commandsFor({ use: { director: ["show_board", "learn"] } }, { game: ctx.game, roots: studioRoots(ctx.game) }) : "";
      return "FINISHED\nEvery step has its proof. Show the board (show_board), ask the person what the players' play taught, and keep each lesson with learn." + last;
    });
  },
};
