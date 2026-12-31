// Text as people and their computers write it.

// Text of a file as plain text: Windows may save it as UTF-16 or with a mark in front, a terminal puts colour codes into it.
export function plain(data) {
  const mark = data.subarray(0, 2).toString("hex");
  const text = mark === "fffe" ? data.toString("utf16le") : mark === "feff" ? Buffer.from(data.subarray(0, data.length & ~1)).swap16().toString("utf16le") : data.toString("utf8");
  return text.replace(/^\uFEFF/, "").replace(/\x1b\[[0-9;]*m/g, "");
}

// A claim nobody can check. "Beat your best", "the next room" and "an ultimate blow" claim nothing.
export const HYPE = /\b(greatest|revolutionary|must[- ]play|number one|award[- ]winning|(?<!\b(?:your|his|her|their|my|our|own|personal|a new) )best|ultimate(?= (?:game|adventure|experience|platformer|runner))|the next (?:big|generation|level of))\b/i;
