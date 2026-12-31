#!/usr/bin/env node
// Starts the web build of a game once, in a window as big as a phone, wide and tall, and taps it. No packages: it drives the Chrome, Chromium
// or Edge that is on this computer, through a connection inside this computer only. Not a real phone: no real thumb, no real speed.
//   node phone.mjs --game FOLDER [--build godot/build]      NERIN_CHROME=/path/to/chrome when yours is somewhere else
// It writes director/phone/*.png and director/phone/phone.json, which make_page reads.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { buildId } from "./lib/build.mjs";
import { makeCtx } from "./lib/ctx.mjs";
import { godotDir } from "./lib/project.mjs";

const word = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const VIEWS = [["wide", 844, 390], ["tall", 390, 844]];
const LOADS = 90_000, SETTLES = 4000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

function chrome() {
  const env = process.env, pf = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean);
  const names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"];
  const all = [env.NERIN_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    ...pf.flatMap((p) => [path.join(p, "Google/Chrome/Application/chrome.exe"), path.join(p, "Microsoft/Edge/Application/msedge.exe")]),
    ...(env.PATH ?? "").split(path.delimiter).flatMap((d) => names.map((n) => path.join(d, n)))];
  return all.find((f) => f && fs.existsSync(f)) ?? null;
}

// The build as a web server gives it: exact names only.
function serve(dir) {
  return new Promise((done) => {
    const server = http.createServer((ask, give) => {
      let asked = new URL(ask.url, "http://x").pathname;
      try { asked = decodeURIComponent(asked); } catch { /* a % that stands for itself */ }
      const rel = asked.replace(/^\/+/, "") || "index.html";
      const file = path.join(dir, rel);
      if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return give.writeHead(rel === "favicon.ico" ? 204 : 404).end();
      give.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream" });
      return fs.createReadStream(file).pipe(give);
    }).listen(0, "127.0.0.1", () => done(server));
  });
}

