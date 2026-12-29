# Swarm and weapon balance

## Surviving Mercer Street

Each kill pays $10. Wave 1 leaves $260, enough for a $180 pump shotgun with $80 to spare. The armory replenishes every owned magazine and restores up to 45 health when you leave. Wrecks and occupied lots block movement. Keep firing as a pack splits around the obstacle. If you outrun a pack by several blocks, surviving attackers can catch up from a side street. They keep any damage you dealt.

| Wave | Enemies | First encounter | Response |
| ---: | ---: | --- | --- |
| 1 | 26 | Runner and Hound | Keep a gap. Fire at the Hound when you hear it snarl and see it crouch before a sprint. |
| 2 | 44 | Brute and Stalker | Keep moving past the heavy while watching the flanks. |
| 3 | 62 | Spitter, Weaver and plated enemies | Cross the acid shot. Listen for clicking and sidestep the blue thread. A web slows you for 1.55 seconds. |
| 4 | 80 | Leaper and Shade | Step off the Leaper’s path. Swing your beam toward the Shade’s cry to slow it from 4.65 to 0.62 metres per second. |
| 5 | 98 | Stinger and Husk | Slip between the three barbs. Shoot the swelling Husk or get beyond its red ring within 0.9 seconds. Both earn the bounty. |
| 6 | 116 | Ravager | Step off its marked charge line and fire while it recovers. |
| 7 | 134 | Bellower and elites | Kill the howler early. A howl speeds up nearby allies by 25% for 2.4 seconds. |
| 10 | 188 | All twelve species | Draw enemies into a line before calling in support. |

Waves add 18 enemies each, up from 14. They arrive in packs with a 2.25-second break between packs. At most 320 can be alive at once. All twelve species have three ranks. Plated enemies carry a breastplate. Elites also have a helmet with a red visor. Each piece absorbs 34 damage on light creatures, 52 on Ravagers and Shades and 74 on Brutes and Bellowers. The helmet comes off first. Excess damage carries through to the next piece or the body.

## Support

Both charges start full. The timers run only in combat and carry across waves. Neither ability costs ammunition or damages you.

- **Q · Airstrike** locks your current aim and marks six targets, 3 to 18 metres away. The first bomb lands after 0.75 seconds. Turn and shoot while the gunship finishes the pass. It recharges in 150 seconds.
- **E · Shockwave** breaks webs and clears hostile shots within 6.25 metres. Close enemies take the most damage. Survivors are pushed away and stunned for 1.24 seconds. It recharges in 120 seconds.

The three new attack warnings and the Shade’s approach sound come from the side of the screen where the creature is. Hold the flashlight on the Shade to slow it within 11 metres. Lightning briefly exposes the street, but only your beam slows the Shade.

## Why the upgrades taper

All guns used to reach 2.4 times their starting damage. The last two upgrades now have smaller damage gains and cost more. The tracer still reaches 2.4 times its starting width. The shotgun fires nine pellets per shell. Rockets deal full damage inside 1.4 metres, taper to 20% at 4.8 metres and deal no damage outside the blast.

| Weapon | Price | Damage at level 1 | Damage at level 5 | Magazine | Total cost through level 5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pistol | Starter | 36 | 64.8 | 15 | $1,540 |
| Pump shotgun | $180 | 34 × 9 | 53.6 × 9 | 8 | $2,560 |
| Assault rifle | $340 | 30 | 49.2 | 32 | $3,462 |
| Minigun | $800 | 24 | 36.3 | 140 | $6,064 |
| Rocket launcher | $1,200 | 225 | 333 | 5 | $8,340 |

## Repeatable playtest

Build with `npm run build` and run `node Tools/balance.mjs`. Each plan starts with the pistol on the same 40 seeds. The controller moves in a circle, aims at the nearest enemy and holds fire inside 15 metres, or 14 with the shotgun. It spends earned cash in the armory. These scripted runs measure the impact of rule changes. Human players can dodge, conserve support for a later pack and react to sound.

| Loadout | Cleared wave 4 | Cleared wave 7 | Cleared wave 10 |
| --- | ---: | ---: | ---: |
| Shotgun → rifle → minigun | 39 | 33 | 11 |
| Same with automatic support | 39 | 35 | 20 |
| Same with support and limited sight | 32 | 17 | 2 |
| Pistol | 21 | 0 | 0 |
| Pump shotgun | 35 | 1 | 0 |
| Assault rifle | 34 | 31 | 2 |
| Minigun | 37 | 35 | 21 |
| Rocket launcher | 30 | 4 | 0 |
| Shotgun → rifle → launcher, targeting groups | 39 | 1 | 0 |

Single-weapon plans prioritize upgrades on that gun. The two heavy plans buy a shotgun first while saving. The mixed plans use the shotgun on wave 2, the rifle on waves 3 and 4 and buy the heavy as soon as funds allow afterward. The final plan targets groups near the player. It averaged 3.06 kills per rocket over 1,951 launches. Switch to sustained gunfire against scattered enemies.

The support controller uses E with five nearby threats, or three while webbed. It calls Q when it sees eight lined up. Those fixed triggers spend a charge even if the group could fall to gunfire, so the results vary by wave. Only the limited-sight run restricts targeting to a small pool, a sweeping beam and brief lightning flashes. All 40 of those runs cleared the first wave. The open routes give more room to kite. With the one-second lightning reveal, 32 limited-sight runs cleared wave 4 and two cleared wave 10. On the first Blackout street 27 cleared wave 4 and zero cleared wave 10.

## Remains

Recent bodies, severed pieces and broken armor use instanced meshes. Once settled, older pieces go into a fixed-size layer that stores surface color, depth, normals and roughness for the fixed camera angle. Lights still affect the old debris. Blood, footmarks and contact shadows use a separate ground texture. The renderer only keeps a neighborhood of sixteen squares on the GPU. It stores compact placement records for the rest of the city and redraws an old square as you approach it. New piles can cover old ones. Nothing expires on a timer or on leaving the view. A new run or a return to the title clears the street.
