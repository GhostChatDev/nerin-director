import { line } from "../lib/plan.mjs";
import { MARKS, PASS_MARK, proofKey, weakest } from "../lib/records.mjs";
import { toJudge } from "./judge.mjs";

const bare = (name) => String(name ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
// The builder under a longer name: "Mari (second try)", "judge mari", "Mari2". Marina is somebody else.
function builder(judge, by) {
  if (bare(judge) === bare(by)) return true;
  if (bare(by).length < 4) return false;
  const word = String(by).toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), said = ` ${String(judge).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return new RegExp(` ${word}(?!\\p{L})`, "u").test(said);
}
// Every picture and film of this proof was already in a proof that has marks: nothing new to look at.
// Other files do not count: the judge never sees them.
function seenBefore(state, proof) {
  const judged = new Set(state.marks.filter((m) => m.step === state.step).map((m) => m.proof));
  const seen = new Set(state.proof.filter((p) => p.step === state.step && judged.has(proofKey(p))).flatMap((p) => p.files.map((f) => f.sha256)));
  return proof.files.filter((f) => f.type === "picture" || f.type === "film").every((f) => seen.has(f.sha256));
}

export default {
  name: "save_mark",
  description: "Store the judge's marks (0 to 10) for the newest proof. The judge must not be the builder. The same files are judged once.",
  inputSchema: {
    type: "object",
    properties: {
      judge: { type: "string", description: "the judge's name" },
      marks: { type: "object", description: "as the brief asks, e.g. {\"weight\": 8, \"hits\": 7}" },
      note: { type: "string", description: "the worst thing seen" },
    },
    required: ["judge", "marks"],
  },
  run(args, ctx) {
    const judge = line(args.judge, 80);
    if (!judge) throw new Error("Give the judge's name.");
    return ctx.change((state) => {
      const { proof, asked } = toJudge(ctx, state);
      if (!asked.length) throw new Error("This step has no marks. Call next_step.");
      if (builder(judge, proof.by)) throw new Error(`${judge} built it, so ${judge} may not mark it. Ask someone else to judge, under their own name.`);
      const marks = args.marks && typeof args.marks === "object" && !Array.isArray(args.marks) ? args.marks : {};
      const odd = Object.keys(marks).filter((k) => !MARKS.hasOwnProperty(k));
      if (odd.length) throw new Error(`I do not know these marks: ${odd.join(", ")}. The marks are ${Object.keys(MARKS).join(", ")}.`);
      if (!Object.values(marks).every((v) => typeof v === "number" && v >= 0 && v <= 10)) throw new Error("Each mark is a number from 0 to 10.");
      const gap = asked.filter((k) => marks[k] === undefined);
      if (gap.length) throw new Error(`Marks are missing: ${gap.join(", ")}.`);
      if (!proof.files.some((f) => f.type === "picture" || f.type === "film")) throw new Error("There is no picture or film in the proof. A judge marks only what can be seen.");
      if (seenBefore(state, proof)) {
        throw new Error("These files already have their marks. Mend the game and hand in new proof; do not ask again for a better mark.");
      }
      const low = weakest({ marks }, asked);
      // Better after a low mark with the same commit: a better film, perhaps, and not a better game.
      const last = state.marks.findLast((m) => m.step === state.step);
      const before = last && weakest(last, asked);
      const sameGame = !!(proof.commit && last?.commit === proof.commit && before?.value < PASS_MARK && low.value > before.value);
      state.marks.push({ step: state.step, at: ctx.now(), judge, proof: proofKey(proof), commit: proof.commit, sameGame, marks, note: line(args.note, 500) });
      return [
        `Kept. The weakest counts: ${MARKS[low.name]}, ${low.value} of 10.`,
        low.value < PASS_MARK ? `That is under ${PASS_MARK}: next_step says how to mend it.` : "Call next_step.",
        ...(sameGame ? ["The game has the same commit as at the low mark: only the film changed. Tell the person."] : []),
        "Code cannot know who really judged. It only checked that the name is not the builder's.",
      ].join("\n");
    });
  },
};
