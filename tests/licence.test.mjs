// The licence is the owner's own words. Nobody changes them by the way.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { sha256 } from "../lib/records.mjs";
import { ROOT } from "./helpers.mjs";

test("LICENSE stands as the owner gave it, and the README names it", () => {
  const text = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8").replaceAll("\r\n", "\n");
  assert.equal(sha256(text), "9ddb570e475f3f0c940014c554fb38312edd2d0106f2f530721d0f4bb91ee539");
  assert.match(fs.readFileSync(path.join(ROOT, "README.md"), "utf8"), /LICENSE/);
});
