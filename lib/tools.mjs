// Every tools/*.mjs file is one tool. Both doors, server.mjs (MCP) and studio.mjs (a command), run them through here.
import fs from "node:fs";
import { makeCtx } from "./ctx.mjs";
import { DIRECTOR_TOOLS } from "./steps.mjs";

const FOLDER = new URL("../tools/", import.meta.url);
const place = (name) => (DIRECTOR_TOOLS.indexOf(name) + 1 || 99);
export const TOOLS = [];
for (const file of fs.readdirSync(FOLDER).filter((f) => f.endsWith(".mjs")).sort((a, b) => place(a.slice(0, -4)) - place(b.slice(0, -4)))) {
  try {
    TOOLS.push((await import(new URL(file, FOLDER))).default);
  } catch (err) {
    console.error(`tools/${file} did not load: ${err.message}`);
  }
}

// One tool, run in one game folder: { text, isError }. It never throws.
// terminal: the caller is studio.mjs, so next_step prints whole commands.
export async function runTool(tool, args, game, { terminal = false } = {}) {
  let ctx;
  const said = (text, isError = false) => ({ text: [...(ctx?.notices || []), text].join("\n"), isError });
  try {
    ctx = Object.assign(makeCtx(game), { terminal });
    const got = await tool.run(args, ctx);
    return typeof got === "string" ? said(got, got.startsWith("NOT COUNTED")) : said(got.text, Boolean(got.isError));
  } catch (err) {
    return said(err.message, true);
  }
}
