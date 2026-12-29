# Carnage

A Mac-first Unreal Engine 5.9 arena shooter in a rain-soaked industrial yard. The player earns money from mutant kills and visits an armory after every wave. See [the design brief](Docs/Intent.md), [character and weapon credits](Art/Cast/CREDITS.md) and [environment sources](Art/README.md).

## Local workflow

Run `Tools/mac.sh play` to build and play. The first run prepares missing Blender exchange files and imports game content. Keep hand-made Unreal assets outside Content/Carnage/Models and Content/Carnage/Audio. These generated folders are local to each checkout.

From the repository root, use `Tools/test.sh` for the portable C++ simulation checks. These run without Unreal. The Mac script uses Xcode.app for this process only. Override UE_ROOT if the engine lives outside /Users/Shared/Epic Games/UE_5.9.

1. `Tools/model.sh` prepares GLB exchange files from Blender 4.5 in Intermediate/Exchange. Use `Tools/model.sh preview` to also save a packed Blender scene and render a reference frame in Intermediate. This offline study uses the game assets with separate studio lights, steam and rain.
2. `Tools/mac.sh build` builds the Unreal Editor module.
3. `Tools/mac.sh import` converts prepared models and audio into project assets. Only needed for initial setup or art changes.
4. `Tools/mac.sh play` starts a windowed game. `Tools/mac.sh editor` starts the editor. Press Play to generate the arena from the empty Entry level.

## Controls

| Key | Action |
| --- | --- |
| Enter or click | Start the first wave |
| C on the title screen | Inspect the cast and weapons or return to the title |
| Left and right arrows, A and D, wheel | Browse, rotate and zoom in inspection mode |
| P | Pause or resume |
| L | Toggle lightning flashes |
| WASD | Move relative to the screen |
| Mouse and left button | Aim and fire |
| Mouse wheel | Zoom without changing angle |
| R | Reload |
| 1 through 5 | Equip purchased weapon or inspect armory slot |
| Enter | Buy, upgrade or restart after death |
| Space | Leave the armory and start the next wave |
| M | Toggle music independently of effects |

## Source structure

- Source/Carnage/Run.h contains wave rules, weapon economy, ammunition and weather.
- Source/Carnage/Arena.h simulates enemies, movement, projectiles, impacts and combat.
- Source/Carnage/StormMode.cpp connects the simulation to Unreal input, rendering, audio and HUD.
- Art/Cast contains the attributed original meshes, rigs and clips. Tools/cast.py normalizes scale and samples twelve stride poses from each skeleton. Rebuild exchange files with Tools/model.sh and validate them with python3 Tools/check_art.py.
- Tools/model.py builds the industrial bays, drainage strips and marked concrete and assembles the licensed props.
- Art/Audio holds the original audio generated for Carnage with Sound.

Run `Tools/mac.sh review` for an unattended 1080p windowed check of the deployment screen, combat, armory, defeat and swarm scenes. It writes frames to Saved/Screenshots. The project log measures the animated 200-creature title scene and a simulated wave 25 with automatic firing and 240 attackers. The onscreen count samples projected body centers across the screen every 20 frames. This is a development check using the editor executable. Profile a packaged build separately.
