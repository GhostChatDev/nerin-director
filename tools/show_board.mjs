import { boardText } from "../lib/board.mjs";
import { boardPage } from "../lib/board_page.mjs";
import { writeIfOurs } from "../lib/own.mjs";

const FILE = "director/board.html";

export default {
  name: "show_board",
  description: "Make the owner's one page, director/board.html: what waits for them, the step now, newest pictures, marks, steps and idea. Opens on a phone.",
  inputSchema: { type: "object", properties: {} },
  run(args, ctx) {
    return ctx.change((state) => {
      const board = boardText(ctx, state);
      const fresh = writeIfOurs(ctx, state, FILE, boardPage(ctx, state, board));
      return [
        fresh ? `The board is in ${FILE}. Show the person that file.` : `I kept your ${FILE} as you changed it, so I made no new board. Rename yours to get one.`,
        `Now: ${board.now}`,
        `Waiting for the person: ${board.waits}`,
      ].join("\n");
    });
  },
};