async function open(exe) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "nerin-phone-"));
  const root = process.getuid?.() === 0;
  const child = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${home}`, "--no-first-run", "--no-default-browser-check", "--mute-audio", "--disable-background-networking", "--disable-component-update", "--disable-sync",
    "--use-angle=swiftshader", "--enable-unsafe-swiftshader", ...(root ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((done, fail) => {
    let said = "";
    const timer = setTimeout(() => fail(new Error("The browser did not start.")), 30_000);
    child.stderr.on("data", (d) => { said += d; const m = said.match(/ws:\/\/\S+/); if (m) { clearTimeout(timer); done(m[0]); } });
    child.on("exit", () => fail(new Error(`The browser stopped: ${said.slice(0, 300)}`)));
  });
  const socket = new WebSocket(url);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error("No connection to the browser.")); });
  let n = 0;
  const waiting = new Map(), heard = new Set();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w?.fail(new Error(m.error.message)); else w?.done(m.result); } else heard.forEach((f) => f(m));
  };
  const say = (method, params = {}, sessionId) => new Promise((done, fail) => { const id = ++n; waiting.set(id, { done, fail }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
  const close = async () => {
    const gone = new Promise((r) => { child.once("exit", r); });
    await Promise.race([say("Browser.close").catch(() => {}), wait(3000)]);
    if (child.exitCode === null) { setTimeout(() => child.kill(), 3000).unref(); await gone; }
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  };
  return { say, heard, close };
}

// One view: load, a picture, a tap in the middle, a picture, then a finger on each side for a second.
async function look({ say, heard }, url, [name, wide, high], save) {
  const { targetId } = await say("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await say("Target.attachToTarget", { targetId, flatten: true });
  const tell = (method, params) => say(method, params, sessionId);
  const errors = [], open_ = new Set();
  let last = Date.now();
  const hear = (m) => {
    if (m.sessionId !== sessionId) return;
    const p = m.params;
    if (m.method === "Runtime.exceptionThrown") errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && p.type === "error") errors.push(p.args.map((a) => a.value ?? a.description ?? "").join(" "));
    if (m.method === "Log.entryAdded" && p.entry.level === "error") errors.push(`${p.entry.text} ${p.entry.url ?? ""}`);
    if (m.method === "Network.requestWillBeSent") { open_.add(p.requestId); last = Date.now(); }
    if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") { open_.delete(p.requestId); last = Date.now(); }
  };
  heard.add(hear);
  for (const part of ["Runtime", "Log", "Network", "Page"]) await tell(`${part}.enable`);
  await tell("Emulation.setDeviceMetricsOverride", { width: wide, height: high, deviceScaleFactor: 2, mobile: true });
  await tell("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const start = Date.now();
  await tell("Page.navigate", { url });
  while (Date.now() - start < LOADS && (open_.size || Date.now() - last < 1500 || Date.now() - start < 2000)) await wait(100);
  const seconds = Math.max(0, Math.round((last - start) / 100) / 10);
  await wait(SETTLES);
  const shot = async (which) => {
    const { data } = await tell("Page.captureScreenshot", { format: "png" });
    save(`${name}-${which}.png`, Buffer.from(data, "base64"));
    return data;
  };
  // How many colours one sees, on a small copy of the picture. One or two: nothing is drawn.
  const colours = async (data) => (await tell("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `(async()=>{const i=new Image();i.src="data:image/png;base64,${data}";await i.decode();const c=document.createElement("canvas");c.width=c.height=64;const g=c.getContext("2d");g.drawImage(i,0,0,64,64);const d=g.getImageData(0,0,64,64).data,s=new Set();for(let k=0;k<d.length;k+=4)s.add((d[k]>>4)+","+(d[k+1]>>4)+","+(d[k+2]>>4));return s.size})()` })).result.value ?? 0;
  const finger = (type, ...points) => tell("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const before = await shot("1-start");
  await finger("touchStart", [wide / 2, high / 2]);
  await wait(120);
  await finger("touchEnd");
  await wait(2500);
  const after = await shot("2-tapped");
  await finger("touchStart", [wide * 0.15, high * 0.8], [wide * 0.85, high * 0.8]);
  await wait(1000);
  const third = await shot("3-two-fingers");
  await finger("touchEnd");
  // A dark start or a fade after the tap is no empty game. One that stays empty is.
  const seen = Math.max(await colours(after), await colours(third));
  heard.delete(hear);
  await say("Target.closeTarget", { targetId });
  return { view: name, wide, high, seconds, colours: seen, changed: before !== after || after !== third, errors: [...new Set(errors.map((e) => String(e).replace(/\s+/g, " ").slice(0, 200)))].slice(0, 5) };
}

export function verdict(views) {
  const bad = views.flatMap((v) => [
    ...(v.errors.length ? [`${v.view}: ${v.errors.length} error(s), first: ${v.errors[0]}`] : []),
    ...(v.colours < 4 ? [`${v.view}: the picture is empty.`] : []),
    ...(v.changed ? [] : [`${v.view}: nothing moved and a tap changed nothing.`]),
  ]);
  return { ok: !bad.length, says: bad.length ? bad.join(" ") : `Started and answered a tap in a window as big as a phone, ${views.map((v) => `${v.view} after ${v.seconds} s`).join(", ")}, no error. Not a real phone.` };
}

async function main() {
  const ctx = makeCtx(word("--game") ?? ".");
  const dir = godotDir(ctx.game), rel = word("--build") ?? (dir ? `${dir}/build` : "build"), build = ctx.path(rel);
  if (!fs.existsSync(path.join(build, "index.html"))) throw new Error(`There is no ${rel}/index.html. Make the web build first.`);
  const exe = chrome();
  if (!exe) throw new Error("I found no Chrome, Chromium or Edge on this computer. Install one, or say where it is: NERIN_CHROME=/path/to/chrome");
  const id = buildId(build), out = ctx.path("director/phone");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, ".gdignore"), "");
  const server = await serve(build);
  const browser = await open(exe);
  const views = [];
  try {
    for (const view of VIEWS) views.push(await look(browser, `http://127.0.0.1:${server.address().port}/index.html`, view, (name, data) => fs.writeFileSync(path.join(out, name), data)));
  } finally {
    await browser.close();
    server.close();
    server.closeAllConnections();
  }
  const said = verdict(views);
  ctx.writeOwn("director/phone/phone.json", `${JSON.stringify({ at: ctx.now(), build: id, ...said, views }, null, 2)}\n`);
  console.log(`${said.ok ? "OK" : "NOT OK"}: ${said.says}\nPictures: director/phone. Look at them: are the buttons under the thumbs, is anything cut off?`);
  process.exitCode = said.ok ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url))) main().catch((err) => { console.error(err.message); process.exitCode = 1; });
