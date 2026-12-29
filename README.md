# Carnage · Blackout

A single-player, fixed-isometric survival shooter. On Mercer Street you can see a few metres around your boots, the street in your flashlight beam and whatever the next lightning flash reveals. Twelve kinds of mutant hunt you through 144 ruined city blocks in the rain.

**Watch the trailer** · 48 seconds · Contains graphic gore and lightning flashes

https://github.com/user-attachments/assets/0ec7afb8-28bc-4008-887a-63e24c4a235a

[Download the trailer (MP4, 9.6 MB)](Docs/Carnage-Blackout-Trailer.mp4?raw=true) · [View the title screen](Docs/MercerStreet.jpg)

Rust runs combat and weather in WebAssembly. Three.js draws the street and the Blender cast. The Mac app uses the system WebKit runtime. See the [brief](Docs/Intent.md), [Blackout plan](Docs/Blackout.md), [city loop and trailer](Docs/Endless.md), [difficulty settings](Docs/Difficulty.md), [swarm and weapon balance](Docs/Swarm.md), [model credits](Art/Cast/CREDITS.md) and [environment and audio credits](Art/README.md).

## Run locally

Install a current Rust toolchain, Node.js, npm and Blender 4.5 in Applications. The first build prepares the models from the included sources. Later builds reuse `Intermediate/Exchange`.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run build
npm run dev
```

Open [the local game](http://127.0.0.1:4173/). Press Enter to deploy. This game contains graphic gore and lightning flashes. Press L to switch lightning off, including on the title screen.

## Controls

| Action | Control |
| --- | --- |
| Set difficulty | D at the title or after death. Press Enter to apply or Escape to cancel. |
| Move, aim and shoot | WASD, point the mouse, hold the left button |
| Reload, switch weapon, zoom | R, 1–5, mouse wheel |
| Airstrike | Q locks a line of six bombs along your aim. Recharges in 150 seconds. |
| Shockwave | E clears webs and nearby shots, then pushes and stuns survivors. Recharges in 120 seconds. |
| Pause, music, sound effects, lightning | P or Escape, M, F, L |
| Select, buy or upgrade, start next wave | 1–5, Enter, Space in the armory |

During thunderstorms the whole visible street lights up for a second. A close crack of thunder rolls away between the buildings. L switches the flashes off or on. F controls effects, including thunder.

Both support abilities start ready. The times above assume 100% recharge and game speed. They recharge during combat and carry their progress into the next wave. Touch controls use the left stick to move and the right stick to aim and shoot. Tap a support icon to activate it.

Press C at the title to open the field guide. Use the arrow keys to browse. Select a monster and press 1, 2 or 3 for bare, plated or elite. Drag to turn it, use the wheel to zoom and press Space to toggle rotation. Plates appear in wave 3 and helmets in wave 7. Debris and blood stay on the street until the run ends.

## Choose your run

The default **All out** sends 42 enemies in wave 1 and 157 in wave 5. Compared with Classic, that’s 60% more enemies before rounding, 15% faster pursuit and arrivals, and 25% more incoming damage. Try Siege for a smaller step up from Classic, or Patrol for a gentler first run.

Press D to set swarm size, arrival rate, enemy speed, enemy health, damage taken, weapon damage, support recharge and game speed. The preview updates as you move each slider. Apply to remember the settings on this device. Every combination has its own best run. Deploying locks the rules through every wave and armory visit.

## Stay ahead of the pack

Watch the side streets when you run. Some creatures cut across your route and a Runner can break away from the pack behind you. If you leave a group far behind, its survivors can rejoin the chase through other streets. They keep their wounds and broken armor. The armory stays safe until you start the next wave.

## Find your way back

Mercer Street runs through A01. Read the weathered address in the middle of a crossing. Columns run from 01 through 12 and rows run from A through L. On a straight road the city comes back around after 288 metres, roughly 51 seconds of running. Follow the tram rails or look for the emergency entrance and the subway signs. Your old footprints, broken plates and bodies will still be there.

## Open in a browser without a server

`npm run html` makes `dist/Carnage.html`. Open the file directly in a modern browser with WebGL 2 and gzip decompression support. It contains the same game, models, audio and credits. The whole game also works offline.

## Play on Apple silicon

`npm run mac` builds an offline `dist/Carnage.app` on macOS with Xcode. Double-click to play. Control-Command-F toggles full screen. The Swift shell embeds the same HTML, WebAssembly, Three.js and assets as the browser build. It reads them from the signed bundle using WebKit. No server runs in the app.

## Verify

`cargo test` runs the Rust rules. `npm test` builds the review version, exercises the WebAssembly interface, replays a wave and checks long-run effects. `npm run dev -- --review` serves the review build. Append `?trial=wave` to replay the first wave and open the armory or `?trial=swarm` for a 240-creature test. Release builds exclude these fixtures. To compare weapon progression with the release simulation, run `npm run build` then `node Tools/balance.mjs`. Use `node Tools/pressure.mjs` to measure downtime on six routes with the same 40 seeds. Both scripts use Classic for comparisons. Add `--all-out` to test the default game.

For native testing use `npm run mac -- review`, then `python3 Tools/guard.py dist/qa/Carnage.app/Contents/MacOS/Carnage stills` for game frames in `dist/checks`. Other review modes include the following.

| Mode | Checks |
| --- | --- |
| `thunder` | 10.5-second stereo combat clip with a one-second strike and a check of the lit frame count |
| `blackout`, `support` | Opposite aim directions, lightning on and off, gunship trajectory, shockwave and recharge |
| `armor`, `arrivals` | All 36 fittings or one sheet for the four new creatures |
| `compact`, `phone`, `landscape`, `desktop` | Layout and support button hit targets in WebKit |
| `loop`, `survey`, `travel` | Compare the stored ground buffers after a lap, visit every lot and time a full lap at maximum zoom-out |
| `persistence` | 1,040 kills followed by a fresh deployment |
| `stress` | Timed 240-creature encounter with 320 existing kills. Keep the window visible. |
| `clip dist/reel` | 16-second combat replay and the game's own stereo mix |
| `wideStory`, `wideStreet`, `wideRush`, `wideEnd`, `tallCut` | [Record and export both trailers](Docs/Endless.md#recreate-the-films-on-a-retina-mac) |
