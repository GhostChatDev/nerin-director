// The public page of the Director (docs/index.html): it has what it names, loads nothing from other places, and says what is so.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { APPS } from "../lib/connect_apps.mjs";
import { ROOT } from "./helpers.mjs";

const at = (...p) => path.join(ROOT, "docs", ...p);
const page = fs.readFileSync(at("index.html"), "utf8");
const steps = JSON.parse(fs.readFileSync(path.join(ROOT, "steps.json"), "utf8")).steps;

test("every picture, film and letter the page names is there, and nothing lies there unused", () => {
  const named = [...page.matchAll(/(?:src|href|poster)="(page\/[^"]+)"|url\((page\/[^)]+)\)/g)].map((m) => m[1] ?? m[2]);
  const slate = [...page.matchAll(/^\["[^"]+","[^"]+","([\w-]+)"/gm)].map((m) => `page/img/${m[1]}.webp`);
  assert.equal(slate.length, steps.length, "the slate has every step");
  for (const file of new Set([...named, ...slate])) assert.ok(fs.existsSync(at(file)), file);
  for (const img of fs.readdirSync(at("page/img"))) assert.ok([...named, ...slate].includes(`page/img/${img}`), `${img} is used`);
});

test("the page loads nothing from other places", () => {
  assert.doesNotMatch(page, /(?:src|poster)="(?:https?:)?\/\/|url\((?:https?:)?\/\/|@import|rel="(?:stylesheet|preconnect)"/);
  for (const [, url] of page.matchAll(/<a [^>]*href="(https?:[^"]+)"/g)) assert.match(url, /^https:\/\/github\.com\/GhostChatDev\/nerin-director$/);
});

test("the steps that wait for a yes on the slate are those that wait for one in the Director", () => {
  const kinds = [...page.matchAll(/^\["([^"]+)","[^"]+","[\w-]+","([\w+]+)"/gm)];
  steps.forEach((s, i) => {
    if (s.id === "idea") return; // the first words are the person's own
    assert.equal(kinds[i][2] === "yes" || kinds[i][2] === "mark+", !!s.yes, `${s.id}: ${kinds[i][1]}`);
  });
});

test("the start lines name apps that connect knows, and strangers are told about the closed studio", () => {
  assert.match(page, /connect\.mjs claude-code --game/);
  for (const app of ["claude-code", "cursor", "vscode", "claude-desktop"]) assert.ok(Object.hasOwn(APPS, app) && page.includes(app), app);
  assert.match(page, /Ghost Game Skills is not open to everyone yet/);
});
