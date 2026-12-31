// phone.mjs with a real browser, on two small pages: one that answers a tap, one that stops with an error. Skipped where no browser is.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ROOT, tmpGame } from "./helpers.mjs";

const PAGE = (body) => `<!doctype html><meta name=viewport content="width=device-width"><style>body{margin:0;background:linear-gradient(red,blue 40%,lime);height:100vh}</style><body><script>${body}</script>`;
const run = (game) => spawnSync(process.execPath, [path.join(ROOT, "phone.mjs"), "--game", game], { encoding: "utf8", timeout: 120_000 });

test("a build that answers is let through, one that stops with an error is not", (t) => {
  for (const [body, ok] of [["addEventListener('touchstart',()=>{document.body.style.background='linear-gradient(gold,black)'})", true], ["throw new Error('it stopped')", false]]) {
    const game = tmpGame(t);
    fs.mkdirSync(path.join(game, "build"));
    fs.writeFileSync(path.join(game, "build/index.html"), PAGE(body));
    const out = run(game);
    if (/I found no Chrome/.test(out.stderr)) return t.skip("no browser here");
    const said = JSON.parse(fs.readFileSync(path.join(game, "director/phone/phone.json"), "utf8"));
    assert.equal(said.ok, ok, JSON.stringify(said));
    assert.equal(out.status, ok ? 0 : 1);
    if (!ok) assert.match(said.says, /it stopped/);
    assert.ok(fs.existsSync(path.join(game, "director/phone/tall-2-tapped.png")));
  }
  return undefined;
});
