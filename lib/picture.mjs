// How big a PNG or JPG is, read from its first bytes. Null for anything else.
import fs from "node:fs";

export function sizeOf(file) {
  const b = fs.readFileSync(file);
  if (b.length > 24 && b.toString("latin1", 1, 4) === "PNG" && b.toString("latin1", 12, 16) === "IHDR") return { wide: b.readUInt32BE(16), high: b.readUInt32BE(20) };
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let at = 2; at + 8 < b.length && b[at] === 0xff;) {
    const mark = b[at + 1];
    if (mark === 0xff) { at++; continue; } // filling
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return { wide: b.readUInt16BE(at + 7), high: b.readUInt16BE(at + 5) };
    at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}
