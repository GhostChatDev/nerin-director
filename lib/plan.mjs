// The idea and the plan: what is asked, and how director/GAME.md and ROOMS.md look and are read. A runner has ROAD.md (road.mjs).
import { isRunner, roadPart, roadMd } from "./road.mjs";

export const KINDS = ["action", "adventure", "castle", "duel", "runner", "run-shoot", "rhythm"];
export const DIMENSIONS = ["2d", "3d"];

// In the order they are asked.
export const QUESTIONS = [
  { key: "kind", label: "Kind", ask: "What kind of game?", choices: KINDS.join(", "), only: KINDS, same: { platformer: "action", platform: "action", "side-scroller": "action", "endless-runner": "runner", metroidvania: "castle", fighting: "duel", "run-and-gun": "run-shoot", "run-and-shoot": "run-shoot", shooter: "run-shoot", music: "rhythm" } },
  { key: "dimension", label: "2D or 3D", ask: "2D or 3D?", choices: "2d (easier for a first game), 3d", only: DIMENSIONS },
  { key: "hero", label: "Hero", ask: "Who is the hero?", choices: "a child with a lantern, a small robot, an old fisher, or your own" },
  { key: "tool", label: "Tool", ask: "What does the hero fight and move with?", choices: "a staff, a rope with a hook, a big brush, or your own" },
  { key: "world", label: "World", ask: "Where does it happen?", choices: "a night market, a frozen harbour, a garden in the clouds, or your own" },
  { key: "feeling", label: "Feeling", ask: "What should the player feel, in a few words?", choices: "calm, fast, spooky, funny, brave" },
  { key: "style", label: "Art style", ask: "Which art style?", choices: "pixel art, smooth 3d shapes (Comet Kit draws these two), or your own (then someone else draws it)" },
];
export const missing = (idea) => QUESTIONS.filter((q) => !idea?.[q.key]);

export const line = (v, max = 300) => String(v ?? "").replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, " ").trim().slice(0, max);
const cell = (v) => line(v, 200).replaceAll("|", "/");
// A list, or one line of things with commas between them.
const list = (v) => (Array.isArray(v) ? v : String(v ?? "").split(/[,;\n]/)).map((x) => line(x, 100)).filter(Boolean).slice(0, 12);
const minutes = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return n > 0 ? n : ""; };

export const planPart = (args) => ({
  ...roadPart(args),
  ...(args.jobs && { jobs: list(args.jobs) }),
  ...(args.foes && { foes: list(args.foes) }),
  ...(args.boss !== undefined && { boss: line(args.boss) }),
  ...(args.ending !== undefined && { ending: line(args.ending) }),
  ...(Array.isArray(args.rooms) && {
    rooms: args.rooms.slice(0, 40).map((r) => ({ what: cell(r?.what), trick: cell(r?.trick), foes: cell(r?.foes), minutes: minutes(r?.minutes) })),
  }),
});

const bullets = (items) => (items?.length ? items : [""]).map((x) => `- ${x}`).join("\n");

// The fields that are only a suggestion, not the person's words. In the order they are shown.
export const FIELDS = [...QUESTIONS.map((q) => [q.key, q.label]), ["title", "Title"], ["jobs", "Jobs"], ["foes", "Foes"], ["boss", "Boss"], ["ending", "Ending"], ["rooms", "Rooms"], ["pieces", "Road pieces"], ["stages", "Speed stages"]];
const suggested = (i, road) => FIELDS.filter(([k]) => i.suggested?.includes(k)).map(([k, label]) => (k === "ending" && road ? "What ends a run" : label)).join(", ");

export const gameMd = (i, road = isRunner(i)) => `# ${i.title || "My game"}

${QUESTIONS.map((q) => `${q.label}: ${i[q.key]}`).join("\n")}

The tool's jobs:
${bullets(i.jobs)}

${road ? "In the way" : "Foes"}:
${bullets(i.foes)}

${road ? `What ends a run: ${i.ending || ""}` : `Boss: ${i.boss || ""}\nHow it ends: ${i.ending || ""}`}
${suggested(i, road) ? `\nSuggested for you, not your words: ${suggested(i, road)}.\n` : ""}`;

