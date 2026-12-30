# Connect all the dots

What was missing when the four studios were used for real on 30 December 2026, in build order. One branch each, at most 400 lines of code.

## 1. nerin-director: 1-right-starter

**After it:** STAGE A (a first game can be made). Every kind, 2D and 3D, starts a real Godot project. 2D adventure gets the 2D side-action starter, not the 3D one. Every 3D game starts from Remi's only 3D starter (kind=adventure) and says so, instead of 'scene op=new' with no project. 'platformer' is accepted as action/side-action.

**Files:** steps.json, lib/steps.mjs, tools/start_game.mjs, tests/next_step.test.mjs

**Test:** A test over all 7 kinds x 2d/3d: each gray-box step has one 'studio op=new'. End to end with the real Remi CLI and Godot: 2d adventure and 3d action make a project whose check is green.

**Needs:** Nothing.

## 2. ghost-game-skills: 2-not-in-the-way

**After it:** Running check_game or start_project before the game exists no longer blocks Remi from creating it. add_tool says plainly 'make the game with Remi first' instead of a raw ENOENT. When director/GAME.md exists, no second GAME.md/BOARD.md plan or gate is written; the answer points to the Director.

**Files:** mcp/server.mjs, scripts that write GAME.md (start_project, check_game), mcp/test.mjs

**Test:** Real run: the folder connect.mjs points at does not exist yet; call check_game, start_project, add_tool; then 'studio op=new kind=endless-run folder=godot' succeeds (today: REFUSED, not empty).

**Needs:** Nothing.

## 3. comet-kit: 3-terminal-door

**After it:** Ghost Code (and any terminal agent) can use every Comet tool: node studio.mjs, help TOOL, TOOL '{json}' or @file, --out. Pictures are saved and the path printed; long answers are cut at about 5,500 letters with the rest in a file. Smooth text-to-3D tools appear by themselves when the builders' branch 5 lands, because it reads the server's tool table.

**Files:** studio.mjs (new), mcp/server.mjs (share the tool runner), MCP.md, tests/studio_cli.test.mjs

**Test:** Spawn the command for every tool with a good and a bad input; files exist. The tool list equals the MCP tools/list.

**Needs:** claude/studio-live merged to main.

## 4. ghost-game-skills: 4-terminal-door

**After it:** Ghost Code can use all 9 skills tools from the terminal, same shape as Comet and Nerin.

**Files:** studio.mjs (new), mcp/server.mjs (export the tool table), mcp/test.mjs, MCP.md

**Test:** Spawn each tool; get_skill, recommend_skills and add_feel_tricks on a real Godot project; the feel test passes in Godot.

**Needs:** claude/2-not-in-the-way (same file).

## 5. comet-kit: 5-hero-glb-for-games

**After it:** The ready block and voxel heroes keep their colours in a Remi 3D game (one named material per colour, not one white 'paint'), idle and walk loop in Godot, and a 'for Remi adventure' option adds run, jump, fall, land, dash, hurt, flung_down, sword_1..3 and turns the hero to +X. This is the GLB rule the text-to-3D builders' file.js must also follow.

**Files:** tools/model_glb.mjs, tools/make_models.mjs, site/moves-more.js (only if a move table is needed), rebuilt models/, tests/models.test.mjs

**Test:** End to end: make a Remi adventure game, copy the exported ninja into art/hero.glb, run Remi's whole check: green (today 10 'the hero has the move' FAILs). Film or picture shows colours and facing. Import in Godot: idle and walk have loop_mode 1.

**Needs:** claude/studio-live merged. Should land before, or be agreed with, text-to-3D branch 3 (moves and file). New web downloads of models/ are a public change: owner's yes.

## 6. comet-kit: 6-into-the-game

**After it:** make_* tools can write straight into the game's Godot project ('into' folder, stable 'as' name that overwrites Comet's own earlier file), with a --project flag on the server and command. A pixel sheet also gets a Godot SpriteFrames .tres with its clips. change_part works on pixel recipes (today: 'unknown word kind').

**Files:** mcp/server.mjs, studio.mjs, mcp/tools.mjs, mcp/tools_pixel.mjs, mcp/tools_part.mjs, mcp/godot_frames.mjs (new), tests

**Test:** Make a frog sheet and a sound into a real Remi project: Remi 'asset op=info' accepts both (today refuses, outside the project); Godot loads the .tres and plays walk in a small scene; a remake keeps the name. A path leading out of the project is refused. change_part recolours a pixel part.

**Needs:** claude/3-terminal-door. Note: this does NOT make the sheet the hero of a Remi 2D starter (see forRemi).

## 7. comet-kit: 7-hero-tools

**After it:** An AI can say 'red ninja' and get a moving 3D hero in the game: make_hero(words, style, for game or Remi), list and get ready models, part colour and swap. It says which words it did not know.

