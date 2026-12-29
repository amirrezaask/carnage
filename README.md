# Carnage

A single-player, fixed-isometric survival shooter. Rust runs combat and weather in WebAssembly. Three.js draws the yard and the credited Blender cast. The Mac app uses the system WebKit runtime.

See the [brief](Docs/Intent.md), [implementation plan](Docs/Port.md), [model credits](Art/Cast/CREDITS.md) and [environment sources](Art/README.md).

## Run locally

Install a current Rust toolchain, Node.js, npm and Blender 4.5 in Applications. The first build prepares the models from the included sources. Later builds reuse `Intermediate/Exchange`.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run build
npm run dev
```

Open [the local game](http://127.0.0.1:4173/). Press Enter to deploy. Move with WASD, aim with the mouse, fire with the left button and reload with R. Use the wheel to zoom, 1–5 to change weapons and P or Escape to pause. In the armory, Enter buys or improves the selected weapon and Space starts the next wave. From the title press C to examine the models. M toggles music, F toggles effects and L toggles lightning.

## Open in a browser without a server

`npm run html` makes `dist/Carnage.html`. Open the file directly in a modern browser with WebGL 2 and gzip decompression support. It contains the same game, models, audio and credits. The whole game also works offline.

## Play on Apple silicon

`npm run mac` builds an offline `dist/Carnage.app` on macOS with Xcode. Double-click to play. Control-Command-F toggles full screen. The Swift shell embeds the same HTML, WebAssembly, Three.js and assets as the browser build. It reads them from the signed bundle using WebKit. No server runs in the app.

## Verify

`cargo test` runs the Rust rules. `npm run build -- --review && npm test` also exercises the WebAssembly interface and a repeatable full-wave replay. `npm run dev -- --review` serves the review build. Append `?trial=wave` to replay the first wave and open the armory or `?trial=swarm` for a 240-creature test. Release builds exclude these fixtures.

For native testing use `npm run mac -- review`, then `python3 Tools/guard.py dist/qa/Carnage.app/Contents/MacOS/Carnage stills` for game frames in `dist/checks`. Replace `stills` with `perf` for a timed wave. Keep the window visible during this test because WebKit suspends animation when the app is covered.
