# Difficulty before deployment

AMIRREZA chose All out as the starting preset. Increase the enemy count by 60 percent and incoming damage by 25 percent. Start with a 15 percent increase in pursuit speed and arrival rate. Keep the rest at Classic values. Let the player use a gentler preset, return to Classic, try an intermediate setting or tune eight sliders. Keep the dark street, amber selection color, compact controls and unobstructed combat view.

## Plan

1. Try the controls in a standalone interactive menu with real wave counts. Make preset changes reversible. Identify modified settings as Custom and show what the selected value does.
2. Read settings once when deploying from the title or starting again after death. Keep them through the armory. Save the settings locally and record the best run for the exact combination. Keep previous personal records under Classic.
3. Use Rust to validate and apply the eight percentages. Scale each wave from its original count and round once. Apply arrival rate to the gap between spawns and packs. Let speed change pursuit while retaining attack warning times and special moves. Scale health before any shots land. Preserve the existing separate armor. Scale all damage taken, including projectiles and ruptures. Scale all five weapons and their displayed upgrade stats, leaving support damage independent.
4. Faster support recharge shortens both cooldowns. Game speed changes simulation time, including those cooldowns. Keep music, sound effects and the one-second lightning reveal in real time. Pause still suspends the game.
5. Test the boundaries, actual deployments, paid upgrades and transitions between runs. Confirm there is no way to change the rules in a live wave, from pause or in the armory. Compare the Classic control runs with e8edd9b and measure All out. Test pointer, keyboard, touch and narrow displays. Record both trailers with the updated combat.

## Shipped settings

| Preset | Swarm | Arrival | Pursuit | Health | Damage taken | Weapons | Recharge | Game speed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Patrol | 75% | 85% | 90% | 90% | 75% | 115% | 125% | 100% |
| Classic | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Siege | 135% | 110% | 105% | 100% | 100% | 100% | 100% | 100% |
| All out | 160% | 115% | 115% | 100% | 125% | 100% | 100% | 100% |

Press D at the title or after death. The menu remembers the last custom set when comparing it with a preset. Apply saves both the selected profile and the custom values on the device. Cancel discards the draft. The eight percentages form the record key, so returning one slider to its former setting restores the corresponding best run. Rust accepts changes only at deployment from the title or after death.

## Release checks

The offline build retained a 165% swarm and 105% recharge after reloading. The preview and first wave both showed 43 opponents. Pause showed 2m 23s for the airstrike and 1m 55s for the shockwave. D left the paused run unchanged. At six different game speeds from 50% to 175%, the measured lightning duration stayed within one 60 Hz frame of one real second. The [weapon and route trials](Swarm.md) compare the two main profiles on identical seeds.