**Files:** mcp/tools_hero.mjs (new, tools.mjs is near its 250-line limit), mcp/tools.mjs, tools/make_models.mjs (modelOf takes a recipe), MCP.md, tests

**Test:** MCP and command: make_hero into a Remi adventure project; Remi check green; picture looked at. Unknown words are named, nothing silently changed.

**Needs:** claude/5-hero-glb-for-games, claude/6-into-the-game. Coordinate with text-to-3D branch 5, which edits the same tool table.

## 8. nerin-director: 8-studios-connected

**After it:** Ghost Code is told exactly how to run all four: 'connect.mjs ghost-code --game X' fetches the studios and writes director/STUDIOS.md with the real command lines, and next_step prints them. MCP apps get Comet pointed at the Godot project (--project). The 3D hero step uses make_hero, not the voxel make_3d; the 2D hero step says truthfully that Remi starters paint their hero from game/hero_body.gd and the Comet sheet is the design or is used in your own scenes.

**Files:** connect.mjs, lib/connect_apps.mjs, lib/steps.mjs, steps.json, SKILL.md, START-HERE.md, tests/connect.test.mjs

**Test:** Run every command printed in STUDIOS.md and next_step as written, from a clean folder, in steps 1 to 5 for one 2D and one 3D game. connect writes the four MCP servers and they all start.

**Needs:** claude/1, claude/3, claude/4, claude/6, claude/7.

## 9. nerin-director: 9-true-proof

**After it:** An app with only MCP tools can pass the test gate (hand_in takes the pasted test output and saves it under director/proof/). Changed or new files that are not committed make old proof and marks stale.

**Files:** tools/hand_in.mjs, lib/ctx.mjs, lib/records.mjs, lib/tools.mjs, tests/hand_in.test.mjs, tests/guards.test.mjs

**Test:** Pass gray boxes over MCP only. Then break godot/hero.gd without committing: judge and save_mark refuse. A fail or zero checks in pasted text is refused.

**Needs:** Nothing.

## 10. nerin-director: 10-whole-game-run

**After it:** Proof that the dots are connected: one script goes from an empty folder to a phone web build, 2D and 3D, the Ghost Code way (terminal only) and again over MCP, with every yes and judge clearly labelled SIMULATED in a test copy.

**Files:** tests/whole_game.test.mjs (tests do not count), STATUS.md

**Test:** It is the test. Real Remi, Comet, Skills and Godot; each step's printed command is run unchanged. Run it in the background, one heavy process.

**Needs:** Branches 1 to 9. Then one real Ghost Code task on the owner's Mac.

## 11. comet-kit: 11-smooth-into-games

**After it:** STAGE B (text to 3D joins the games). A smooth character from a sentence arrives in the game the same way as a block hero: into/as, metres, feet at centre, Remi move names and +X option, and for Remi colours split into named materials (soft vertex paint would turn white there).

**Files:** site/smooth/file.js, the builders' mcp tool file, mcp/tools_hero.mjs, tests

**Test:** 'a small blue dragon' by MCP into a Remi adventure game: check green, film shows it blue, moving, facing forward.

**Needs:** Text-to-3D branches 3 and 5 (builders), claude/5, claude/6, claude/7. If the builders adopt the rules in 'files' from the start, this branch nearly disappears.

## 12. nerin-director: 12-director-knows-text-to-3d

**After it:** The 3D hero, rooms and mend steps name the smooth tools (make, look from four sides, mend, export with moves).

**Files:** steps.json, lib/steps.mjs, tests/next_step.test.mjs

**Test:** Run each printed command against the real Comet tools; no unknown tool name.

**Needs:** claude/11.

## 13. comet-kit: 13-web-saves-that-move

**After it:** On the phone: a hero made from your own words saves from Make, Workshop and the Studio pack as a moving GLB (idle, walk, strike and the rest), 1 m = 1 unit, feet centred (today 0 moves, pivot at a corner, pack hero 8 cm). Home links to Ready models, and unknown creature words link to the text-to-3D page.

**Files:** site/model-glb.js (moved from tools/), tools/make_models.mjs, site/hero-save.js, site/studio-hero.js, site/workshop-export.js, site/make.js, site/index.html, tests

**Test:** Playwright at 390 px: type 'red wizard', save, open the file in Godot: moves present, feet at 0, about 1.6 m, centred. Build the site into a copy and click both new links.

**Needs:** claude/5; text-to-3D branch 4 (the page). Public site change: owner's yes. Split in two if over 400.

## 14. comet-kit: 14-all-moves-2d

**After it:** For a 2D game on the web: one ZIP with every move in one sheet and JSON, plus a Godot scene where keys play idle, walk, run, jump and strike (today one move per save; the project only walks).

