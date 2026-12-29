//! One addressable street grid for the game and the renderer. Every solid
//! footprint fits entirely in its block, including clearance for a Brute.
use crate::math::{Dice, V, v};
use std::f32::consts::{FRAC_PI_2, PI};

pub const SIZE: f32 = 24.;
pub const CROSSING: V = v(10.4, 18.5);
pub const BLOCKS: i32 = 12;
const WIDTH: usize = 5;
const HALF: i32 = (WIDTH / 2) as i32;
const LANE: f32 = 4.2;

#[derive(Clone, Copy, PartialEq, Debug)]
pub(crate) struct Solid {
    pub center: V,
    pub axis: V,
    half_spine: f32,
    radius: f32,
}

impl Solid {
    fn car(x: f32, y: f32, angle: f32) -> Self {
        Self {
            center: v(x, y),
            axis: V::X.turn(angle),
            half_spine: 1.28,
            radius: 0.91,
        }
    }

    fn resolve(self, pos: V, radius: f32, pursuit: Option<(V, V)>) -> Option<V> {
        let room = self.radius + radius;
        let d = pos - self.center;
        if d.sq() >= (self.half_spine + room).powi(2) {
            return None;
        }
        let spine =
            self.center + self.axis * d.dot(self.axis).clamp(-self.half_spine, self.half_spine);
        let gap = pos - spine;
        if gap.sq() >= room * room {
            return None;
        }
        let normal = if gap.sq() > 1e-8 {
            gap.unit()
        } else {
            self.axis.perp()
        };
        let edge = spine + normal * room;
        if let Some((from, goal)) = pursuit {
            // A direct pursuit stalls in the middle of a door. Pick the shorter
            // way around, using the same speed as the original move.
            let side = normal.perp();
            let around = side.dot((from - self.center).unit() + (goal - self.center).unit());
            let ahead = if around >= 0. { side } else { side * -1. };
            let tangent = (edge - from).dot(ahead);
            return Some(edge + ahead * ((pos - from).len() - tangent));
        }
        Some(edge)
    }
}

pub(crate) type Block = [Option<Solid>; 5];

// Keep the corner north-east of deployment at (0,0) and its west neighbor
// at (-1,0) regardless of how many laps the operator has made.
fn canonical(n: i32) -> i32 {
    let m = n.rem_euclid(BLOCKS);
    if m >= BLOCKS / 2 { m - BLOCKS } else { m }
}

// The same block always has the same address, independent of combat RNG,
// visit order and the direction from which a player enters the block.
pub(crate) fn seed(x: i32, y: i32) -> u32 {
    let address = x.rem_euclid(BLOCKS) + y.rem_euclid(BLOCKS) * BLOCKS;
    let n = (address as u32).wrapping_mul(0x9e37_79b9) ^ 0x7d35_3a29;
    let m = (n ^ (n >> 15)).wrapping_mul(0x85eb_ca6b);
    (m ^ (m >> 13)) & 0x00ff_ffff
}

pub(crate) fn style(x: i32, y: i32) -> u32 {
    let (x, y) = (canonical(x), canonical(y));
    match (x, y) {
        (0, 0) => 0,
        (-1, 0) => 2,
        (0, -1) => 4,
        (-1, -1) => 5,
        _ => seed(x, y) % 8,
    }
}

pub(crate) fn block(x: i32, y: i32) -> Block {
    let (x, y) = (canonical(x), canonical(y));
    let mut dice = Dice::new(seed(x, y));
    let mut out = [None; 5];
    // Up to four parking lanes around a central lot. Leave most lanes open.
    for (i, place) in out[..4].iter_mut().enumerate() {
        if dice.roll(100) >= 41 {
            continue;
        }
        let u = dice.range(9., 15.);
        let side = if i < 2 { LANE } else { SIZE - LANE };
        let a = dice.range(-0.45, 0.45) + if dice.roll(2) == 1 { PI } else { 0. };
        *place = Some(if i % 2 == 0 {
            Solid::car(u, side, a)
        } else {
            Solid::car(side, u, a + FRAC_PI_2)
        });
    }
    // Preserve the opening junction and its two burning cars.
    match (x, y) {
        (0, 0) => {
            out[0] = Some(Solid::car(12.5, LANE, -0.29));
            out[1] = None;
        }
        (-1, 0) => {
            out[3] = Some(Solid::car(SIZE - LANE, 9., 1.71));
            out[0] = None;
        }
        (0, -1) => {
            out[2] = Some(Solid::car(14.3, SIZE - LANE, 0.13));
            out[1] = None;
        }
        (-1, -1) => {
            out[0] = None;
            out[3] = None;
        }
        _ => {}
    }
    if style(x, y) < 4 {
        out[4] = Some(Solid {
            center: v(SIZE * 0.5, SIZE * 0.5),
            axis: V::X.turn(FRAC_PI_2 * dice.roll(4) as f32),
            half_spine: 1.04,
            radius: 2.66,
        });
    }
    out
}

