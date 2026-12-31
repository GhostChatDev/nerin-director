import { readPlan } from "../lib/plan.mjs";
import { planFile, readRoad, roadPlanned, roadProblems } from "../lib/road.mjs";
import { sha256 } from "../lib/records.mjs";

// Names everyone knows from other games. Code cannot know them all.
const TAKEN = ["mario", "zelda", "sonic the hedgehog", "pikachu", "pokemon", "metroid", "samus", "mega man", "megaman", "castlevania", "minecraft", "kratos", "lara croft", "hollow knight", "cuphead"];
// Known from a game, and also ordinary names and words: said, never refused.
const ALSO = ["luigi", "sonic", "kirby", "steve"];
const named = (p) => [p.title, p.hero, p.boss, ...p.foes].join(" | ").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const among = (words, p) => words.filter((w) => new RegExp(`\\b${w}\\b`).test(named(p)));

export const planHash = (ctx, state) => sha256(`${ctx.readText("director/GAME.md")}\0${ctx.readText(planFile(roadPlanned(ctx, state)))}`.replaceAll("\r\n", "\n"));

export function problems(p) {
  const out = [];
  if (!p.feeling) out.push("The feeling is missing. Say in one short line what the player should feel.");
  else if (p.feeling.length > 80 || /[^.\s][.!?]\s+\p{Lu}/u.test(p.feeling)) out.push("Put the feeling in one short line: one sentence, at most 80 letters.");
  if (new Set(p.jobs.map((j) => j.toLowerCase())).size < 3) out.push("The tool needs at least 3 jobs, for example: hit, pull, swing.");
  out.push(...(p.pieces ? roadProblems(p) : roomProblems(p)));
  for (const word of among(TAKEN, p)) out.push(`"${word}" belongs to another game. Give it your own name.`);
  return out;
}

function roomProblems(p) {
  const out = [];
  if (p.rooms.length < 3) out.push("ROOMS.md needs at least 3 rooms: a first room, one between, and the boss room.");
  const tricks = new Map();
  p.rooms.forEach((r, i) => {
    const n = i + 1;
    if (!r.trick) out.push(`Room ${n} has no trick of its own.`);
    else if (tricks.has(r.trick.toLowerCase())) out.push(`Room ${tricks.get(r.trick.toLowerCase())} and room ${n} have the same trick. Each room needs its own.`);
    else tricks.set(r.trick.toLowerCase(), n);
    if (!(r.minutes > 0)) out.push(`Room ${n} has no minutes.`);
  });
  const total = Math.round(100 * p.rooms.reduce((sum, r) => sum + (r.minutes > 0 ? r.minutes : 0), 0)) / 100;
  if (total > 10) out.push(`The rooms add up to ${total} minutes. A first game is at most 10 minutes.`);
  if (p.foes.length < 2) out.push("Name at least 2 kinds of foe.");
  if (!p.boss) out.push("There is no boss. Say who waits in the last room.");
  if (!p.ending) out.push("Say how it ends.");
  return out;
}

// What is wrong with the plan as its files say it now; null: there is none.
export function planProblems(ctx, state) {
  const runner = roadPlanned(ctx, state), game = ctx.readText("director/GAME.md"), table = ctx.readText(planFile(runner));
  return game === null || table === null ? null : problems(runner ? { ...readPlan(game, ""), ...readRoad(table) } : readPlan(game, table));
}

export default {
  name: "check_plan",
  description: "Check director/GAME.md and ROOMS.md (a runner: ROAD.md) by code: PASS or FAIL with what to mend. Run it after every change of the plan.",
  inputSchema: { type: "object", properties: {} },
  run(args, ctx) {
    const before = ctx.read(), runner = roadPlanned(ctx, before);
    const game = ctx.readText("director/GAME.md");
    const table = ctx.readText(planFile(runner));
    if (game === null || table === null) return "FAIL\nThere is no plan yet. Call start_game first.";
    const plan = runner ? { ...readPlan(game, ""), ...readRoad(table) } : readPlan(game, table);
    const found = problems(plan);
    // A FAIL keeps the last PASS: its hash no longer matches, and the number of rooms stays known.
    if (!found.length) ctx.change((state) => { // the same plan keeps its time, so a yes said to it still counts
      const hash = planHash(ctx, before);
      const agreed = state.plan?.agreed ?? (state.done.some((d) => d.id === "plan") ? state.plan?.hash : null); // the plan the person said yes to
      state.plan = { passedAt: state.plan?.hash === hash ? state.plan.passedAt : ctx.now(), hash, rooms: (runner ? plan.pieces : plan.rooms).length, ...(runner && { road: true }), ...(agreed && { agreed }) }; });
    if (found.length) return ["FAIL", ...found.map((p) => `- ${p}`)].join("\n");
    const also = among(ALSO, plan);
    return `PASS\nThe plan has what code can check. Code cannot tell if it is fun, or know every name that is taken. Show the ${runner ? "road pieces and speed stages" : "table of rooms"} (${planFile(runner)}) to the person and ask. Keep their own answer with person_says (about: plan), then call next_step.${also.length ? `\n${also.map((w) => `"${w}"`).join(", ")}: known from another game, and an ordinary name too. Ask whether theirs is somebody else.` : ""}`;
  },
};
