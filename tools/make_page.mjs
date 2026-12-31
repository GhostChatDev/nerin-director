import fs from "node:fs";
import path from "node:path";
import { buildFiles } from "../lib/build.mjs";
import { AGE, checkPage, starter } from "../lib/page.mjs";
import { line } from "../lib/plan.mjs";
import { godotDir } from "../lib/project.mjs";
import { sha256 } from "../lib/records.mjs";
import { zip } from "../lib/zip.mjs";

const PAGE = "director/page.json";
const OUT = "director/page";
const MARK = { true: "OK     ", false: "MISSING", look: "LOOK   " };
const text = (v) => (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()).join("\n");

// The words of Godot's licence, which each copy of a Godot game has to bring along. https://godotengine.org/license
const GODOT = `This game uses Godot Engine, available under the following licence:

Copyright (c) 2014-present Godot Engine contributors.
Copyright (c) 2007-2014 Juan Linietsky, Ariel Manzur.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Godot itself holds parts of others: https://godotengine.org/license
`;

function creditsText(ctx, page, godot) {
  const listed = page.licences.filter((l) => text(l?.what));
  const out = [page.title, "", text(page.credits), "", "Made with the work of others:", ...listed.map((l) => `- ${[l.what, `by ${l.by}`, l.licence, l.link].filter((x) => text(x)).join(", ")}`), ""];
  // A licence that lies in the game goes along whole: most of them ask for that.
  for (const l of listed.filter((l) => text(l.file))) {
    const words = ctx.readText(l.file, 200_000);
    if (words) out.push("-----", `${l.what}:`, "", words.trim(), "");
  }
  if (godot) out.push("-----", GODOT);
  return `${out.join("\n").trim()}\n`;
}

const answer = (v) => (v === true ? "yes" : v === false ? "no" : v);
const pageText = (page, names) => [
  `# ${page.title}`, "", "Copy each part into its field on the page.", "",
  "## Title", page.title, "", "## Short line", page.line, "",
  "## Text", text(page.about), "", "How to play", ...["keys", "touch"].filter((k) => text(page.controls[k])).map((k) => `- ${k === "keys" ? "Keys" : "Phone"}: ${text(page.controls[k]).replaceAll("\n", "; ")}`), "", "Credits", text(page.credits), "",
  "## Pictures", `- list picture: ${names.cover}`, ...names.pictures.map((n) => `- ${n}`), ...(names.film ? [`- film: ${names.film}`] : []), "",
  "## Made with AI?", page.ai.used ? `Yes: ${page.ai.for}` : "No.", "",
  "## What is in it (for the age questions of a site)", ...AGE.map((a) => `- ${a}: ${answer(page.age[a])}`), "",
].join("\n");

const lastSteps = (page, tapped) => `# Your part: the last buttons

Nothing is on the internet yet. The Director made this folder and cannot send it anywhere. Only you can.

## A page on itch.io
1. Sign in at itch.io with your own account. Choose "Upload new project".
2. Kind of project: HTML.
3. Title, short line and text: copy them from PAGE.md.
4. Upload game.zip. Tick "This file will be played in the browser".
5. Size of the window: 960 x 540, and the button for full screen on.${tapped ? '\n   Tick "Mobile friendly".' : '\n   Leave "Mobile friendly" off: nothing says how it is played on a phone.'}
6. Pictures: the file cover goes in as cover picture, the others as screenshots.
7. Say whether AI was used, as PAGE.md says. Answer the questions about grown-up content.
8. Leave it on Draft and save. Open it on your own phone and play one minute.
9. Happy? Then set it to Public. That is the button only you press.

The site may have changed since this was written. Where it says something else, the site is right.

## Or on a web space of your own
Unpack game.zip into a folder of the web space and open that folder in a browser.
The web space has to serve .wasm files as application/wasm. Most do.
`;

