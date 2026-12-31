// The board as one HTML page: no script, nothing from outside. Pictures travel inside the file.
import fs from "node:fs";
import { shownIdea } from "./plan.mjs";
import { latestProof, MARKS, PASS_MARK, proofKey, proofProblem, sha256 } from "./records.mjs";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const day = (at) => `${Number(at.slice(8, 10))} ${MONTHS[at.slice(5, 7) - 1]}`;
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", webm: "video/webm", ogv: "video/ogg" };
const EACH = 4_000_000, ALL = 12_000_000, SHOWN = 4;

const title = (rows, id) => rows.find((r) => r.id === id)?.title || (id?.startsWith("fix-") ? "Mending" : id || "");
const card = (name, body, cls = "") => `<section class="card ${cls}"><h2>${name}</h2>${body}</section>`;

// The newest pictures and films that are still exactly what was handed in.
function pictures(ctx, state, rows) {
  const seen = new Set();
  const out = [];
  let room = ALL;
  for (const proof of state.proof.toReversed()) {
    // the films first: movement is what one looks at
    for (const f of proof.files.toSorted((a, b) => (b.type === "film") - (a.type === "film"))) {
      if (out.length >= SHOWN || seen.has(f.path) || (f.type !== "picture" && f.type !== "film")) continue;
      seen.add(f.path);
      let data = null;
      try { data = fs.readFileSync(ctx.path(f.path)); } catch { /* gone */ }
      if (!data || sha256(data) !== f.sha256) continue;
      const mime = MIME[f.path.split(".").pop().toLowerCase()];
      const label = `${title(rows, proof.step)}, ${day(proof.at)}`;
      let media = `<p class="nopic">Open ${esc(f.path)} to see this film.</p>`;
      if (mime && data.length <= Math.min(EACH, room)) {
        room -= data.length;
        const src = `data:${mime};base64,${data.toString("base64")}`;
        media = mime.startsWith("video")
          ? `<video src="${src}" controls loop muted playsinline></video>`
          : `<img src="${src}" alt="${esc(label)}">`;
      }
      out.push(`<figure>${media}<figcaption>${esc(label)}</figcaption></figure>`);
    }
  }
  return out.join("");
}

function marks(ctx, state, rows) {
  const last = state.marks.at(-1);
  if (!last) return "";
  const proof = latestProof(state, last.step);
  const old = !proof || proofKey(proof) !== last.proof || proofProblem(ctx, proof);
  const list = Object.entries(last.marks).filter(([k]) => Object.hasOwn(MARKS, k)).sort((a, b) => a[1] - b[1]);
  const bars = list.map(([k, v]) => `<li class="${v < PASS_MARK ? "low" : "ok"}"><span>${esc(MARKS[k])}</span><b>${Number(v)}</b><meter min="0" max="10" low="${PASS_MARK}" optimum="10" value="${Number(v)}"></meter></li>`).join("");
  const about = `${esc(title(rows, last.step))}. The lowest counts, ${PASS_MARK} is enough.${old ? " The game has changed since." : ""}`;
  const who = `Judged by ${esc(last.judge || "?")} (the Director cannot check who that was).${last.sameGame ? " Better than before, but only the film changed, not the game." : ""}`;
  return card("Marks", `<p class="soft">${about}</p><p class="soft">${who}</p><ul class="marks">${bars}</ul>${last.note ? `<p class="note">${esc(last.note)}</p>` : ""}`);
}

function steps(state, board) {
  const item = (name, cls) => `<li class="${cls}">${esc(name)}<span class="sr"> (${cls})</span></li>`;
  const list = board.rows.map((r) => item(r.title, state.done.some((d) => d.id === r.id) ? "done" : r.id === state.step && !board.complaint ? "now" : "later"));
  // a complaint is mended before anything new: it stands in front of the next step
  if (board.complaint) list.splice(board.done, 0, item("Mend what you complained about", "now"));
  const items = list.join("");
  return card("The way", `<ol class="steps">${items}</ol>`);
}

function idea(i) {
  const facts = [["Hero", i.hero], ["Tool", i.tool], ["World", i.world], ["Art style", i.style], ["Kind", [i.kind, i.dimension?.toUpperCase()].filter(Boolean).join(", ")], ["Boss", i.boss]]
    .filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  return facts ? card("The idea", `<dl>${facts}</dl>`) : "";
}

// The figures of the board that is there: films stay on the computer that made them, a board travels with git.
export const figures = (html) => [...String(html ?? "").matchAll(/<figure>[^]*?<\/figure>/g)].map((m) => m[0]).join("");
export const shown = (ctx, state, board) => pictures(ctx, state, board.rows);

export function boardPage(ctx, state, board, old = "") {
  const i = shownIdea(ctx, state.idea);
  const now = pictures(ctx, state, board.rows), shots = now || (old && `${old}<p class="soft">These pictures are from the last board. The newer films are not on this computer.</p>`);
  const words = state.says.slice(-3).reverse().map((s) => `<blockquote>${esc(s.words)}<footer>${esc(s.kind)}, ${day(s.at)}</footer></blockquote>`).join("");
  const lessons = state.lessons.slice(-3).reverse().filter((l) => l?.lesson).map((l) => `<li>${esc(l.lesson)}</li>`).join("");
  const count = `${board.done} of ${board.rows.length} steps done`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(i.title || "My game")}: board</title>
