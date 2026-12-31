import path from "node:path";
import { commandsFor } from "../lib/commands.mjs";
import { line, missing, readPlan } from "../lib/plan.mjs";
import { studioRoots } from "../lib/studios.mjs";
import { latestProof, markFor, MARKS, openComplaint, PASS_MARK, proofProblem, saidYes, weakest } from "../lib/records.mjs";
import { fitted, handmade, short, special, stepList, STUDIOS } from "../lib/steps.mjs";
import { planHash, planProblems } from "./check_plan.mjs";
import { readRoad } from "../lib/road.mjs";
import { handless, putRobot, wentThrough } from "../lib/robot.mjs";
import { forget } from "../lib/tidy.mjs";

// What is still missing for a step, from the records. Empty: the step is done.
export function lacks(ctx, state, row) {
  if (row.check === "idea") return missing(state.idea).length || ctx.readText("director/GAME.md") === null ? ["the whole idea (start_game)"] : [];
  if (row.check === "plan") {
    if (state.plan?.hash !== planHash(ctx, state)) {
      const bad = planProblems(ctx, state)?.slice(0, 3) ?? [];
      return [`a PASS from check_plan for the plan as it is now${bad.length ? ` (it says: ${bad.map((b) => b.replace(/\.$/, "")).join("; ")})` : ""}`];
    }
    return saidYes(state, "plan", state.plan.passedAt) ? [] : ["the person's yes: show them the plan and ask, then person_says with their own words"];
  }
  const out = [];
  const proof = latestProof(state, row.id);
  const bad = proof && proofProblem(ctx, proof);
  const types = proof && !bad ? proof.files.map((f) => f.type) : [];
  const want = (row.proof || []).filter((t) => !types.includes(t));
  if (bad) out.push(`proof that counts: the last one no longer counts, ${bad}. Hand in new proof`);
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
  if (row.yes && !saidYes(state, row.id, proof.at)) out.push(row.id === "sound" ? "the person's yes: let them listen to the film with the sound on, ask whether they heard every hit, step and warning and the music, then person_says with their own words"
    : "the person's yes: show them the proof and ask, then person_says with their own words");
  return out;
}

// A mark under 7: what to do instead. Twice less than 0.3 better: two other ideas.
function mending(ctx, state, row) {
  const proof = row.marks && latestProof(state, row.id);
  if (!proof || proofProblem(ctx, proof)) return row;
  const low = weakest(markFor(state, row.id, proof), row.marks);
  if (!low || low.value >= PASS_MARK) return row;
  const rounds = state.marks.filter((m) => m.step === row.id).map((m) => weakest(m, row.marks)?.value).filter((v) => v !== undefined);
  const [a, b, c] = rounds.slice(-3);
  const stuck = rounds.length >= 3 && c - b < 0.3 && b - a < 0.3;
  const how = stuck ? special("two") : special("mend")[low.name];
  return fitted({ ...row, ...how, title: `Mend the weakest: ${MARKS[low.name]} (${low.value} of 10)${stuck ? ", with two other ideas side by side" : ""}` }, state.idea);
}

