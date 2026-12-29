use crate::arena::{DT, EDGE};
use crate::math::V;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Kind {
    Runner,
    Brute,
    Spitter,
    Leaper,
    Stalker,
    Stinger,
    Ravager,
    Bellower,
}

impl Kind {
    /// Guarantee an encounter with each newcomer. Other slots remain random.
    pub(crate) fn pick(wave: u32, slot: usize, roll: u32) -> Self {
        use Kind::*;
        match (wave, slot) {
            (2, 0) => Brute,
            (2, 1) => Stalker,
            (3, 0) => Spitter,
            (4, 0) => Leaper,
            (5, 0) => Stinger,
            (6, 0) => Ravager,
            (7, 0) => Bellower,
            _ => match roll {
                0..=7 if wave >= 2 => Brute,
                8..=18 if wave >= 2 => Stalker,
                19..=27 if wave >= 3 => Spitter,
                28..=38 if wave >= 4 => Leaper,
                39..=45 if wave >= 5 => Stinger,
                46..=52 if wave >= 6 => Ravager,
                53..=56 if wave >= 7 => Bellower,
                _ => Runner,
            },
        }
    }

    fn vitality(self) -> f32 {
        match self {
            Self::Runner => 54.,
            Self::Brute => 212.,
            Self::Spitter => 64.,
            Self::Leaper => 58.,
            Self::Stalker => 43.,
            Self::Stinger => 59.,
            Self::Ravager => 126.,
            Self::Bellower => 166.,
        }
    }

    fn plating(self) -> f32 {
        match self {
            Self::Brute | Self::Bellower => 74.,
            Self::Ravager => 52.,
            _ => 34.,
        }
    }

    fn pace(self) -> f32 {
        match self {
            Self::Runner => 3.05,
            Self::Brute => 1.65,
            Self::Spitter => 2.85,
            Self::Leaper => 2.98,
            Self::Stalker => 4.12,
            Self::Stinger => 3.2,
            Self::Ravager => 2.76,
            Self::Bellower => 2.15,
        }
    }

