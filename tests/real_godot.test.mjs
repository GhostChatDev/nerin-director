// The real flow with the entries connect.mjs writes: Remi Studio makes the game, the skills add to it.
// Needs Godot 4.7: set NERIN_GODOT to it. Without it this test is skipped.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { entriesFor } from "../lib/connect_apps.mjs";
import { ctxFor, serve, tmpGame } from "./helpers.mjs";

const at = (env, ...places) => [process.env[env], ...places].find((p) => p && fs.existsSync(p));
const roots = {
  skills: at("NERIN_SKILLS", path.resolve("../ghost-game-skills")),
  comet: path.resolve("../comet-kit"),
  remi: at("NERIN_REMI", path.resolve("../remi-2d-and-3d-studio")),
  director: path.resolve("."),
};
const GODOT = process.env.NERIN_GODOT;
const skip = !GODOT ? "set NERIN_GODOT to Godot 4.7" : !(roots.skills && roots.remi) && "the other studios are not here";

test("studio op=new folder=godot, then add_feel_tricks and a film frame sheet", { skip, timeout: 600000 }, async (t) => {
  const game = tmpGame(t);
  ctxFor(game).change(() => {}); // director/ is there first, as in real life
  const entries = entriesFor("cursor", roots, { game, godot: GODOT });
  const start = (name) => {
    const e = entries[name];
    Object.assign(process.env, e.env);
    const ask = serve(t, e.args[0], e.args.slice(1), 400000);
    const hello = ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    return async (tool, args) => { await hello; const got = await ask("tools/call", { name: tool, arguments: args }); assert.ok(got.result, JSON.stringify(got.error)); return got.result; };
  };
  const remi = start("remi"), skills = start("ghost-game-skills");
  const ok = async (ask, tool, args) => {
    const got = await ask(tool, args);
    assert.ok(!got.isError, `${tool}: ${got.content[0].text}`);
    return got.content[0].text;
  };
  await ok(remi, "studio", { op: "new", kind: "side-action", folder: "godot" });
  assert.ok(fs.existsSync(path.join(game, "godot/project.godot")));
  await ok(skills, "add_feel_tricks", {});
  assert.ok(fs.existsSync(path.join(game, "godot/feel")));
  t.diagnostic((await ok(remi, "test", { op: "run" })).split("\n")[0]);
  t.diagnostic((await ok(remi, "look", { op: "move", move: ["jump"] })).slice(0, 200));
  const sheets = fs.readdirSync(path.join(game, "godot/look_film"), { recursive: true }).filter((f) => f.endsWith("film.png"));
  assert.ok(sheets.length, "a film.png frame sheet");
});
