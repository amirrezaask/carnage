//! Burned-out vehicles are low enough to shoot over. Their rounded footprints
//! let a moving operator slide along the doors and a pack split around the ends.
use crate::math::{V, v};

// Shared with the renderer through carnage_street. Metres and heading in radians.
pub(crate) const LAYOUT: [[f32; 3]; 12] = [
    [22.9, 22.7, -0.29],
    [9.6, 23.8, 1.71],
    [24.7, 13.3, 0.13],
    [7.7, 5.6, 0.44],
    [-6.6, 23.4, -0.12],
    [-22.4, 14.2, 2.71],
    [-23.8, -4.7, -0.33],
    [-5.7, -5.2, 2.95],
    [22.6, -4.9, 2.87],
    [12.5, -23.8, 1.93],
    [-3.6, -14.1, 0.23],
    [-20.3, -23.2, 0.35],
];

const HALF_SPINE: f32 = 1.28;
const WIDTH: f32 = 0.91;

pub(crate) struct Street {
    axes: [V; LAYOUT.len()],
}

impl Street {
    pub fn new() -> Self {
        Self {
            axes: LAYOUT.map(|[_, _, angle]| V::X.turn(angle)),
        }
    }

    pub fn slide(&self, pos: V, radius: f32) -> V {
        self.resolve(pos, radius, None)
    }

    pub fn chase(&self, from: V, pos: V, goal: V, radius: f32) -> V {
        self.resolve(pos, radius, Some((from, goal)))
    }

    fn resolve(&self, pos: V, radius: f32, pursuit: Option<(V, V)>) -> V {
        let room = WIDTH + radius;
        // The footprints are disjoint, including clearance for the largest foe.
        for (&[x, y, _], axis) in LAYOUT.iter().zip(&self.axes) {
            let center = v(x, y);
            let d = pos - center;
            if d.sq() >= (HALF_SPINE + room).powi(2) {
                continue;
            }
            let spine = center + *axis * d.dot(*axis).clamp(-HALF_SPINE, HALF_SPINE);
            let gap = pos - spine;
            if gap.sq() >= room * room {
                continue;
            }
            let normal = if gap.sq() > 1e-8 {
                gap.unit()
            } else {
                axis.perp()
            };
            let edge = spine + normal * room;
            if let Some((from, goal)) = pursuit {
                // Pick the shorter way around a car. Projecting the chase vector
                // alone would pin a monster against the middle of a door.
                let side = normal.perp();
                let around = side.dot((from - center).unit() + (goal - center).unit());
                let step = (pos - from).len();
                let ahead = if around >= 0. { side } else { side * -1. };
                let tangent = (edge - from).dot(ahead);
                return edge + ahead * (step - tangent);
            }
            return edge;
        }
        pos
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_head_on_pursuit_rounds_both_the_hood_and_the_doors() {
        let street = Street::new();
        for (&[x, y, _], axis) in LAYOUT.iter().zip(&street.axes) {
            let center = v(x, y);
            for dir in [*axis, axis.perp(), *axis * -1., axis.perp() * -1.] {
                let mut pos = center - dir * 3.4;
                let goal = center + dir * 3.4;
                for _ in 0..750 {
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

    #[test]
    fn movement_hits_a_wreck_but_can_slide_along_it() {
        let street = Street::new();
        let [x, y, _] = LAYOUT[0];
        let axis = street.axes[0];
        let start = v(x, y) + axis.perp() * (WIDTH + 0.36);
        let attempt = start - axis.perp() * 0.04 + axis * 0.02;
        assert!((street.slide(attempt, 0.36) - start - axis * 0.02).sq() < 1e-7);
    }
}
