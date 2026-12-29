# Environment sources

## Mercer Street

The [Asphalt 02](https://polyhaven.com/a/asphalt_02) maps are from Poly Haven under [CC0](https://polyhaven.com/license). The following works carry [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were distributed by the [Allen Institute for AI in Objaverse 1.0](https://huggingface.co/datasets/allenai/objaverse), [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). Carnage uses parts of the models with new scales, transforms, lower polygon counts, smaller maps and adjusted materials. Tools/street.py prepares the kit in Blender. The game places the debris, adds paint and constructs the streets, damage, lighting and weather.

- [Burned-out Cars](https://sketchfab.com/models/701066df6b914fd08318524c7ccd96a7) by Renafox
- [Ruin Building](https://sketchfab.com/models/184d70cc473540749206cc7d8f9917b8) by nermin
- [Heap of construction old debris bricks, remake](https://sketchfab.com/models/0ab5415789a1454a925d82f0650910ff) by RaynaudL, based on the original by matousekfoto
- [Fire hydrant](https://sketchfab.com/models/1d74e6c3d0a1417fa0b45ee8baf032ae) by Spellkaze
- [Old Dumpster Low Poly](https://sketchfab.com/models/f77c43a407244009ba49d16540a03515) by Michele.Passerino
- [Traffic Light 12in](https://sketchfab.com/models/d8a64bf6320b489ca6aabc02001722cb) by Kenetics
- [Street lamp](https://sketchfab.com/models/f65611997883426bb7c56336b8fd4c36) by pawlnq
- [Heavy VTOL gunship](https://sketchfab.com/models/86d336e0fa6f40329de8cda4a71d8a17) by Kai Xiang

## Industrial kit

The street reuses the concrete and grated drains. The rest of the industrial kit is available in the original yard study with `bash Tools/model.sh preview`. Normal builds omit those props.

Blender 4.5 imports the following [CC0 assets](https://polyhaven.com/license) from Poly Haven at 1K and packs meshes, textures and tangents into GLB files. Run Blender in background with --factory-startup -P Tools/props.py to refresh them. Source checksums are verified on import.

- [Flood Lights](https://polyhaven.com/a/flood_lights)
- [Old Military Crate](https://polyhaven.com/a/old_military_crate)
- [Modular Industrial Pipes 01](https://polyhaven.com/a/modular_industrial_pipes_01)
- [Hangar Concrete Floor](https://polyhaven.com/a/hangar_concrete_floor) at 2K with adjusted wet roughness in Tools/model.py
- [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) on turbine bays.

## Audio

Turbine Yard is an original 102.4-second instrumental metal cue generated for Carnage with Sound. It plays during combat. The title and armory use a quieter electronic cue. Weapons combine new Sound recordings with the original Carnage effects, trimmed, layered and levelled for different firing rates. The rotary weapon has separate spin and wind-down layers.

Blackout adds two original Sound cues for the gunship flyover and the shockwave. Both are high-pass filtered, levelled and resampled to stereo 32 kHz for the effects bus.

The Hound, Weaver, Husk and Shade have four original Sound warning calls. Each was edited for attack timing and mixed down to mono at 32 kHz. Web Audio places the call to the left or right of the operator in camera space.

The Mercer Street thunderclap layers three original Sound recordings. An electrical snap, a pair of offset building reflections and a continuous thunder roll play as one 6.25-second stereo cue. The music dips briefly at the start of the flash. Gunfire and monster warnings stay at their normal level.
