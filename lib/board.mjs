// What the board says, from the records: the step now and what waits for the person.
import { missing } from "./plan.mjs";
import { isRunner, oldRunner } from "./road.mjs";
import { latestProof, markFor, openComplaint, PASS_MARK, proofProblem, saidYes, weakest } from "./records.mjs";
import { stepList } from "./steps.mjs";

export function boardText(ctx, state) {
  const rows = stepList(state);
  const row = rows.find((r) => r.id === state.step);
  const done = rows.filter((r) => state.done.some((d) => d.id === r.id)).length;
  const complaint = openComplaint(state);
  const out = { rows, row, done, complaint, ask: true };
  const say = (now, waits, why = "") => ({ ...out, now, waits, why, ask: waits !== NOTHING });
  if (missing(state.idea).length) return say("Say the idea", "Answer the questions about your idea.", "One clear idea comes before any building.");
  if (complaint) return say("Mending what you complained about", NOTHING, `"${complaint.words}"`);
  const seen = state.says.findLast((s) => s.kind === "complaint" && s.closed);
  const look = seen && !state.says.some((s) => s.at > seen.closed) ? `Look at the newest film. You said: "${seen.words.slice(0, 200)}" Is it good now?` : "";
  if (!row) {
    if (done === rows.length) return say("Finished", "Play it once more and say what the next game should be.");
    return say("Ready for the next step", "Ask your AI app for the next step.");
  }
  const proof = latestProof(state, row.id);
  const good = proof && !proofProblem(ctx, proof);
  const low = good && row.marks ? weakest(markFor(state, row.id, proof), row.marks) : null;
  const marked = !row.marks || low?.value >= PASS_MARK;
  let waits = NOTHING;
  const no = proof && state.says.findLast((s) => s.about === row.id && (s.kind === "yes" || s.kind === "no"));
  if (no?.kind === "no" && no.at >= proof.at) return say(row.title, NOTHING, `You said no: "${no.words.slice(0, 200)}" This is being changed, then you see it again.`);
  if (row.id === "plan") waits = `Read the ${isRunner(state.idea) && !oldRunner(state) ? "road pieces and speed stages" : "table of rooms"} and say yes, or what to change.`;
  else if (row.id === "phone" && !good) waits = "Play it on your phone. Send a picture and say how it felt.";
  else if (row.id === "players" && !good) waits = "Ask 3 friends to play, then bring back their play logs.";
  else if (row.id === "publish") waits = good ? (saidYes(state, row.id, proof.at) ? NOTHING : "Look at the folder director/page and say yes or no. LAST-STEPS.md says which buttons only you press.") : "Answer what is in your game (for the age questions) and where AI was used.";
  else if (row.yes && good && marked && !saidYes(state, row.id, proof.at)) waits = row.id === "hero" ? "Look at the designs and say which one: A, B, C or none." : row.id === "sound" ? "Play the newest film with the sound on and say yes or no: did you hear every hit, step and warning, and the music?" : `Look at the newest ${proof.files.some((f) => f.type === "film") ? "film" : "pictures"} and say yes or no.`;
  if (look && waits === NOTHING) waits = look;
  return say(row.title, waits, low && low.value < PASS_MARK ? "A mark is under 7, so this gets mended first." : row.why);
}

const NOTHING = "Nothing right now.";
