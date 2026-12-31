import fs from "node:fs";
import { boardText } from "../lib/board.mjs";
import { boardPage, figures, shown } from "../lib/board_page.mjs";
import { lacks } from "./next_step.mjs";
import { writeIfOurs } from "../lib/own.mjs";

const FILE = "director/board.html";

export default {
  name: "show_board",
  description: "Make the owner's one page, director/board.html: what waits for them, the step now, newest pictures, marks, steps and idea. Opens on a phone.",
  inputSchema: { type: "object", properties: {} },
  run(args, ctx) {
    return ctx.change((state) => {
      const board = boardText(ctx, state);
      // Everything is in, only nobody has asked for the next step yet.
      if (board.row && !board.complaint && !lacks(ctx, state, board.row).length) Object.assign(board, { now: `${board.row.title}: this is done`, waits: "Ask your AI app for the next step.", ask: true });
      // Gone, not changed: a changed picture is no proof any more and is never shown as one.
      const seen = state.proof.flatMap((p) => p.files).filter((f) => f.type === "picture" || f.type === "film");
      const gone = seen.length > 0 && seen.every((f) => !fs.existsSync(ctx.path(f.path))) && !shown(ctx, state, board);
      const fresh = writeIfOurs(ctx, state, FILE, boardPage(ctx, state, board, gone ? figures(ctx.readText(FILE, 30_000_000)) : ""));
      return [
        fresh ? `The board is in ${FILE}. Show the person that file.` : `I kept your ${FILE} as you changed it, so I made no new board. Rename yours to get one.`,
        ...(gone ? ["The films are not on this computer, so the board shows the pictures of the last one."] : []),
        `Now: ${board.now}`,
        `Waiting for the person: ${board.waits}`,
      ].join("\n");
    });
  },
};
