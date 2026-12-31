// One writer at a time, also when two apps have the same game open.
import fs from "node:fs";
import path from "node:path";

const WAIT = 30_000, OLD = 10 * 60_000;
const nap = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);

// A lock whose program has ended, or a very old one, is broken.
function left(file) {
  try {
    if (Date.now() - fs.statSync(file).mtimeMs > OLD) return true;
    const pid = Number(fs.readFileSync(file, "utf8"));
    if (pid > 0) process.kill(pid, 0);
    return false;
  } catch (err) {
    return err.code === "ESRCH"; // gone meanwhile (ENOENT): just try again, never remove another's new lock
  }
}

export function locked(file, run, wait = WAIT) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (const end = Date.now() + wait; ;) {
    try {
      fs.writeFileSync(file, String(process.pid), { flag: "wx" });
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      if (left(file)) fs.rmSync(file, { force: true });
      else if (Date.now() > end) throw new Error("Another Nerin Director is busy with this game. Try again in a moment.");
      else nap();
    }
  }
  try { return run(); } finally { fs.rmSync(file, { force: true }); }
}
