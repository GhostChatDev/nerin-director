#!/usr/bin/env node
// nerin-director: a local MCP server over stdio (Node 22, no packages, no AI call, no network).
// --game FOLDER is the only place it reads and writes. Every tools/*.mjs file is one tool.
import fs from "node:fs";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { makeCtx } from "./lib/ctx.mjs";
import { DIRECTOR_TOOLS } from "./lib/steps.mjs";

console.log = console.info = console.error; // stdout belongs to the protocol

const i = process.argv.indexOf("--game");
const GAME = i > 0 ? process.argv[i + 1] : null;

const FOLDER = new URL("./tools/", import.meta.url);
const place = (name) => (DIRECTOR_TOOLS.indexOf(name) + 1 || 99);
const TOOLS = [];
for (const file of fs.readdirSync(FOLDER).filter((f) => f.endsWith(".mjs")).sort((a, b) => place(a.slice(0, -4)) - place(b.slice(0, -4)))) {
  try {
    TOOLS.push((await import(new URL(file, FOLDER))).default);
  } catch (err) {
    console.error(`tools/${file} did not load: ${err.message}`);
  }
}

async function call(tool, args) {
  let ctx;
  const text = (t, isError) => ({ content: [{ type: "text", text: [...(ctx?.notices || []), t].join("\n") }], ...(isError ? { isError } : {}) });
  try {
    ctx = makeCtx(GAME);
    const got = await tool.run(args, ctx);
    return typeof got === "string" ? text(got) : text(got.text, got.isError);
  } catch (err) {
    return text(err.message, true);
  }
}

async function answer({ id, method, params }) {
  if (id === undefined || id === null) return;
  const send = (body) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, ...body }) + "\n");
  if (method === "initialize") return send({ result: { protocolVersion: params?.protocolVersion || "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "nerin-director", version: "0.1.0" }, instructions: "You lead a game with its owner. Call next_step and do that one step only. Never write a yes or words the person did not say." } });
  if (method === "ping") return send({ result: {} });
  if (method === "tools/list") return send({ result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
  if (method !== "tools/call") return send({ error: { code: -32601, message: `Method not found: ${method}` } });
  const tool = TOOLS.find((t) => t.name === params?.name);
  if (!tool) return send({ error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
  const args = params.arguments;
  send({ result: await call(tool, args && typeof args === "object" && !Array.isArray(args) ? args : {}) });
}

// one call at a time, in the order they came
let queue = Promise.resolve();
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  queue = queue.then(async () => {
    try {
      await answer(JSON.parse(line));
    } catch {
      process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}\n');
    }
  });
});
