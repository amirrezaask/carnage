# Carnage · Blackout

AMIRREZA wants a ruined city street at night, a much smaller visible area, larger waves, more monster types and rechargeable support. Keep the existing perspective, camera zoom, gun feel, persistent remains and shop. The last industrial build stays available in Git at c7dd928.

## Street and visibility

Replace the yard with Mercer Street during a blackout. Frame the operator at a damaged intersection with worn traffic paint, wet asphalt, wrecks, torn masonry and the remains of the city grid. Leave room to circle a swarm. Keep sightlines open on the near side of the camera. Use the existing weather cycle. The operator carries a small pool of light and a longer beam that follows the mouse or the right thumb. Lightning briefly exposes the street. Let players read a dangerous attack in the dark without lighting the entire mob. Preserve the lightning toggle.

Prototype the lighting and HUD in the playable browser build. Review a dark frame, a frame aimed the opposite way and a lightning reveal at combat zoom. Also check the wider title and closest zoom. Keep equipment previews independently lit.

## Support

Both abilities start ready. Q calls in a gunship. Mark a lane from the operator along the current aim, then hit successive points in that lane. The operator can move and turn while the run plays out. E causes a radial shockwave that clears nearby hostile shots and pushes and briefly stuns survivors. Neither ability consumes ammo or causes friendly fire. Award kill credit, break armor and leave remains through the normal combat rules.

Start with a 150-second airstrike and a 120-second shockwave recharge. Count only live combat time, carry it between waves and reset on a new run. One charge each. Show readiness and remaining time in the HUD. Support keyboard and touch, keep manual fire and avoid a dash. Route both cues through the effects control.

## Swarm

Increase the opening wave and the growth of later waves. Introduce a fast hunter, a web-casting spider, an explosive close-range attacker and a creature that responds to the flashlight. Give each a distinct tell, counterplay, fitted breakable armor, movement and remains. Use credited, redistributable rigs. Check earned cash and survival on the same seeded runs as the last build before settling the numbers.

## Delivery order

1. Publish the existing main branch to the requested GitHub repository.
2. Check the licensed assets, prepare them in Blender and test the street in gameplay.
3. Exercise support, monster behavior, armor, wave counts, cooldowns and transitions in Rust and through the WebAssembly bridge.
4. Iterate on visibility, performance, audio and balance on the Mac. Verify the offline HTML and native package. Capture actual combat with both abilities.
5. Merge verified changes into main and confirm the remote revision.

## First playable release

AMIRREZA approved this version on 2026-12-29. Blackout ships as 0.3.0 and keeps the existing save identity for high scores and sound preferences. The [field notes](Swarm.md) list the new encounters, the two support charges and the 40-seed progression checks.

The Mac test uses a 1920 × 1080 drawing buffer, a 30-frame warmup and 180 measured frames. Three runs with 320 earlier kills averaged 235.55 visible attackers and 60.35–60.86 frames per second on the M5 Pro. The 95th percentile frame time ranged from 22 to 24 ms. These are measurements from a scripted encounter in the native review build. The release excludes the test controls.

The capture uses the game’s WebAssembly simulation, the ordinary weapon rules and a scripted mix of movement, aim, manual fire and support. It opens on wave 14 with 86 attackers already deployed and weapons at levels four and five. The 16-second replay ends with 107 kills and 55 health.
