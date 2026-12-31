// Keeps a lesson only when the records hold its proof: a mark or a player number, before and after.
import fs from "node:fs";
import path from "node:path";
import { MARKS } from "../lib/records.mjs";
import { stepList } from "../lib/steps.mjs";

const NUMBERS = ["falls_per_run", "finished_percent", "minutes"];
const FILE = "director/LESSONS.md";
const HEAD = "# Lessons\n\nProposals with their proof. The formula changes only when you decide it.\n";

const logs = (n) => n.files.map((f) => f.sha256).sort().join();

// An older record holds `before`, a newer one of other proof holds `after`.
function proven(state, step, measure, before, after) {
  const isMark = Object.hasOwn(MARKS, measure);
  const list = isMark ? state.marks.filter((m) => m.step === step).map((m) => ({ value: m.marks[measure], of: m.proof })) : state.numbers.map((n) => ({ value: n[measure], of: logs(n), game: n.commit }));
  // players' numbers show a lesson only when the game itself changed between the two
  const changed = (old, now) => isMark || (!!old.game && !!now.game && old.game !== now.game);
  return list.some((old, i) => old.value === before && list.slice(i + 1).some((now) => now.value === after && now.of !== old.of && changed(old, now)));
}

export default {
  name: "learn",
  description: "Keep a lesson in director/LESSONS.md, only with proof in the records: one mark or player number before and after. It is a proposal: the formula is never changed.",
  inputSchema: {
    type: "object",
    properties: {
      step: { type: "string", description: "step id" },
      lesson: { type: "string", description: "one or two plain sentences" },
      measure: { type: "string", description: `${Object.keys(MARKS).join(", ")}, ${NUMBERS.join(", ")}` },
      before: { type: "number" }, after: { type: "number" },
    },
    required: ["step", "lesson", "measure", "before", "after"],
  },
  run({ step, lesson, measure, before, after }, ctx) {
    const text = typeof lesson === "string" ? lesson.replace(/\s+/g, " ").trim() : "";
    if (!text || text.length > 300) throw new Error("Say the lesson in one or two plain sentences, at most 300 letters.");
    if (!Object.hasOwn(MARKS, measure) && !NUMBERS.includes(measure)) throw new Error(`measure is one of: ${[...Object.keys(MARKS), ...NUMBERS].join(", ")}.`);
    if (!Number.isFinite(before) || !Number.isFinite(after)) throw new Error("before and after are numbers from the records.");
    if (before === after) throw new Error("before and after are the same, so the change taught nothing.");
    return ctx.change((state) => {
      const known = [state.step, ...state.done.map((d) => d.id), ...state.marks.map((m) => m.step), ...stepList(state).map((r) => r.id)];
      if (!known.includes(step)) throw new Error(`There is no step ${JSON.stringify(step)} in this game.`);
      const built = state.step === step || state.done.some((d) => d.id === step) || state.marks.some((m) => m.step === step);
      if (!built) throw new Error(`The step ${step} is not built yet, so there is nothing to learn from it.`);
      if (state.lessons.some((l) => l.step === step && l.measure === measure && l.lesson === text)) return "That lesson is already kept.";
      if (!proven(state, step, measure, before, after)) {
        throw new Error(`I did not keep it: the records do not show ${measure} ${before} first and ${after} later for new work. A lesson needs two marks (judge, save_mark) or two sets of player numbers (player_numbers) with the game changed between them (a git commit).`);
      }
      const at = ctx.now();
      const file = ctx.path(FILE);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      ctx.writeNew(FILE, HEAD);
      // only ever added at the end, so your own words in this file stay
      fs.appendFileSync(file, `\n## ${step}, ${at.slice(0, 10)}\n${text}\nProof: ${measure} ${before} then ${after}${Object.hasOwn(MARKS, measure) ? " (marks from 0 to 10)" : ""}.\n`);
      state.lessons.push({ at, step, lesson: text, measure, before, after });
      return `Kept in ${FILE}. It is a proposal: the formula stays as it is until the person decides to change it. Show it to them.`;
    });
  },
};
