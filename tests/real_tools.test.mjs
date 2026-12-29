// Every tool and skill a step names must exist in the real studios. Set NERIN_SKILLS, NERIN_COMET, NERIN_REMI
// to their folders; a studio that is not on this computer is skipped, and the test says so.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { everyRow, DIRECTOR_TOOLS } from "../lib/steps.mjs";
import { serve, tmpGame } from "./helpers.mjs";

const at = (env, ...places) => [process.env[env], ...places].find((p) => p && fs.existsSync(p));
const SCRATCH = "/tmp/claude-0/s/622488799123/scratchpad";
const SKILLS = at("NERIN_SKILLS", path.join(SCRATCH, "skills2"), path.resolve("../ghost-game-skills"));
const COMET = at("NERIN_COMET", path.join(SCRATCH, "ck-studio"), path.resolve("../comet-kit"));
const REMI = at("NERIN_REMI", "/home/user/remi-2d-and-3d-studio", path.resolve("../remi-2d-and-3d-studio"));
const used = (studio) => [...new Set(everyRow().flatMap((r) => r.use?.[studio] || []))];
const list = async (ask) => { await ask("initialize", { protocolVersion: "2025-03-26" }); return (await ask("tools/list")).result.tools; };

test("Ghost Game Skills tools and skills are real", { skip: !SKILLS && "not on this computer" }, async (t) => {
  const ask = serve(t, path.join(SKILLS, "mcp/server.mjs"), ["--game", tmpGame(t)]);
  const names = (await list(ask)).map((x) => x.name);
  for (const use of used("skills")) assert.ok(names.includes(use.split(" ")[0]), use);
  const skills = (await ask("tools/call", { name: "list_skills", arguments: {} })).result.content[0].text;
  for (const skill of new Set(everyRow().flatMap((r) => r.read || []))) assert.match(skills, new RegExp(`^${skill}:`, "m"), skill);
});

test("Comet Kit tools are real", { skip: !COMET && "not on this computer" }, async (t) => {
  const tools = await list(serve(t, path.join(COMET, "mcp/server.mjs"), ["--out", tmpGame(t)]));
  for (const use of used("comet")) {
    const [name, ...words] = use.split(" ");
    const tool = tools.find((x) => x.name === name);
    assert.ok(tool, use);
    for (const [key, value] of words.map((w) => w.split("="))) assert.ok(tool.inputSchema.properties[key]?.enum?.includes(value), use);
  }
});

test("Remi Studio tools, ops and kinds are real", { skip: !REMI && "not on this computer" }, async (t) => {
  const tools = await list(serve(t, path.join(REMI, "tools/godot/server.mjs")));
  for (const use of used("remi")) {
    const [name, ...words] = use.split(" ");
    const tool = tools.find((x) => x.name === name);
    assert.ok(tool, use);
    for (const w of words) {
      const [key, value] = w.split("=");
      if (key === "op") assert.ok(tool.inputSchema.properties.op.enum.includes(value), use);
      if (key === "kind") assert.ok(fs.existsSync(path.join(REMI, "starters", value, "starter.json")), use);
    }
  }
});

test("Director tools named by the steps are the planned ones", () => {
  for (const use of used("director")) assert.ok(DIRECTOR_TOOLS.includes(use.split(" ")[0]), use);
});
