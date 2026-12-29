# Mac and browser migration

AMIRREZA chose Rust and Three.js on 2026-12-29. Remove Carnage’s engine-specific project and build products only. Keep the system engine installation and launcher.

1. Preserve the Blender tools, licensed originals, prepared glTF models, audio, credits and icon. Reproduce the combat and weather rules with fixed steps and repeatable Rust tests.
2. Pass one flat frame of state from WebAssembly to JavaScript. Share draw calls for animated attackers. Match the fixed-angle reference with wet surfaces, steam, rain, industrial lighting and motion.
3. Exercise deployment, movement, manual fire, five weapons, upgrades, inspection, defeat and replay. Capture actual frames and measure the heavy swarm in a release build.
4. Bundle the same web build in a local Mac window with no game server or external network dependencies. Verify both interfaces, publish the playable build and remove only the old project outputs.

The matching artwork and mechanics are the acceptance criteria. The previous renderer and build chain remain recoverable in the project history at 9f45261.
