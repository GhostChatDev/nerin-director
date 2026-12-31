#!/usr/bin/env node
// The same tools as server.mjs, one plain command at a time, for coding agents that have a terminal and no MCP (Ghost Code first).
//   node studio.mjs                              the tools in short
//   node studio.mjs help TOOL                    one tool and what it takes
//   node studio.mjs TOOL '{"json": 1}'           run it; the game is the folder you are in
//   node studio.mjs TOOL @args.json              a long or many-quoted input from a file
//   node studio.mjs TOOL ... --game FOLDER       another game folder
// It writes only in the game folder: this studio may lie in a read-only place.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeCtx } from "./lib/ctx.mjs";
import { runTool, TOOLS } from "./lib/tools.mjs";
import { plain } from "./lib/words.mjs";

const MOST = 5500; // letters: Ghost Code reads about 6,000 of a command's output
const HOME = path.dirname(fileURLToPath(import.meta.url));
const words = process.argv.slice(2);
const at = words.indexOf("--game");
const given = at >= 0 ? words.splice(at, 2)[1] : ".";
const [name, input, ...more] = words;

function say(text, code = 0) {
  if (text.length > MOST) {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nerin-")), "answer.txt");
    fs.writeFileSync(file, text);
    // Between two lines: half a command pasted into a terminal does something else.
    // The Director's own lines at the end are the way out of the step: they are always shown.
    const last = text.lastIndexOf("\nNerin Director:\n"), tail = last > 0 && text.length - last < MOST / 2 ? text.slice(last) : "";
    const room = MOST - tail.length, end = text.lastIndexOf("\n", room);
    text = `${text.slice(0, end > 0 ? end : room)}${tail ? `\n(Commands are left out here: read them in the file named at the end.)${tail.trimEnd()}` : ""}\n... the rest is in ${file}`;
  }
  process.stdout.write(`${text}\n`);
  process.exitCode = code;
}

function argsOf(raw) {
  if (raw === undefined) return {};
  if (raw.startsWith("@") && !fs.existsSync(raw.slice(1))) throw new Error(`There is no file ${raw.slice(1)}. Write the JSON into it first. What goes in it: help ${name}`);
  const text = raw.startsWith("@") ? plain(fs.readFileSync(raw.slice(1))) : raw;
  let got;
  try { got = JSON.parse(text); } catch { throw new Error(`This is not JSON. Put it in a file and write: ${name} @args.json`); }
  if (!got || typeof got !== "object" || Array.isArray(got)) throw new Error('The input is one JSON object, like {"title": "Lamp Road"}.');
  return got;
}

const tool = TOOLS.find((t) => t.name === (name === "help" ? input : name));
if (!name || (name === "help" && !input)) {
  say(["Nerin Director leads and judges while you make a game. Begin with: next_step", ...TOOLS.map((t) => `- ${t.name}: ${t.description}`),
    "Run: node studio.mjs TOOL '{json}' (or @args.json), from the game folder. What a tool takes: node studio.mjs help TOOL"].join("\n"));
} else if (!tool) say(`There is no tool ${JSON.stringify(name === "help" ? input : name)}. There are: ${TOOLS.map((t) => t.name).join(", ")}.`, 1);
else if (name === "help") say(`${tool.name}: ${tool.description}\n${JSON.stringify(tool.inputSchema)}`);
else if (more.length) say("Too many words. The JSON stands between single quotes, or in a file: @args.json", 1);
else {
  try {
    if (!given) throw new Error("--game needs the folder of your game after it. It is empty here.");
    const game = path.resolve(given), real = fs.existsSync(game) ? fs.realpathSync(game) : game;
    if (real === HOME || real.startsWith(HOME + path.sep)) throw new Error("This is the studio's own folder. Go to your game's folder first, or add --game FOLDER.");
    // The words and marks of the last step still stand in their file: pasted too early they would be saved once more.
    if (["person_says", "save_mark"].includes(name) && input?.startsWith("@")) {
      const state = makeCtx(game).read(), last = [...state.says, ...state.marks].map((e) => Date.parse(e.at)).sort((a, b) => b - a)[0] ?? 0;
      const want = argsOf(input), same = name === "person_says" ? state.says.some((e) => e.words === want.words && e.kind === want.kind) : state.marks.some((e) => e.judge === want.judge && JSON.stringify(e.marks) === JSON.stringify(want.marks) && e.note === want.note);
      if (same && fs.statSync(input.slice(1)).mtimeMs < last) throw new Error(`${input.slice(1)} still holds what was saved the last time. Write what was said now into it first, also when the words are the same.`);
    }
    const { text, isError } = await runTool(tool, argsOf(input), game, { terminal: true });
    say(isError ? text : `${text}${["next_step", "start_game"].includes(name) ? "\n(The records are files in director/. Commit them with the game, so they are still there next time.)" : ""}`, isError ? 1 : 0);
  } catch (err) { say(err.message, 1); }
}