<style>${CSS}</style>
</head>
<body>
<main>
<header>
<h1>${esc(i.title || "My game")}</h1>
${i.feeling ? `<p class="feel">${esc(i.feeling)}</p>` : ""}
<div class="progress"><progress max="${board.rows.length}" value="${board.done}"></progress><span>${count}</span></div>
</header>
<section class="card you ${board.ask ? "ask" : ""}"><h2>Waiting for you</h2><p class="big">${esc(board.waits)}</p></section>
<section class="card"><h2>Now</h2><p class="big">${esc(board.now)}</p>${board.why ? `<p class="soft">${esc(board.why)}</p>` : ""}</section>
${shots ? `<div class="shots">${shots}</div>` : ""}
<div class="cols">
<div>${marks(ctx, state, board.rows)}${idea(i)}${words ? card("Your words", words) : ""}${lessons ? card("Lessons", `<ul>${lessons}</ul>`) : ""}</div>
<div>${steps(state, board)}</div>
</div>
<p class="soft foot">Made ${day(ctx.now())}. Ask for the board again to see what is new.</p>
</main>
</body>
</html>
`;
}

const CSS = `
:root{color-scheme:light dark;--bg:#f4f2ee;--card:#fff;--ink:#1d2330;--soft:#626a7a;--line:#e6e2da;--blue:#2b6f8f;--tint:#e3f0f5;--ok:#2f7d55;--low:#a85d07}
@media (prefers-color-scheme:dark){:root{--bg:#12151b;--card:#1b1f28;--ink:#eef0f4;--soft:#a3abba;--line:#2b313d;--blue:#7cc4e0;--tint:#17303c;--ok:#6fcf97;--low:#f0ac4e}}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font:17px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:20px 16px 40px;overflow-wrap:anywhere}
main{max-width:920px;margin:0 auto;display:grid;gap:14px}
header{padding:6px 4px}
h1{font-size:34px;line-height:1.1;letter-spacing:-.02em}
h2{font-size:12px;letter-spacing:.09em;text-transform:uppercase;color:var(--soft);margin-bottom:8px}
.feel{font-size:19px;color:var(--blue);margin-top:4px}
.progress{display:flex;gap:10px;align-items:center;margin-top:12px;font-size:14px;color:var(--soft)}
progress{flex:1;height:8px;border:0;border-radius:8px;overflow:hidden;background:var(--line);-webkit-appearance:none;appearance:none}
progress::-webkit-progress-bar{background:var(--line)}
progress::-webkit-progress-value{background:var(--blue)}
progress::-moz-progress-bar{background:var(--blue)}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px}
.you.ask{background:var(--tint);border-color:var(--blue)}
.you.ask h2{color:var(--blue)}
.big{font-size:22px;line-height:1.3;font-weight:600}
.soft{color:var(--soft);font-size:15px;margin-top:4px}
.shots{display:grid;gap:14px;align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))}
figure{background:var(--card);border:1px solid var(--line);border-radius:18px;overflow:hidden;display:flex;flex-direction:column}
img,video{display:block;width:100%;height:auto;max-height:70vh;object-fit:contain;background:var(--line)}
.nopic{aspect-ratio:16/10;display:grid;place-content:center;padding:16px;text-align:center}
figcaption{padding:10px 16px;font-size:14px;color:var(--soft)}
.cols{display:grid;gap:14px;align-items:start}
.cols>div{display:grid;gap:14px;min-width:0}
@media (min-width:720px){.cols{grid-template-columns:1fr 1fr}}
ul,ol{list-style:none}
.marks{margin-top:10px;display:grid;gap:12px}
.marks li{display:grid;grid-template-columns:1fr auto;gap:2px 10px}
.marks li span::first-letter{text-transform:uppercase}
.ok b{color:var(--ok)}
.low b{color:var(--low)}
meter{grid-column:1/-1;width:100%;height:9px;-webkit-appearance:none;appearance:none;background:var(--line);border:0;border-radius:9px;overflow:hidden}
meter::-webkit-meter-bar{background:var(--line);border:0;height:9px;border-radius:9px}
meter::-webkit-meter-optimum-value{background:var(--ok)}
meter::-webkit-meter-suboptimum-value,meter::-webkit-meter-even-less-good-value{background:var(--low)}
:-moz-meter-optimum::-moz-meter-bar{background:var(--ok)}
:-moz-meter-sub-optimum::-moz-meter-bar,:-moz-meter-sub-sub-optimum::-moz-meter-bar{background:var(--low)}
.note{margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:15px}
dl{display:grid;gap:10px}
dt{font-size:13px;color:var(--soft)}
.steps li{position:relative;padding:7px 0 7px 32px}
.steps li::before{content:"";position:absolute;left:2px;top:11px;width:17px;height:17px;border-radius:50%;border:2px solid var(--line)}
.steps li:not(:last-child)::after{content:"";position:absolute;left:10px;top:29px;bottom:-10px;width:2px;background:var(--line)}
.steps .done::before{content:"\\2713";background:var(--ok);border-color:var(--ok);color:var(--card);font-size:11px;font-weight:700;text-align:center;line-height:13px}
.steps .now{font-weight:700}
.steps .now::before{border:6px solid var(--blue)}
.steps .later{color:var(--soft)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
blockquote{border-left:3px solid var(--line);padding-left:12px;white-space:pre-wrap}
blockquote+blockquote{margin-top:12px}
blockquote footer{font-size:13px;color:var(--soft)}
.foot{text-align:center}
`;
