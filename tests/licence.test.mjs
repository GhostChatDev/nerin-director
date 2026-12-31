// The licence is the owner's own words. Nobody changes them by the way.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { sha256 } from "../lib/records.mjs";
import { ROOT } from "./helpers.mjs";

test("LICENSE stands as the owner gave it, and the README names it", () => {
  const text = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8").replaceAll("\r\n", "\n");
  assert.equal(sha256(text), "26488d307681048d0a7f460151e17428ab3b2d5ad437041f82877db93d063a42");
  assert.match(fs.readFileSync(path.join(ROOT, "README.md"), "utf8"), /LICENSE/);
});
