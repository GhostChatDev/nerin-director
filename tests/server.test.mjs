import assert from "node:assert/strict";
import { test } from "node:test";
import { serve, SERVER, tmpGame } from "./helpers.mjs";

test("answers initialize, tools/list and tools/call", async (t) => {
  const ask = serve(t, SERVER, ["--game", tmpGame(t)]);
  const hello = await ask("initialize", { protocolVersion: "2025-06-18" });
  assert.equal(hello.result.serverInfo.name, "nerin-director");
  assert.equal(hello.result.protocolVersion, "2025-06-18");
  const { tools } = (await ask("tools/list")).result;
  for (const name of ["start_game", "check_plan", "next_step"]) assert.ok(tools.some((x) => x.name === name), name);
  const called = await ask("tools/call", { name: "next_step", arguments: {} });
  assert.match(called.result.content[0].text, /start_game/);
  assert.equal((await ask("tools/call", { name: "nope" })).error.code, -32602);
  assert.equal((await ask("nope")).error.code, -32601);
});

test("tool descriptions are short: all under 6,000 characters, each under 600", async (t) => {
  const { tools } = (await serve(t, SERVER, ["--game", tmpGame(t)])("tools/list")).result;
  const size = (x) => x.description.length + Object.values(x.inputSchema.properties || {}).reduce((n, p) => n + (p.description || "").length, 0);
  for (const x of tools) assert.ok(size(x) <= 600, `${x.name}: ${size(x)}`);
  assert.ok(tools.reduce((n, x) => n + size(x), 0) < 6000);
});

test("without --game a tool says what to do", async (t) => {
  const called = await serve(t, SERVER)("tools/call", { name: "next_step", arguments: {} });
  assert.equal(called.result.isError, true);
  assert.match(called.result.content[0].text, /--game/);
});
