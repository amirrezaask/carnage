//! One immutable configuration for the whole run, including armory visits.
//! Reject malformed percentages before changing the current game.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Difficulty {
    swarm: u32,
    pub(crate) arrival_rate: f32,
    pub(crate) enemy_speed: f32,
    pub(crate) enemy_health: f32,
    damage_taken: u32,
    pub(crate) weapon_damage: f32,
    pub(crate) recharge: u32,
    pub(crate) speed: f32,
}

impl Difficulty {
    pub fn from_percent(values: [u32; 8]) -> Option<Self> {
        let limits = [
            50..=300,
            50..=250,
            50..=175,
            50..=300,
            25..=300,
            50..=250,
            50..=250,
            50..=175,
        ];
        if values
            .iter()
            .zip(limits)
            .any(|(v, range)| !range.contains(v) || !v.is_multiple_of(5))
        {
            return None;
        }
        let [
            swarm,
            arrival,
            pace,
            health,
            damage_taken,
            weapon,
            recharge,
            time,
        ] = values;
        Some(Self {
            swarm,
            arrival_rate: arrival as f32 / 100.,
            enemy_speed: pace as f32 / 100.,
            enemy_health: health as f32 / 100.,
            damage_taken,
            weapon_damage: weapon as f32 / 100.,
            recharge,
            speed: time as f32 / 100.,
        })
    }

    pub(crate) fn count(self, base: usize) -> usize {
        (base * self.swarm as usize + 50) / 100
    }

    pub(crate) fn incoming(self, base: u16) -> u16 {
        ((u32::from(base) * self.damage_taken + 50) / 100).clamp(1, u16::MAX as u32) as u16
    }
}

impl Default for Difficulty {
    fn default() -> Self {
        Self::from_percent([100; 8]).expect("Classic uses 100 percent throughout")
    }
}
