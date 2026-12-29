# Beyond Mercer Street

AMIRREZA wants the dark street to feel as if it never ends. Keep the approved build at e9ff3b2 as the baseline. The first deliverable is the playable city. Record the trailer after the city works.

## Traversal

AMIRREZA chose a seamless loop that eventually brings the player back to familiar corners. Wrap both axes of a 12 by 12 city with 24-metre blocks. Let the player take any direction without a loading screen, a visible edge or a forced turn. Use familiar intersections, numbered road markings, distinct landmarks and changes in wreck placement to make different stretches recognizable. Preserve the wet road, pools of amber light, lightning, zoom and small flashlight cone.

Build beyond the camera even at full zoom and in a storm. Keep a bounded neighborhood in the renderer and reuse its geometry and lights. The block address determines the same layout on return. Rust supplies solid footprints to the renderer. Keep the simulation accurate at long distances.

Spawn packs around the current player instead of the original yard. Ensure the last enemies can close when the player runs. Preserve health, armor, shot ownership, kills and rewards. Test long straight routes, retracing and turning, crossings during support, road-boundary combat and return visits to old blood and bodies. Compare the same paid progression trials to the approved version.

## What the city remembers

A01 marks the corner where Mercer meets the first avenue. Eight kinds of lot mix derelict shops, clinics, transit entrances and power installations with open ground. The signs and road paint belong to the block. The torch, rain and lightning follow the current moment in the run.

Rust keeps a 5 by 5 neighborhood of collision shapes. The drawing code asks Rust for the same poses. Crossing a full lap subtracts 288 metres from the local coordinates of the player, enemies, projectiles and pending airstrike. The camera, flying debris, tracers, shockwave and boot prints follow that change together.

Three.js draws a 4 by 4 neighborhood. The ground and settled meshes each keep a texture divided into sixteen squares. Paint and mesh transforms are saved by city address until the run ends. Only changes are drawn during a fight. When an old square comes back into range, its records are replayed in order. This keeps the GPU allocation fixed. The CPU records grow with the number of impacts in the run.

## Checks

- A Rust test travels 9,408 metres, turns 98 intersections apart, then returns to the start. Another fires a rocket and calls an airstrike across the coordinate shift. The enemy arrival test exercises 512 approaches after a diagonal crossing.
- In the Mac review build, `survey` draws every block and checks the view from behind each type of building. `loop` takes the same journey as a player running east, at 120 simulation steps per second. It captures the frames on both sides of the coordinate shift and the return to Mercer. It reads back both settled-mesh textures and the blood mask, comparing every byte of the starting square.
- The first measured lap took 51.44 seconds of game time. The stored surfaces were identical at the end of the lap. The new `travel` test advances the simulation six times faster than real time while drawing every frame at the widest zoom. Keep its window visible because macOS can suspend the WebKit display link when covered.

## Storm pass

The weather change requested after the first city build ships in 0.4.1. During thunderstorms a single hard strike lights the scene and the distant fog. It holds long enough to read the whole pack and fades to the normal torch view after a second. Strike timing and weather transitions stay in Rust. The audio layer catches the first lit frame even if the display misses the peak. The native `thunder` check records the actual frame sequence and mix. At 30 fps it measured frames 119 through 148 inclusive.

## Pressure on open roads

AMIRREZA found long rests during a live wave, especially after running across the new loop. Keep the armory as the guaranteed break. Bring the wave in from all sides, have pursuers cut across a moving player's route, and let isolated survivors rejoin from side streets in the dark. Preserve the existing wave totals, injury, armor, support, attack warnings and payout. Never move a visible enemy or move one during a lightning reveal.

Measure the same 40 starts on each route with `node Tools/pressure.mjs`. On the 0.4.1 release, the median longest time with nothing inside nine metres was 10.27 seconds when running east with a pistol and 34.23 seconds when circling. Check that the first wave is still beatable with the starter weapon and rerun the paid progression tests. Improve the close lightning crack and give the thunder room to roll through the street, including under the metal score.

In 0.4.2 normal fog is fully opaque at 14 metres. New arrivals start at least 4.5 metres beyond that limit, with extra room for projected heads and shadows. Repositioning only affects survivors at least 21.5 metres out and happens one at a time. It stops before lightning and resumes after the whole reveal. During a flash new arrivals enter beyond the 26-metre storm horizon. Airstrike targets stay in place until the last bomb falls. See the [seeded results](Swarm.md) for all six routes and the upgrade trials.

## Capture

Check the production game, the offline file and the Mac bundle. AMIRREZA chose two cuts, a widescreen trailer and a short vertical teaser. Use actual Three.js scenes and combat, including travel through several streets, new monsters, the gunship, shockwave and a lightning reveal. Use the original Carnage score and effects. Finish on the title. Verify the exported picture and sound.

## The two cuts

The 48-second trailer opens with an original radio call. The same operator passes the same burning sedan outside Relay House, with fresh remains on the second pass. Lightning reveals the pack. The 19.2-second portrait cut opens on the shockwave and reframes the gunship pass along the long axis of the screen.

The isometric fights use the WebAssembly simulation, the actual weapons, the normal HUD when shown, and scripted controls. The first pistol encounter starts on All out. Later shots use the review build to stage different waves, loadouts, intersections and weather timing. The operator, creature and street inserts use the same rendered assets with custom cameras, focus and lighting. Some impacts play in slow motion. These camera moves are exclusive to the reels. The playable game stays fixed-isometric.

The soundtrack combines the original Turbine Yard score and in-game sound effects. Sound generated the fictional operator’s voice for this trailer. The edited line is in `Art/Trailer/dispatch.wav`. The captions in `Art/Trailer/dispatch.srt` are optional on the widescreen cut. Asset credits are embedded in both MP4 files and included in the game.

### Recreate the films on a Retina Mac

After installing the game dependencies, install FFmpeg with libx264 if needed. From the repository root, run these commands with at least 3 GB of temporary space for the five frame sequences and encoded files. The review app records its own WebKit surface and exits between reels. Give the app a display with a 2× backing scale. Keep all five captures from the same build.

```sh
set -e
npm run mac -- review
for reel in wideStory wideStreet wideRush wideEnd tallCut
do
  python3 Tools/guard.py dist/qa/Carnage.app/Contents/MacOS/Carnage "$reel" "dist/negatives/$reel"
done
for cut in wide tall
do
  python3 Tools/guard.py node Tools/trailer.mjs "$cut" picture
  python3 Tools/guard.py node Tools/trailer.mjs "$cut" mix
  python3 Tools/guard.py node Tools/trailer.mjs "$cut" export
done
```

Each frame advances the recording clock by exactly 1,600 stereo samples at 48 kHz. A slow GPU can extend the capture time without changing the action. The video encoder checks the numbered frames before encoding. The two cuts export to `dist/Carnage-Trailer.mp4` and `dist/Carnage-Teaser.mp4`. Rerun just `mix` and `export` to change the sound over an existing picture.

The first delivery passed a complete audio and video decode. The wide file has 1,440 frames at 1920 × 1080 and the portrait file has 576 frames at 1080 × 1920. Both run at 30 fps. The English captions survived an extraction and text comparison. The finished mixes measured −16.0 and −15.2 LUFS with true peaks below −1.7 dBFS.
