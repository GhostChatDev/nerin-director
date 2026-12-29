import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { makeCtx } from "../lib/ctx.mjs";

export const SERVER = fileURLToPath(new URL("../server.mjs", import.meta.url));
export const ROOT = path.dirname(SERVER);

export function tmpGame(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "nerin-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export const ctxFor = (game) => makeCtx(game);

export const IDEA = {
  title: "Lamp Road", hero: "a small lamp keeper", tool: "a long hook pole", world: "a windy hill town at dusk",
  feeling: "calm, then brave", style: "paper cut-out", kind: "action", dimension: "2d",
};
export const PLAN = {
  jobs: ["hits", "pulls things closer", "swings over gaps"], foes: ["wet crows", "rope crabs"], boss: "the bell diver",
  ending: "the lamps of the town come on",
  rooms: [1, 2, 3, 4, 5].map((n) => ({ what: `room ${n} happens`, trick: `trick ${n}`, foes: "wet crows", minutes: 2 })),
};

// One MCP server, asked line by line. Returns a function (method, params) -> answer.
export function serve(t, script, args = [], wait = 20000) {
  const child = spawn(process.execPath, [script, ...args], { stdio: ["pipe", "pipe", "ignore"] });
  t.after(() => child.kill());
  const waiting = new Map();
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
  });
  let n = 0;
  return (method, params) => new Promise((resolve, reject) => {
    const id = ++n;
    const timer = setTimeout(() => reject(new Error(`no answer to ${method}`)), wait);
    waiting.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}