// What director/ROOMS.md says about the rooms of this step.
function planned(ctx, state, row) {
  const rooms = row.id === "first-room" ? [1] : row.rooms ?? [];
  if (!rooms.length || !state.plan || state.plan.road) return "";
  const plan = readPlan(ctx.readText("director/GAME.md") ?? "", ctx.readText("director/ROOMS.md") ?? "");
  const said = rooms.map((n) => plan.rooms[n - 1] && `room ${n}: ${line(plan.rooms[n - 1].what, 160)}; its own trick: ${line(plan.rooms[n - 1].trick, 160)}; foes: ${line(plan.rooms[n - 1].foes, 100)}`).filter(Boolean);
  return said.length ? `The plan says: ${said.join(". Room ").replace(/Room room/g, "Room")}${row.id === "boss" && plan.boss ? `; the boss: ${line(plan.boss, 100)}` : ""}.` : "";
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
    ...(row.id === "hero" ? ["Label them A, B, C when you show them: the person answers with a letter, or none."] : []),
    ...(row.marks ? [`Marks: ${row.marks.join(", ")}. The weakest counts and must be ${PASS_MARK} or more.`] : []),
    ...(row.yes ? ["The person's yes is needed. Never write a yes they did not say."] : []),
    ...says, `Still missing: ${open.join("; ")}.`,
  ].join("\n");
  return [
    `${at < 0 ? "STEP before anything new" : `STEP ${at + 1} of ${list.length}`}: ${row.title}   [id ${row.id}]`,
    `What: ${row.what}`,
    ...(row.plan ? [row.plan] : []),
    `Why: ${row.why}`,
    `Studio: ${STUDIOS[row.studio]}.`,
    ...use,
    ...(row.read?.length ? [`Read first (Ghost Game Skills, get_skill): ${row.read.join(", ")}.`, "Where a skill says otherwise, the Director's rules win."] : []),
    `Done when: ${row.done}`,
    `Proof to hand in: ${row.proof?.length ? `${row.proof.join(", ")} (save the game first with a git commit, after git init once if there is no git; then make the files, then hand_in${row.proof.includes("test") ? "; the text of a test run may be pasted as test_output" : ""})` : row.check ? "none, code checks it" : "what shows it is mended (hand_in)"}`,
    ...(row.marks ? [`Marks: ${row.marks.join(", ")}. The weakest counts and must be ${PASS_MARK} or more.`] : []),
    ...(row.yes ? ["The person's yes is needed. Never write a yes they did not say."] : []),
    "Anything that costs money or goes public needs the person's yes first.",
    ...says,
    `Still missing: ${open.join("; ")}.`,
  ].join("\n");
}

export default {
  name: "next_step",
  description: "The ONE step to do now: what, why, which studio and tools, when it is done, what proof. Gives no new step while proof, mark or the person's yes is missing.",
  inputSchema: { type: "object", properties: {} },
  run(args, ctx) {
    return ctx.change((state) => {
      const open = (given, list, missingNow) => {
        const row = { ...(given.enter && handless(ctx) ? handmade(given) : given), plan: planned(ctx, state, given) };
        const kinds = missingNow.map((m) => (/^a mark for /.test(m) ? "mark" : /^the person's yes/.test(m) ? "yes" : "work"));
        if (!row.check && kinds.length && !kinds.includes("work")) Object.assign(row, { left: kinds, files: latestProof(state, row.id).files.map((f) => f.path) });
        if (ctx.terminal) row.what = short(row.what);
        const says = [...mended, ...(drifted(ctx, state) ? ["The plan was changed after the person's yes: call check_plan, show them what changed, and keep their answer with person_says (about: plan)."] : [])];
        state.step = row.id;
        state.opened[row.id] ??= ctx.now();
        const robot = putRobot(ctx, state, row);
        const commands = ctx.terminal ? `\n${commandsFor(row, { game: ctx.game, roots: studioRoots(ctx.game), title: state.idea?.title || path.basename(ctx.game), dimension: state.idea?.dimension, kind: state.idea?.kind, style: state.idea?.style, stages: readRoad(ctx.readText("director/ROAD.md") ?? "").stages })}` : "";
        return text(row, list, missingNow, says) + robot + commands;
      };
      const list = stepList(state), mended = [];
      // A complaint comes first. It is closed by proof handed in after it.
      for (let said = openComplaint(state); said; said = openComplaint(state)) {
        const row = fitted({ ...special("fix"), id: `fix-${said.id}` }, state.idea);
        const proof = latestProof(state, row.id);
        if (proof && proof.at >= said.at && !proofProblem(ctx, proof)) {
          said.closed = ctx.now();
          mended.push(`Mended: "${line(said.words, 200)}". Show the person the new proof and ask whether it is good now. Not good? Keep their words as a new complaint.`);
        }
        else {
          state.opened[row.id] ??= said.at;
          return open({ ...row, what: `${row.what} Their words, ${said.at.slice(0, 10)}: "${said.words}"` }, list, ["proof that it is mended (hand_in)"]);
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
