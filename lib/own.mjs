// A file the Director makes is replaced only while it is exactly what the Director wrote.
import { sha256 } from "./records.mjs";

// Call inside ctx.change. False: the person's own text is in the file, and it stays.
export function writeIfOurs(ctx, state, rel, text) {
  const there = ctx.readText(rel, 30_000_000);
  if (there === null) ctx.writeNew(rel, text);
  else if (there !== text && sha256(there) !== state.written[rel]) return false;
  else ctx.writeOwn(rel, text);
  state.written[rel] = sha256(text);
  return true;
}
