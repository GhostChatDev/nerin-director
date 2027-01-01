# Start here

You do this on your MacBook. The phone and iPad are for playing and for looking at the board.

## Once: get ready
Install Node 22 (nodejs.org), git, the GitHub tool gh (cli.github.com), Python 3 and Godot 4.7 (godotengine.org).
ffmpeg (ffmpeg.org) is good to have: without it you get pictures of each move, but no moving films.
Then open the Terminal app and paste these lines, one at a time:

    gh auth login
    gh repo clone GhostChatDev/nerin-director ~/nerin-director

## For each game
    mkdir -p ~/games/my-game && cd ~/games/my-game && git init
    node ~/nerin-director/connect.mjs claude-code --game ~/games/my-game

The second line only shows what it will do. If that looks right, run it again with `--write` at the end.
The Godot project is made in the folder `godot` inside your game.
It gets the other three studios with your own GitHub sign-in. It never asks for a key.
For the small Remi Studio, Remi Studio Light, add `--light`. If it is there already and the full one is not, it is taken by itself.
Using another app? Write claude-desktop, cursor or vscode in place of claude-code.
For Ghost Code (or any agent with a terminal) write ghost-code: it gets `director/STUDIOS.md`, a page of commands.
To take the four out again, write `off` before the app name (and `--write` at the end).
Now and then, bring the studios up to date. A studio you edited is left as it is, and it says so:

    cd ~/nerin-director && git pull && node connect.mjs update

## Start the app and type this
In the Terminal: `cd ~/games/my-game && claude`. Say yes when it asks to use the four servers. Then paste:

> Use Nerin Director. Call next_step and do only that step. Talk to me in short, plain words.
> My idea: [hero], who fights with [tool], in [world]. The player should feel [calm / fast / spooky / funny].
> Never write a yes or words I did not say. Ask me before anything costs money or goes public.

## After that, these are enough
- `What is the next step?`
- `Let someone who did not build it judge this.`
- `Show me the board.` (one page in your game folder: director/board.html)
- `I do not like this: ...` (your words are kept, and this gets mended first)
- `Yes, this one.` or `No, because ...` (for the hero: `A`, `B`, `C` or `none`)

## Know this
- Before any building, the AI shows you the plan and waits for your yes. What it made up is marked as a suggestion.
- A step is passed only with proof. If it says the proof is old, the game changed: make new pictures.
- A low mark is normal. The weakest one is mended first.
- The Director is only code. It cannot see whether a game is fun, or who really judged. You and your players can.
