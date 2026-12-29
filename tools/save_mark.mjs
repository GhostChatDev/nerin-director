import { line } from "../lib/plan.mjs";
import { MARKS, PASS_MARK, proofKey, weakest } from "../lib/records.mjs";
import { toJudge } from "./judge.mjs";

const bare = (name) => String(name ?? "").toLowerCase().replace(/\s+/g, "");
// Every file of this proof was already in a proof that has marks: nothing new to look at.
function seenBefore(state, proof) {
  const judged = new Set(state.marks.filter((m) => m.step === state.step).map((m) => m.proof));
  const seen = new Set(state.proof.filter((p) => p.step === state.step && judged.has(proofKey(p))).flatMap((p) => p.files.map((f) => f.sha256)));
  return proof.files.every((f) => seen.has(f.sha256));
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
      if (bare(judge) === bare(proof.by)) throw new Error(`${judge} built it, so ${judge} may not mark it. Ask someone else to judge, under their own name.`);
      const marks = args.marks && typeof args.marks === "object" && !Array.isArray(args.marks) ? args.marks : {};
      const odd = Object.keys(marks).filter((k) => !MARKS.hasOwnProperty(k));
      if (odd.length) throw new Error(`I do not know these marks: ${odd.join(", ")}. The marks are ${Object.keys(MARKS).join(", ")}.`);
      if (!Object.values(marks).every((v) => typeof v === "number" && v >= 0 && v <= 10)) throw new Error("Each mark is a number from 0 to 10.");
      const gap = asked.filter((k) => marks[k] === undefined);
      if (gap.length) throw new Error(`Marks are missing: ${gap.join(", ")}.`);
      if (seenBefore(state, proof)) {
        throw new Error("These files already have their marks. Mend the game and hand in new proof; do not ask again for a better mark.");
      }
      state.marks.push({ step: state.step, at: ctx.now(), judge, proof: proofKey(proof), marks, note: line(args.note, 500) });
      const low = weakest({ marks }, asked);
      return [
        `Kept. The weakest counts: ${MARKS[low.name]}, ${low.value} of 10.`,
        low.value < PASS_MARK ? `That is under ${PASS_MARK}: next_step says how to mend it.` : "Call next_step.",
        "Code cannot know who really judged. It only checked that the name is not the builder's.",
      ].join("\n");
    });
  },
};
