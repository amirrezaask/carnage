# Swarm and weapon balance

## Surviving the yard

Each kill pays $10. Wave 1 leaves $200, enough to buy the pump shotgun for $180. On departure the armory replenishes every owned magazine and restores up to 45 health. The yard stays as you left it.

| Wave | Enemies | First encounter | Response |
| ---: | ---: | --- | --- |
| 1 | 20 | Runner | Keep a gap and make the pack follow you. |
| 2 | 34 | Brute and Stalker | Keep moving past the heavy while watching the flanks. |
| 3 | 48 | Spitter and plated enemies | Cross the acid shot and look for the amber plate. |
| 4 | 62 | Leaper | Break sideways when it crouches. |
| 5 | 76 | Stinger | Dodge through the gaps between three barbs. |
| 6 | 90 | Ravager | Step off its marked charge line and fire while it recovers. |
| 7 | 104 | Bellower and elites | Kill the howler early. A howl speeds up nearby allies by 25% for 2.4 seconds. |

Waves add 14 enemies each and arrive in packs. At most 320 can be alive at once. All eight species have three ranks. Plated enemies carry a breastplate. Elites also have a helmet with a red visor. Each piece absorbs 34 damage on light creatures, 52 on Ravagers and 74 on Brutes and Bellowers. The helmet comes off first. Excess damage carries through to the next piece or the body.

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

Build with `npm run build` and run `node Tools/balance.mjs`. Each plan starts from the pistol on the same 40 seeds. The controller circles the yard, aims at the nearest enemy and holds fire inside 15 metres, or 14 with the shotgun. It spends earned cash in the armory. These scripted runs measure the impact of rule changes. They cannot predict human win rates.

| Loadout | Cleared wave 4 | Cleared wave 7 | Cleared wave 10 |
| --- | ---: | ---: | ---: |
| Shotgun → rifle → minigun | 40 | 31 | 9 |
| Pistol | 17 | 0 | 0 |
| Pump shotgun | 20 | 0 | 0 |
| Assault rifle | 33 | 23 | 1 |
| Minigun | 34 | 30 | 11 |
| Rocket launcher | 17 | 0 | 0 |
| Shotgun → rifle → launcher, targeting groups | 40 | 4 | 0 |

Single-weapon plans prioritize upgrades on that gun. The two heavy plans buy a shotgun first while saving. The mixed plans use the shotgun on wave 2, the rifle on waves 3 and 4 and buy the heavy as soon as funds allow afterward. The final plan targets groups near the player. It averaged 2.73 kills per rocket over 1,284 launches. The launcher works well to break up a pack. Use sustained gunfire on scattered enemies.

## Remains

Recent bodies, severed pieces and broken armor use instanced meshes. Once settled, older pieces go into a fixed-size layer that stores surface color, depth, normals and roughness for the fixed camera angle. Lights still affect the old debris. Blood, footmarks and contact shadows use a separate ground texture. New piles can cover old ones. Nothing expires on a timer or on leaving the view. A new run or a return to the title clears the yard.
