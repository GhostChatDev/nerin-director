import { sha256 } from "../lib/records.mjs";
import { gameMd, line, missing, planPart, QUESTIONS, roomsMd } from "../lib/plan.mjs";

const str = { type: "string" };
const strs = { type: "array", items: str };

export default {
  name: "start_game",
  description: "Start a game or add to its idea and plan. Send what the person said; ask what comes back. Writes director/GAME.md and ROOMS.md; never over a person's text.",
  inputSchema: {
    type: "object",
    properties: {
      title: str, hero: str, tool: str, world: str, feeling: { ...str, description: "one short line" }, style: str, kind: str,
      dimension: { ...str, description: "2d or 3d" },
      jobs: { ...strs, description: "what the tool does, 3 or more" }, foes: strs, boss: str, ending: str,
      rooms: { type: "array", description: "all rooms, boss room last", items: { type: "object", properties: { what: str, trick: str, foes: str, minutes: { type: "number" } } } },
    },
  },
  run(args, ctx) {
    const bad = [];
    const idea = ctx.change((state) => {
      for (const q of QUESTIONS) {
        if (args[q.key] === undefined) continue;
        const value = line(args[q.key]);
        const kept = q.only ? value.toLowerCase() : value;
        if (!q.only || q.only.includes(kept)) state.idea[q.key] = kept;
        else bad.push(q.key);
      }
      if (args.title !== undefined) state.idea.title = line(args.title, 80);
      Object.assign(state.idea, planPart(args));
      return state.idea;
    });
    const gaps = missing(idea);
    if (gaps.length) {
      return [
        `Ask the person these, then call start_game with the answers. ${gaps.length > 3 ? "More will follow." : "These are the last."}`,
        ...gaps.slice(0, 3).map((q, n) => `${n + 1}. ${q.ask}${bad.includes(q.key) ? " (pick one of the choices)" : ""} Choices: ${q.choices}.`),
      ].join("\n");
    }
    // A file is filled again only while it is exactly what the Director wrote.
    const said = ctx.change((state) => Object.entries({ "director/GAME.md": gameMd(idea), "director/ROOMS.md": roomsMd(idea) }).map(([rel, text]) => {
      const there = ctx.readText(rel);
      if (there === text) return `${rel} is up to date.`;
      if (there === null) ctx.writeNew(rel, text);
      else if (sha256(there) === state.written[rel]) ctx.writeOwn(rel, text);
      else return `I kept your ${rel}: it has a person's own text. Change that file itself.`;
      state.written[rel] = sha256(text);
      return `Wrote ${rel}.`;
    }));
    return [...said, "Fill what is still empty (jobs, foes, boss, ending, rooms) with the person, then call check_plan."].join("\n");
  },
};
