import { writeIfOurs } from "../lib/own.mjs";
import { line } from "../lib/plan.mjs";
import { latestProof, proofProblem } from "../lib/records.mjs";
import { planHash } from "./check_plan.mjs";
import { stepList } from "../lib/steps.mjs";
import { unseen } from "./next_step.mjs";

const KINDS = ["yes", "no", "complaint", "note"];
const FILE = "director/PERSON.md";

const log = (says) => `# What you said\n\nNewest first, word for word.\n${says.toReversed().map((s) =>
  `\n## ${s.at.slice(0, 10)} ${s.at.slice(11, 16)} UTC, ${s.kind}${s.about ? `, about ${s.about}` : ""}\n\n${s.words.split(/\r?\n/).map((w) => `> ${w}`).join("\n")}\n`).join("")}`;

export default {
  name: "person_says",
  description: "Keep the person's own words, word for word. A complaint becomes the next step. Never write a yes, or any words, the person did not say.",
  inputSchema: {
    type: "object",
    properties: {
      words: { type: "string", description: "exactly as said, never tidied" },
      kind: { type: "string", description: "yes, no, complaint or note" },
      about: { type: "string", description: "step id; left out: the open step" },
    },
    required: ["words", "kind"],
  },
  run(args, ctx) {
    const { words, kind } = args;
    if (typeof words !== "string" || !words.trim()) throw new Error("Give the person's words, as they said them.");
    if (words.length > 4000) throw new Error("That is over 4000 letters. Keep it in parts, each word for word.");
    if (!KINDS.includes(kind)) throw new Error(`kind is one of: ${KINDS.join(", ")}.`);
    return ctx.change((state) => {
      // A mended complaint waits to be seen: what they say now is about that, when nothing else is named and the open step has no proof they could mean.
      const shown = latestProof(state, state.step), waits = ["yes", "no"].includes(kind) && !line(args.about, 60) && !(shown && !proofProblem(ctx, shown)) && unseen(state)[0];
      const about = line(args.about, 60) || (waits ? `fix-${waits.id}` : state.step) || "";
      const known = about === state.step || stepList(state).some((r) => r.id === about) || state.says.some((s) => s.kind === "complaint" && about === `fix-${s.id}`);
      if (about && !known) throw new Error(`There is no step "${about}". Leave about out for the open step.`);
      state.says.push({ id: state.says.length + 1, at: ctx.now(), words, kind, about: about || null, closed: null });
      const out = [writeIfOurs(ctx, state, FILE, log(state.says)) ? `Kept, word for word, in ${FILE}.` : `Kept. I kept your ${FILE} as you changed it; the new words are in director/state.json.`];
      if (kind === "complaint") out.push(`This comes before anything new. Call next_step now.${state.step && latestProof(state, state.step) && !state.done.some((d) => d.id === state.step) ? ` The mend changes the game, so the step ${state.step} is judged once more after it.` : ""}`);
      if (waits) out.push(kind === "yes" ? `This is about what they complained of ("${line(waits.words, 80)}"): it is mended, and they have seen it. Was it about the step ${state.step}? Then say it once more with "about":"${state.step}". Now next_step.` : `This is about what they complained of ("${line(waits.words, 80)}"): it is not mended yet. Keep what is still wrong as a new complaint, in their words.`);
      if (kind === "yes") {
        out.push("Never write a yes the person did not say.");
        const proof = latestProof(state, about), bad = proof && !state.done.some((d) => d.id === about) && !about.startsWith("fix-") && proofProblem(ctx, proof);
        if (bad) out.push(`The proof of this step does not count (${bad}), so this yes passes nothing. Hand in new proof, show it to them, and ask again.`);
        if (about === "plan" && state.plan?.hash !== planHash(ctx, state)) out.push("The plan as it is now has not passed check_plan, so this yes passes nothing yet. Mend the plan, show it, and ask again.");
        if (about !== "plan" && !about.startsWith("fix-") && !latestProof(state, about)) out.push(about === "hero" ? "This is their pick, and it is kept. The step passes later: paint that one into the game, hand in the picture of it, show them, and ask once more."
          : "There is nothing handed in for this step yet, so this yes passes nothing. Show the proof first, then ask.");
      }
      if (kind === "no") out.push("next_step says it again until something new is handed in. No reason in it? Ask what should be different, and keep that too.");
      return out.join("\n");
    });
  },
};