    fn stride(self) -> f32 {
        match self {
            Self::Brute | Self::Stalker => 2.15,
            Self::Spitter | Self::Ravager => 2.45,
            Self::Bellower => 1.96,
            Self::Stinger => 1.48,
            _ => 1.75,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Rank {
    Bare = 1,
    Plated = 2,
    Elite = 3,
}

impl Rank {
    pub(crate) fn choose(wave: u32, slot: usize, roll: u32) -> Self {
        let plated = (9 + wave.saturating_sub(3) * 2).min(42);
        let elite = (3 + wave.saturating_sub(7)).min(18);
        if wave >= 7 && (roll < elite || slot == 1) {
            Self::Elite
        } else if wave >= 3 && (roll < plated || slot == 2) {
            Self::Plated
        } else {
            Self::Bare
        }
    }

    // The low bit denotes the plate, the next bit the helmet.
    pub(crate) fn gear(self) -> u8 {
        match self {
            Self::Bare => 0,
            Self::Plated => 1,
            Self::Elite => 3,
        }
    }
}

pub(crate) enum Attack {
    Acid,
    Barbs,
    Howl,
}

pub struct Enemy {
    pub pos: V,
    pub kind: Kind,
    pub hp: f32,
    armor: f32,
    pub attack: f32,
    pub windup: f32,
    pub rush: f32,
    pub frenzy: f32,
    pub facing: V,
    pub stride: f32,
    pub hurt: f32,
    pub id: u32,
}

impl Enemy {
    pub fn new(pos: V, kind: Kind, wave: u32, id: u32) -> Self {
        Self {
            pos,
            kind,
            hp: kind.vitality() + 1.65 * wave as f32,
            armor: 0.,
            attack: 0.,
            windup: 0.,
            rush: 0.,
            frenzy: 0.,
            facing: V::X,
            stride: 0.,
            hurt: 0.,
            id,
        }
    }

    pub fn armored(mut self, rank: Rank) -> Self {
        self.armor = (rank as u8 - 1) as f32 * self.kind.plating();
        self
    }

    pub fn rank(&self) -> Rank {
        if self.armor > self.kind.plating() {
            Rank::Elite
        } else if self.armor > 0. {
            Rank::Plated
        } else {
            Rank::Bare
        }
    }

    pub(crate) fn strike(&mut self, damage: f32) {
        let stopped = self.armor.min(damage);
        self.armor -= stopped;
        self.hp -= damage - stopped;
        self.hurt = 0.11;
    }

    pub(crate) fn radius(&self) -> f32 {
        match self.kind {
            Kind::Brute => 0.76,
            Kind::Bellower | Kind::Ravager => 0.63,
            Kind::Stinger | Kind::Stalker => 0.5,
            _ => 0.43,
        }
    }

    pub(crate) fn contact(&self) -> u16 {
        match self.kind {
            Kind::Brute => 28,
            Kind::Bellower => 17,
            Kind::Ravager if self.rush > 0. => 23,
            Kind::Ravager => 13,
            Kind::Stalker => 8,
            _ => 11,
        }
    }

    /// The attack bearing locks when the warning begins. A sidestep must
    /// take the player off that line even if they cross behind the monster.
    pub(crate) fn advance(&mut self, player: V, straggler: bool) -> Option<Attack> {
        use Kind::*;
        let gap = player - self.pos;
        let distance = gap.len();
        self.attack = (self.attack - DT).max(0.);
        self.hurt = (self.hurt - DT).max(0.);
        self.frenzy = (self.frenzy - DT).max(0.);
        if self.windup > 0. {
            self.windup = (self.windup - DT).max(0.);
            if self.windup > 0. {
                return None;
            }
            match self.kind {
                Leaper => self.rush = 0.46,
                Ravager => self.rush = 0.62,
                Stinger => return Some(Attack::Barbs),
                Bellower => return Some(Attack::Howl),
                _ => unreachable!("only special attacks have a windup"),
            }
        }
        let before = self.pos;
        if self.rush > 0. {
            self.rush = (self.rush - DT).max(0.);
            let speed = if self.kind == Ravager { 16. } else { 14. };
            self.pos = (self.pos + self.facing * (speed * DT)).limit(EDGE);
            if self.rush == 0. && self.kind == Ravager {
                self.attack = 3.1;
            }
        } else {
            if self.kind == Ravager && self.attack > 2.42 {
                return None;
            }
            self.facing = gap.unit();
            let flank = if self.id.is_multiple_of(2) { 1. } else { -1. };
            let mut travel = self.facing;
            if self.attack <= 0. {
                match self.kind {
                    Spitter if distance < 11.5 => {
                        self.attack = 2.15;
                        return Some(Attack::Acid);
                    }
                    Leaper if distance < 7. => {
                        self.windup = 0.4;
                        self.attack = 2.6;
                    }
                    Stinger if distance < 10.5 => {
                        self.windup = 0.54;
                        self.attack = 3.35;
                    }
                    Ravager if (2.4..10.5).contains(&distance) => self.windup = 0.76,
                    Bellower if distance < 12.5 => {
                        self.windup = 0.82;
                        self.attack = 5.1;
                    }
                    _ => {}
                }
                if self.windup > 0. {
                    return None;
                }
            }
            match self.kind {
                Spitter if distance < 8.5 => return None,
                Stinger if distance < 8. => travel = self.facing.perp() * flank,
                Stalker if (3.4..13.).contains(&distance) && (!straggler || distance < 8.5) => {
                    // Converge obliquely so the pack splits around the player.
                    travel = self.facing.turn(flank * 0.68);
                    self.facing = travel;
                }
                _ if distance <= self.radius() => return None,
                _ => {}
            }
            // A lone heavy otherwise trails a circling operator indefinitely,
            // just outside the closest zoom and even outside shotgun range.
            let speed = if straggler && distance > 9.5 {
                self.kind.pace().max(4.8)
            } else {
                self.kind.pace() * if self.frenzy > 0. { 1.25 } else { 1. }
            };
            self.pos = (self.pos + travel * (DT * speed)).limit(EDGE);
        }
        self.stride = (self.stride + (self.pos - before).len() / self.kind.stride()).fract();
        None
    }
}
