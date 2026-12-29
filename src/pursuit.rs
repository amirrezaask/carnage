//! Distribute a finite wave around the operator. Redirect the same surviving
//! attackers through the dark when a long run would leave them a block behind.
use crate::arena::DT;
use crate::math::{Dice, V};
use crate::street::Street;
use crate::threat::{Enemy, Kind};
use std::f32::consts::{FRAC_PI_4, TAU};

// Shared with the screen-space fog. Allow for the projection of heads,
// shadows and long tails, even on a wide or portrait display.
pub(crate) const BLACKOUT: f32 = 14.;
const MARGIN: f32 = 4.5;
const ENTRY: f32 = BLACKOUT + MARGIN;

#[derive(Default)]
pub(crate) struct Pursuit {
    pub velocity: V,
    sector: f32,
    delay: u16,
    side: usize,
    quiet: u16,
    pub hunter: Option<u32>,
}

impl Pursuit {
    // Let one runner break from a trailing pack. Keep its commitment until
    // contact or a change of course, so circling doesn't fix the pack at
    // exactly the distance where it would otherwise slow down.
    pub fn hunt(&mut self, player: V, foes: &[Enemy]) {
        if self.velocity.sq() < 4. {
            self.hunter = None;
            self.quiet = 0;
            return;
        }
        let mut nearest = f32::INFINITY;
        let mut candidate = None;
        let mut crowded = false;
        for e in foes {
            let gap = player - e.pos;
            let d2 = gap.sq();
            if d2 < 4. * 4. {
                crowded = true;
            }
            if e.kind == Kind::Runner && e.stun <= 0. && gap.dot(self.velocity) > 0. {
                if self.hunter == Some(e.id) && d2 > 0.78 * 0.78 {
                    return;
                }
                if d2 < nearest {
                    nearest = d2;
                    candidate = Some(e.id);
                }
            }
        }
        self.quiet = if crowded {
            0
        } else {
            self.quiet.saturating_add(1)
        };
        self.hunter = if self.quiet < 180 { None } else { candidate };
    }

    pub fn track(&mut self, step: V) {
        // Use actual travel after collision, so pressing into a wall cannot
        // bait the pack. Smooth brief changes of direction at road corners.
        self.velocity += (step * DT.recip() - self.velocity) * 0.055;
        if self.velocity.sq() < 0.04 {
            self.velocity = V::ZERO;
        }
    }

    pub fn arrival(
        &mut self,
        dice: &mut Dice,
        street: &Street,
        player: V,
        slot: usize,
        dark: bool,
    ) -> V {
        // Each group visits eight compass sectors in a different order from
        // a simple clockwise sweep. Keep a little unpredictability per entry.
        if slot.is_multiple_of(8) {
            self.sector = dice.range(0., TAU);
        }
        let offset = ((slot * 3) % 8) as f32 * FRAC_PI_4;
        let mut dir = V::X.turn(self.sector + offset + dice.range(-0.2, 0.2));
        if self.velocity.sq() > 0.04 {
            let path = self.velocity.unit();
            dir = if slot % 4 == 3 {
                path.turn(dice.range(-0.38, 0.38))
            } else {
                (dir + path * 0.24).unit()
            };
        }
        // While the lightning can expose a whole intersection, route all new
        // arrivals beyond the 26 m storm horizon.
        let min = if dark { ENTRY } else { 26. + MARGIN };
        entrance(street, player, dir, min, dice.range(0., 7.5))
    }

    pub fn intercept(
        &mut self,
        dice: &mut Dice,
        street: &Street,
        player: V,
        foes: &mut [Enemy],
        dark: bool,
    ) {
        if self.delay > 0 {
            self.delay -= 1;
            return;
        }
        if !dark || foes.is_empty() {
            return;
        }
        let mut farthest = 21.5 * 21.5;
        let mut target = None;
        let mut close = 0;
        for (i, e) in foes.iter().enumerate() {
            let gap = player - e.pos;
            let d2 = gap.sq();
            if d2 < 9.5 * 9.5 {
                close += 1;
            }
            if d2 > farthest
                && (gap.dot(self.velocity) > 0. || d2 > 32. * 32.)
                && e.hurt == 0.
                && e.windup == 0.
                && e.rush == 0.
                && e.stun == 0.
            {
                farthest = d2;
                target = Some(i);
            }
        }
        let Some(index) = target else {
            self.delay = 5;
            return;
        };
        let e = &mut foes[index];
        // Stagger the chase. If the street is already full, give the player
        // a chance to fight their way out before the next interception.
        self.delay = match close {
            0..=2 => 31,
            3..=6 => 57,
            _ => 104,
        };
        let path = if self.velocity.sq() > 0.16 {
            self.velocity.unit()
        } else {
            (player - e.pos).unit()
        };
        let angles = [0., 0.58, -0.46, 0.15, -0.73, 0.39];
        let angle = angles[self.side] + dice.range(-0.16, 0.16);
        self.side = (self.side + 1) % angles.len();
        let dir = path.turn(angle);
        e.pos = entrance(street, player, dir, ENTRY, dice.range(0., 1.8));
        e.facing = (player - e.pos).unit();
    }
}

fn entrance(street: &Street, origin: V, dir: V, min: f32, extra: f32) -> V {
    // When the near side of a building would push the actor out of the
    // fog, try the shoulder of the road instead. Check the resolved position.
    for turn in [0., 0.18, -0.18, 0.38, -0.38] {
        let p = origin + dir.turn(turn) * (min + extra);
        let point = street.slide(p, 0.76);
        if (point - origin).sq() >= min * min {
            return point;
        }
    }
    street.slide(origin + dir * (min + 5.), 0.76)
}
