# Nerin Director
Her page, with a film of her first whole game: https://ghostchatdev.github.io/nerin-director/
The fourth studio: it leads and judges while you make your game.
It asks for your idea, checks your plan, and gives one step at a time.
The other three: Ghost Game Skills teaches, Comet Kit makes the things, Remi Studio makes the game.
A step is passed only with proof, a mark from someone who did not build it, and your yes where needed.
It runs on your own computer. It makes no AI call, uses no network and asks for no key.
At the end it gets the page for itch.io or the web ready: docs/publishing.md. It never uploads. It also cuts a short trailer: docs/trailers.md.
You talk to your AI app as always; the app uses the Director's tools.
It writes only in your game folder, in director/, and never over your own text.
New here? Read START-HERE.md.
Ghost Code (or any agent with a terminal): pick this repository next to your game; it runs node studio.mjs. See SKILL.md.
Ghost Code: node connect.mjs ghost-code --game /FULL/PATH/my-game --write (writes director/STUDIOS.md).
Connect all four to your app: node connect.mjs claude-code --game /FULL/PATH/my-game (add --write to save).
With Remi Studio Light, the small Remi Studio: add --light to the connect line.
Bring the studios it fetched up to date: node connect.mjs update
Needs Node 22. One server alone: node server.mjs --game /FULL/PATH/my-game
Test: npm test
What you may do with it: LICENSE. The games you make are yours. Others' work in here, and Nerin's pictures: docs/page/NOTICE.md.