export default {
  name: "make_page",
  description: "Get a finished game ready for its page on itch.io or the web: checks words, controls, pictures, age answers, AI, licences and credits, the web build and its phone check, then lays a finished package in director/page. Never uploads, never makes an account.",
  inputSchema: { type: "object", properties: {} },
  run(args, ctx) {
    const state = ctx.read();
    const dir = godotDir(ctx.game);
    const under = (rel) => (dir ? `${dir}/${rel}` : rel);
    const raw = ctx.readText(PAGE);
    if (raw === null) {
      ctx.writeOwn(PAGE, `${JSON.stringify(starter(state.idea, under("build")), null, 2)}\n`);
      return `I wrote ${PAGE}, the list for the page of your game. Fill it in with the person, then call make_page again.
- title, line (one sentence), about (some short lines), controls (keys, touch), credits, licences (what others made: what, by, licence, link, and file if it lies in the game).
- cover: 630 x 500 or larger in that shape. pictures: 3 to 8 of the running game. film: a short trailer, if there is one.
- age and ai: only the person answers these. Ask, and write down what they say.
- build: the folder of the web build. Start it once with phone.mjs before you call make_page.`;
    }
    let page;
    try { page = JSON.parse(raw); } catch (err) { throw new Error(`${PAGE} is not JSON: ${line(err.message, 120)}`); }
    if (!page || typeof page !== "object" || Array.isArray(page)) throw new Error(`${PAGE} has to be one JSON object.`);
    const { lines, dir: build, godot } = checkPage(ctx, page, dir === null ? null : path.join(ctx.game, dir));
    const list = lines.map((l) => `${MARK[l.ok]} ${l.name}: ${l.say}`);
    const lacks = lines.filter((l) => l.ok === false).length;
    fs.rmSync(ctx.path(`${OUT}/CHECK.txt`), { force: true }); // an old "all right" is not about this page
    if (lacks) return { text: `NOT READY: ${lacks} of ${lines.length} are missing. No package was made.\n${list.join("\n")}\nMend ${PAGE} or the game, then call make_page again.`, isError: false };

    const put = (name, data) => {
      const file = ctx.path(`${OUT}/${name}`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.rmSync(file, { force: true });
      fs.writeFileSync(file, data, { flag: "wx" });
      return name;
    };
    // Only what an earlier make_page laid there goes away.
    if (fs.existsSync(ctx.path(OUT))) for (const n of fs.readdirSync(ctx.path(OUT))) if (/^(game\.zip|(cover|film|picture-\d+)\.\w+)$/.test(n)) fs.rmSync(ctx.path(`${OUT}/${n}`));
    const copy = (rel, name) => put(`${name}${path.extname(rel).toLowerCase()}`, fs.readFileSync(ctx.path(rel)));
    const names = { cover: copy(page.cover, "cover"), pictures: page.pictures.map((rel, i) => copy(rel, `picture-${i + 1}`)), film: text(page.film) ? copy(page.film, "film") : "" };
    const credits = creditsText(ctx, page, godot);
    const files = buildFiles(build).filter((f) => f !== "CREDITS.txt").map((name) => ({ name, data: fs.readFileSync(path.join(build, name)) }));
    const packed = zip([...files, { name: "CREDITS.txt", data: Buffer.from(credits) }]);
    put(".gdignore", "");
    put(".gitignore", "*.zip\n");
    put("game.zip", packed);
    put("CREDITS.txt", credits);
    put("PAGE.md", pageText(page, names));
    put("LAST-STEPS.md", lastSteps(page, text(page.controls?.touch) !== ""));
    const looks = lines.filter((l) => l.ok === "look").length;
    put("CHECK.txt", [`RESULT: PASS`, `${lines.length} lines looked at, ${looks} for a person to decide.`, ...list, `game.zip sha256 ${sha256(packed)}`, ""].join("\n"));
    return `READY. The package is in ${OUT}: game.zip (${(packed.length / 1024 / 1024).toFixed(1)} MB), pictures, PAGE.md (the words), CREDITS.txt, LAST-STEPS.md.
${list.join("\n")}
Nothing was sent anywhere. Show the person the folder${looks ? " and every line that says LOOK" : ""}. Read LAST-STEPS.md to them: they press the last button, with their own account.
Hand in ${OUT}/CHECK.txt with hand_in, then ask for their yes.`;
  },
};
