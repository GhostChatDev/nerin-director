import { untouched } from "../lib/own.mjs";
import { sha256 } from "../lib/records.mjs";
import { FIELDS, gameMd, line, missing, planMd, planPart, QUESTIONS } from "../lib/plan.mjs";
import { planFile, roadPlanned } from "../lib/road.mjs";

const str = { type: "string" };
const strs = { type: "array", items: str };

export default {
  name: "start_game",
  description: "Start a game or add to its idea and plan. Send what the person said; ask what comes back. Writes director/GAME.md and ROOMS.md (runner: ROAD.md); never over a person's text.",
  inputSchema: {
    type: "object",
    properties: {
      title: str, hero: str, tool: str, world: str, feeling: { ...str, description: "one short line" }, style: str, kind: str,
      dimension: { ...str, description: "2d or 3d" },
      jobs: { ...strs, description: "what the tool does, 3 or more" }, foes: strs, boss: str, ending: str,
      suggested: { ...strs, description: "fields YOU made up or chose for them (hero, world, boss, foes, rooms ...)" },
      pieces: { type: "array", description: "runner: road pieces", items: { type: "object", properties: { what: str, trick: str } } },
      stages: { type: "array", description: "runner: speed stages", items: { type: "object", properties: { metres: { type: "number" }, speed: { type: "number" } } } },
      rooms: { type: "array", description: "all rooms, boss room last", items: { type: "object", properties: { what: str, trick: str, foes: str, minutes: { type: "number" } } } },
    },
  },
  run(args, ctx) {
    const bad = [], read = [];
    const idea = ctx.change((state) => {
      for (const q of QUESTIONS) {
        if (args[q.key] === undefined) continue;
        const value = line(args[q.key]);
        const word = q.only ? value.toLowerCase() : value;
        const known = q.only?.filter((k) => new RegExp(`\\b${k}\\b`).test(word)) ?? []; // "action, with fights and jumps"
        const kept = known.length === 1 ? known[0] : q.same?.[word.replace(/[\s-]+/g, "-")] ?? word.replace(/[\s-]+/g, q.only ? "-" : "$&"); // another word for the same thing
        if (!q.only || q.only.includes(kept)) {
          state.idea[q.key] = kept;
          if (q.only && kept !== word) read.push(`I read ${JSON.stringify(value)} as the ${q.key} ${kept}. Wrong? Send one of: ${q.only.join(", ")}.`);
        }
        else bad.push(q.key);
      }
      if (args.title !== undefined) state.idea.title = line(args.title, 80);
      const plan = planPart(args);
      Object.assign(state.idea, plan);
      // A field sent again without being named as a suggestion is now the person's own.
      const mine = Array.isArray(args.suggested) ? args.suggested.filter((k) => FIELDS.some(([f]) => f === k)) : [];
      const sent = FIELDS.map(([k]) => k).filter((k) => args[k] !== undefined);
      state.idea.suggested = [...(state.idea.suggested || []).filter((k) => !sent.includes(k)), ...mine];
      return state.idea;
    });
    const gaps = missing(idea);
    if (gaps.length) {
      return [
        ...read,
        `Ask the person these, then call start_game with the answers. ${gaps.length > 3 ? "More will follow." : "After these comes the plan: jobs, foes, boss, ending, rooms."}`,
        "Offer choices that fit what they already said; these are only examples. If they say 'you choose', choose, and name those fields in suggested.",
        ...gaps.slice(0, 3).map((q, n) => `${n + 1}. ${q.ask}${bad.includes(q.key) ? " (send exactly one of these words)" : ""} Choices: ${q.choices}.`),
      ].join("\n");
    }
    // A file is filled again only while it is exactly what the Director wrote.
    // One record for each file, so that a stop half way does not turn our own file into "a person's text".
    const road = roadPlanned(ctx, ctx.read());
    // GAME.md of a runner planned in rooms keeps its boss: it is written as it was then.
    const said = Object.entries({ "director/GAME.md": gameMd(idea, road), [planFile(road)]: planMd(idea, road) }).map(([rel, text]) => ctx.change((state) => {
      const there = ctx.readText(rel);
      if (there === text) return `${rel} is up to date.`;
      if (there === null) ctx.writeNew(rel, text);
      else if (untouched(there, state.written[rel])) ctx.writeOwn(rel, text);
      else return `I kept your ${rel}: it has a person's own text. Change that file itself.`;
      state.written[rel] = sha256(text);
      return `Wrote ${rel}.`;
    }));
    const wants = road ? { jobs: "jobs", foes: "foes (things in the way)", ending: "ending (what ends a run)", pieces: "pieces", stages: "stages" } : { jobs: "jobs", foes: "foes", boss: "boss", ending: "ending", rooms: "rooms" };
    const open = Object.keys(wants).filter((k) => !idea[k]?.length).map((k) => wants[k]);
    return [...read, ...said, open.length ? `Fill what is still empty (${open.join(", ")}) with the person, then call check_plan.` : "Nothing is empty. Call check_plan."].join("\n");
  },
};