**Files:** site/hero-sheet.js, site/hero-save.js, site/pack.js, site/moves.js, tests

**Test:** Save in the browser, open in Godot headless, press each key, the named animation plays; look at frames.

**Needs:** claude/13. Public site change: owner's yes.

## 15. ghost-game-skills: 15-every-file-readable

**After it:** STAGE C (the AI finds and uses the right help). Every file a skill names can be read and copied (json, txt, gdshader; recipes/ subfolders), and wrong script paths are fixed.

**Files:** mcp/server.mjs, check.py, the six Godot SKILL.md files and release-and-documentation, mcp/test.mjs

**Test:** For every SKILL.md, fetch every named file; add_tool painted-figures-by-code then paint baker.txt for real.

**Needs:** claude/4.

## 16. ghost-game-skills: 16-finds-the-right-skill

**After it:** Plain wishes (3D, touch controls, story, save, slow, enemies chase, first level) get the right skills, and one table says which studio tool does each step, with real MCP and terminal names.

**Files:** mcp/server.mjs, AGENTS.md, skills/our-game-formula, mcp/test.mjs

**Test:** 20 plain wishes, each must name an agreed skill; every tool name in the table is checked against the studios' tool lists.

**Needs:** claude/7 and claude/8 (final names).

## 17. comet-kit: 17-sound-and-short-lists

**After it:** Looped songs loop in Godot; list_templates gives short lines instead of 63,000 characters; unknown kind or group is an error naming the valid ones.

**Files:** audio/ WAV writer, mcp/tools.mjs, mcp/tools_look.mjs, tests

**Test:** Import a looped song in Godot 4.7.2: loop mode is on. list_templates under 8,000 characters.

**Needs:** claude/3.

## 18. nerin-director: 18-runner-fits

**After it:** An endless runner plans road pieces, speed stages and what ends a run, not rooms and a boss that Remi's runner does not have. A 'feeling' mark is asked.

**Files:** tools/check_plan.mjs, steps.json, lib/steps.mjs, tools/save_mark.mjs, tests

**Test:** The ninja-frog runner idea goes from idea to rooms-free plan to the next steps on a real endless-run project.

**Needs:** claude/1.

## 19. nerin-director: 19-update-and-mac

**After it:** 'node connect.mjs update' brings all studios up to date (today unknown; old code stays for ever). Written node paths survive a Homebrew upgrade.

**Files:** connect.mjs, lib/connect_get.mjs, lib/connect_apps.mjs, tests/connect.test.mjs

**Test:** Two local repositories, one behind and one edited: the first updates, the edited one is left alone. A symlinked node path is kept as written. Mac: check on the owner's Mac.

**Needs:** claude/8. The same node-path fix in ghost-game-skills/mcp/setup.mjs is a small extra pull request of about 30 lines.

## 20. nerin-director: 20-play-on-the-phone

**After it:** The web build opens on the owner's iPhone, iPad or Android over home Wi-Fi: one command serves godot/build and prints the address.

**Files:** tools/serve_build.mjs (new), lib/tools.mjs, steps.json, tests

**Test:** Export a real game, fetch it over the network address, load it in Chromium at phone size, press a key. Then the owner on a real phone. iPhone Safari may require a secure address for the Godot web build: check this first; if so it needs threads off or https.

**Needs:** claude/10. Owner's yes: it opens the computer to the home network.

## 21. nerin-director: 21-more-apps

**After it:** connect also sets up Codex, Gemini CLI, Windsurf and Zed.

**Files:** lib/connect_apps.mjs, connect.mjs, START-HERE.md, tests/connect.test.mjs

**Test:** Write each settings file into a throwaway HOME, keep other entries, 'off' restores; check each format against its current docs and, where the app can be installed, start the servers.

**Needs:** claude/8. Build only if the owner uses one of these apps.

## For the Remi Studio session

- The starter 2D games take no outside hero: a Comet sheet in art/hero.png and .json turns the check red ('has no clips', 'drawn 0 px tall', 17 blows missing). Please add a supported way to use a foreign sheet, with fewer required moves or fallbacks.
- The 3D adventure colours a model only from material colour and uses vertex colour for piece ids, so vertex-painted models come out white. Please accept vertex-painted GLBs, or document the model rules (move names, facing +X, one material per colour).
- The 3D adventure has 10 required hero moves; a hero with idle, walk and strike fails. Fallbacks would let simple heroes play.
- The made game's AGENTS.md points to the studio with a long ../../ path that works only on that computer.
- The made game suggests move names that look op=move does not know (move=sword_1 answers 'there is no move sword_1').
- tools/godot/cli.mjs takes op=value words; a JSON argument, the form the other studios use, answers 'studio has no op "{...}"' instead of saying how to write it.
- There is only one 3D starter (adventure), and the endless runner has no rooms or boss. Not faults, but the Director has to work around both.