export const roomsMd = (i) => `# Rooms

One row for each room. The last row is the boss room.

| Room | What happens | Its own trick | Foes | Minutes |
|---|---|---|---|---|
${(i.rooms || []).map((r, n) => `| ${n + 1} | ${r.what} | ${r.trick} | ${r.foes} | ${r.minutes} |`).join("\n")}
`;

// The plan file of this kind of game, as the idea says it.
export const planMd = (i, road) => (road ? roadMd(i) : roomsMd(i));

// Reads what is in the files now, also after a person changed them.
export function readPlan(game, rooms) {
  const rows = String(game).replaceAll("**", "").split(/\r?\n/).map((r) => r.trim());
  const value = (label) => {
    const row = rows.find((r) => r.toLowerCase().startsWith(`${label.toLowerCase()}:`));
    return row ? row.slice(label.length + 1).trim() : "";
  };
  const under = (label) => {
    const at = rows.findIndex((r) => r.toLowerCase() === `${label.toLowerCase()}:`);
    const out = [];
    for (let n = at + 1; at >= 0 && n < rows.length && /^[-*]/.test(rows[n]); n++) out.push(rows[n].slice(1).trim());
    return out.filter(Boolean);
  };
  return {
    title: (rows.find((r) => r.startsWith("# ")) || "# ").slice(2),
    tool: value("Tool"), world: value("World"), style: value("Art style"),
    feeling: value("Feeling"), hero: value("Hero"), boss: value("Boss"), ending: value("How it ends") || value("What ends a run"),
    jobs: under("The tool's jobs"), foes: under("Foes").concat(under("In the way")),
    rooms: String(rooms).split(/\r?\n/).filter((r) => /^\|\s*\d/.test(r)).map((r) => {
      const [n, what, trick, foes, minutes] = r.split("|").slice(1).map((c) => c.trim());
      return { n, what, trick: trick || "", foes, minutes: parseFloat(String(minutes).replace(",", ".")) };
    }),
  };
}

// The idea as director/GAME.md says it now: what the person wrote there wins over the record.
export function shownIdea(ctx, idea) {
  const text = ctx.readText("director/GAME.md");
  if (text === null) return idea;
  const now = readPlan(text, "");
  const out = { ...idea };
  for (const key of ["title", "hero", "tool", "world", "feeling", "style", "boss"]) if (now[key]) out[key] = now[key];
  return out;
}

// What the plan's own files say about the rooms (or the tool) of this step, in one line. "" when they say nothing about it.
export function saysPlan(ctx, state, row) {
  if (!state.plan || state.plan.road) return "";
  const rooms = row.id === "first-room" ? [1] : row.rooms ?? [];
  if (!rooms.length && row.id !== "grayboxes") return "";
  const plan = readPlan(ctx.readText("director/GAME.md") ?? "", ctx.readText("director/ROOMS.md") ?? "");
  if (!rooms.length) return plan.jobs.length ? `The plan says: the tool's jobs are ${plan.jobs.map((j) => line(j, 80)).join(", ")}. The first of them is what has to be yours here.` : "";
  const said = rooms.map((n) => plan.rooms[n - 1] && `room ${n}: ${line(plan.rooms[n - 1].what, 160)}; its own trick: ${line(plan.rooms[n - 1].trick, 160)}; foes: ${line(plan.rooms[n - 1].foes, 100)}`).filter(Boolean);
  return said.length ? `The plan says: ${said.join(". ").replace(/\. room/g, ". Room")}${row.id === "boss" && plan.boss ? `; the boss: ${line(plan.boss, 100)}` : ""}.` : "";
}