fn address(p: V) -> [i32; 2] {
    let q = (p - CROSSING) * (1. / SIZE);
    [q.x.floor() as i32, q.y.floor() as i32]
}

fn corner(x: i32, y: i32) -> V {
    CROSSING + v(x as f32, y as f32) * SIZE
}

// Keep a small, allocation-free cache around the player for pursuit and
// separation. Outside the cache, use the same generator directly.
pub(crate) struct Street {
    pub origin: [i32; 2],
    center: [i32; 2],
    nearby: [Block; WIDTH * WIDTH],
}

impl Street {
    pub fn new() -> Self {
        let mut street = Self {
            origin: [0, 0],
            center: [i32::MIN; 2],
            nearby: [[None; 5]; WIDTH * WIDTH],
        };
        street.follow(V::ZERO);
        street
    }

    pub fn follow(&mut self, player: V) {
        let [x, y] = address(player);
        let center = [x + self.origin[0], y + self.origin[1]];
        if center == self.center {
            return;
        }
        self.center = center;
        for (i, tile) in self.nearby.iter_mut().enumerate() {
            *tile = block(
                center[0] + (i % WIDTH) as i32 - HALF,
                center[1] + (i / WIDTH) as i32 - HALF,
            );
        }
    }

    pub fn slide(&self, pos: V, radius: f32) -> V {
        self.resolve(pos, radius, None)
    }

    pub fn chase(&self, from: V, pos: V, goal: V, radius: f32) -> V {
        self.resolve(pos, radius, Some((from, goal)))
    }

    fn resolve(&self, pos: V, radius: f32, pursuit: Option<(V, V)>) -> V {
        let [i, j] = address(pos);
        let [x, y] = [i + self.origin[0], j + self.origin[1]];
        let a = (x - self.center[0] + HALF) as usize;
        let b = (y - self.center[1] + HALF) as usize;
        let distant;
        let tile = if a < WIDTH && b < WIDTH {
            &self.nearby[a + b * WIDTH]
        } else {
            distant = block(x, y);
            &distant
        };
        let base = corner(i, j);
        let local = pos - base;
        for wall in tile.iter().flatten() {
            if let Some(next) = wall.resolve(
                local,
                radius,
                pursuit.map(|(from, goal)| (from - base, goal - base)),
            ) {
                return base + next;
            }
        }
        pos
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses_are_repeatable_and_solids_leave_clear_passages() {
        for y in -24..=24 {
            for x in -24..=24 {
                let tile = block(x, y);
                assert_eq!(tile, block(x, y));
                assert_eq!(tile, block(x - BLOCKS, y + 2 * BLOCKS));
                assert_eq!(style(x, y), style(x + BLOCKS, y - BLOCKS));
                assert_eq!(seed(x, y), seed(x + BLOCKS, y));
                for (i, wall) in tile.iter().enumerate() {
                    let Some(wall) = wall else { continue };
                    let space = wall.radius + wall.half_spine + 0.76;
                    for p in [wall.center.x, wall.center.y] {
                        assert!((space..SIZE - space).contains(&p));
                    }
                    for other in tile[..i].iter().flatten() {
                        // The long sides face the sidewalks. Check the center
                        // segment, including both rounded ends, at short steps.
                        for j in -12..=12 {
                            let p = wall.center + wall.axis * (wall.half_spine * j as f32 / 12.);
                            assert!(
                                other
                                    .resolve(p, wall.radius + 2. * 0.76 + 0.06, None)
                                    .is_none()
                            );
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn a_head_on_pursuit_rounds_both_the_hood_and_the_doors() {
        let street = Street::new();
        for (i, j) in [(0, 0), (-1, 0), (0, -1), (7, -8), (-9, 17)] {
            for wall in block(i, j).into_iter().flatten() {
                let center = corner(i, j) + wall.center;
                for dir in [
                    wall.axis,
                    wall.axis.perp(),
                    wall.axis * -1.,
                    wall.axis.perp() * -1.,
                ] {
                    let span = wall.half_spine + wall.radius + 1.05;
                    let mut pos = center - dir * span;
                    let goal = center + dir * span;
                    for _ in 0..1100 {
                        if (goal - pos).len() < 0.05 {
                            break;
                        }
                        let to = pos + (goal - pos).unit() * 0.025;
                        pos = street.chase(pos, to, goal, 0.76);
                        assert!((street.slide(pos, 0.76) - pos).sq() < 1e-6);
                    }
                    assert!(
                        (goal - pos).len() < 0.05,
                        "{center:?} {dir:?} stalled at {pos:?}"
                    );
                }
            }
        }
    }

    #[test]
    fn movement_hits_a_wreck_but_can_slide_along_it() {
        let street = Street::new();
        let car = block(0, 0)[0].unwrap();
        let axis = car.axis;
        let start = corner(0, 0) + car.center + axis.perp() * (car.radius + 0.36);
        let attempt = start - axis.perp() * 0.04 + axis * 0.02;
        assert!((street.slide(attempt, 0.36) - start - axis * 0.02).sq() < 1e-7);
    }
}
