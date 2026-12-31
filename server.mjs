#!/usr/bin/env node
// nerin-director: a local MCP server over stdio (Node 22, no packages, no AI call, no network).
// --game FOLDER is the only place it reads and writes. The same tools as a plain command: studio.mjs.
import readline from "node:readline";
import { runTool, TOOLS } from "./lib/tools.mjs";

console.log = console.info = console.error; // stdout belongs to the protocol

const i = process.argv.indexOf("--game");
const GAME = i > 0 ? process.argv[i + 1] : null;

// Every tool works in the game folder only, keeps the records there and never goes on the internet. No tool takes away a person's own file.
const HINTS = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

async function call(tool, args) {
  const { text, isError } = await runTool(tool, args, GAME);
  return { content: [{ type: "text", text }], ...(isError ? { isError } : {}) };
}

async function answer({ id, method, params }) {
  if (id === undefined || id === null) return;
  const send = (body) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, ...body }) + "\n");
  if (method === "initialize") return send({ result: { protocolVersion: params?.protocolVersion || "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "nerin-director", version: "0.1.0" }, instructions: "You lead a game with its owner. Call next_step and do that one step only. Never write a yes or words the person did not say." } });
  if (method === "ping") return send({ result: {} });
  if (method === "tools/list") return send({ result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema, annotations: HINTS })) } });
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
