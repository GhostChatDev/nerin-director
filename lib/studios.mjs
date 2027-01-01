// Where the four studios are for an agent with a terminal, and director/STUDIOS.md, the page of their commands.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectOf, Stop, STUDIOS } from "./connect_apps.mjs";
import { q, run } from "./commands.mjs";
import { inside } from "./paths.mjs";
import { writeWhole } from "./state.mjs";

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PAGE = "director/STUDIOS.md", PLACES = "director/studios.json";
const MARK = "<!-- written by connect.mjs ghost-code -->";

// Where connect said last time that the studios of this game are.
export function writtenRoots(game) {
  try { return JSON.parse(fs.readFileSync(path.join(game, PLACES), "utf8")) ?? {}; } catch { return {}; }
}

// The folder of each studio: the one connect wrote down, else next to the Director, else where connect fetches to.
export function studioRoots(game) {
  const kept = writtenRoots(game);
  const there = (dir, s) => typeof dir === "string" && fs.existsSync(path.join(dir, s.door));
  return Object.fromEntries(Object.entries(STUDIOS).map(([id, s]) => {
    if (id === "director") return [id, HERE];
    const repos = [s.repo, ...(s.light ? [s.light] : [])];
    const places = [kept[id], ...repos.flatMap((repo) => [path.join(HERE, "..", repo), path.join(os.homedir(), ".nerin-director", "studios", repo)]),
      ...(s.light ? [path.join(os.homedir(), ".remi-studio", "studio")] : [])];
    return [id, places.find((dir) => there(dir, s)) ?? null];
  }));
}

function page(game, roots) {
  const project = projectOf(game), at = (id) => run(roots, id);
  const comet = `--out ${q(path.join(game, "comet"))} --project ${q(project)}`;
  const studios = [
    ["Comet Kit", "comet", `TOOL '{json}' ${comet}`, `list_heroes '{}' ${comet}`],
    ["Ghost Game Skills", "skills", `TOOL '{json}' --game ${q(project)}`, `recommend_skills '{"task":"my boss fight feels weak"}' --game ${q(project)}`],
    ["Remi Studio", "remi", `TOOL OP key=value --project ${q(project)}`, "help studio new"],
    ["Nerin Director", "director", `TOOL '{json}' --game ${q(game)}`, `next_step --game ${q(game)}`],
  ];
  return [MARK, "# The four studios, as commands",
    "These paths are of this computer. On another one, run connect.mjs ghost-code again.",
    "Begin with the Director's next_step: it prints the commands of the step. `help TOOL` says what a tool takes (Remi: `help TOOL OP`).",
    ...studios.flatMap(([title, id, form, tried]) => ["", `## ${title}`, `Form: ${at(id)} ${form}`, "For example:", "", `  ${at(id)} ${tried}`]),
    "",
  ].join("\n");
}

// Writes the page (roots null: takes it out). A STUDIOS.md this did not write is left alone.
export function writePage(game, roots, write) {
  const file = inside(game, PAGE), places = inside(game, PLACES);
  const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (old !== null && !old.startsWith(MARK)) throw new Stop(`${PAGE} is your own, so it is left alone`);
  if (!roots) {
    if (write) for (const f of [file, places]) fs.rmSync(f, { force: true });
    return [`\nGhost Code: ${write ? "took out" : "I take out"} ${PAGE}.`];
  }
  const text = page(game, roots);
  if (write) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeWhole(file, text);
    writeWhole(places, `${JSON.stringify(roots, null, 2)}\n`);
  }
  return [`\nGhost Code: ${file}`, text, write ? "  Saved." : ""];
}
