use crate::arena::DT;
use crate::math::V;
use crate::pursuit::Pursuit;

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
    Hound,
    Weaver,
    Husk,
    Shade,
}

impl Kind {
    /// Guarantee an encounter with each newcomer. Other slots remain random.
    pub(crate) fn pick(wave: u32, slot: usize, roll: u32) -> Self {
        use Kind::*;
        match (wave, slot) {
            (1, 1) => Hound,
            (3, 1) => Weaver,
            (4, 1) => Shade,
            (5, 1) => Husk,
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
                57..=66 => Hound,
                67..=71 if wave >= 3 => Weaver,
                72..=77 if wave >= 5 => Husk,
                78..=82 if wave >= 4 => Shade,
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
            Self::Hound => 31.,
            Self::Weaver => 55.,
            Self::Husk => 58.,
            Self::Shade => 89.,
        }
    }

    fn plating(self) -> f32 {
        match self {
            Self::Brute | Self::Bellower => 74.,
            Self::Ravager | Self::Shade => 52.,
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
            Self::Hound => 3.47,
            Self::Weaver => 2.87,
            Self::Husk => 3.36,
            Self::Shade => 4.65,
        }
    }

    fn stride(self) -> f32 {
        match self {
            Self::Brute | Self::Stalker => 2.15,
            Self::Spitter | Self::Ravager => 2.45,
            Self::Bellower => 1.96,
            Self::Stinger | Self::Weaver => 1.48,
            Self::Hound => 2.73,
            Self::Shade => 5.2,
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
    Web,
    Rupture,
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
    pub stun: f32,
    shove: f32,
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
            stun: 0.,
            shove: 0.,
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

    pub(crate) fn repel(&mut self, away: V, force: f32) {
        self.facing = away * -1.;
        self.rush = 0.;
        self.windup = 0.;
        self.frenzy = 0.;
        self.stun = 1.24;
        self.attack = 1.54;
        self.shove = force;
    }

    pub(crate) fn radius(&self) -> f32 {
        match self.kind {
            Kind::Brute => 0.76,
            Kind::Bellower | Kind::Ravager => 0.63,
            Kind::Stinger | Kind::Stalker | Kind::Weaver | Kind::Shade => 0.5,
            _ => 0.43,
        }
    }

    pub(crate) fn contact(&self) -> u16 {
        match self.kind {
            Kind::Brute => 28,
            Kind::Bellower => 17,
            Kind::Ravager if self.rush > 0. => 23,
            Kind::Ravager => 13,
            Kind::Stalker | Kind::Hound => 8,
            Kind::Shade => 15,
            _ => 11,
        }
    }

    /// Leaps, charges and projectiles lock their bearing at the warning.
    /// Hounds track the operator through a shorter sprint.
    pub(crate) fn advance(
        &mut self,
        player: V,
        aim: V,
        pursuit: &Pursuit,
        straggler: bool,
        pace: f32,
    ) -> Option<Attack> {
        use Kind::*;
        let gap = player - self.pos;
        let distance = gap.len();
        self.attack = (self.attack - DT).max(0.);
        self.hurt = (self.hurt - DT).max(0.);
        self.frenzy = (self.frenzy - DT).max(0.);
        if self.stun > 0. {
            self.stun = (self.stun - DT).max(0.);
            self.pos -= self.facing * (self.shove * DT);
            self.shove *= 0.924;
            return None;
        }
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
                Weaver => return Some(Attack::Web),
                Husk => return Some(Attack::Rupture),
                Hound => self.rush = 0.68,
                _ => unreachable!("only special attacks have a windup"),
            }
        }
        let before = self.pos;
        if self.rush > 0. {
            self.rush = (self.rush - DT).max(0.);
            let speed = match self.kind {
                Ravager => 16.,
                Hound => {
                    self.facing = gap.unit();
                    7.8
                }
                _ => 14.,
            };
            self.pos += self.facing * (speed * DT);
            if self.rush == 0. && self.kind == Ravager {
                self.attack = 3.1;
            }
        } else {
            if self.kind == Ravager && self.attack > 2.42 {
                return None;
            }
            if self.kind == Hound && self.attack > 1.45 {
                return None;
            }
            self.facing = gap.unit();
            let flank = if self.id.is_multiple_of(2) { 1. } else { -1. };
            // Lead moving targets on the approach. At close range, and for
            // all aimed warnings and attacks, use the actual player position.
            let hunting = pursuit.hunter == Some(self.id);
            let lead = if hunting || straggler || self.id.is_multiple_of(3) {
                ((distance - 4.) * 0.24).clamp(0., 1.7)
            } else {
                0.
            };
            let mut travel = (gap + pursuit.velocity * lead).unit();
            if self.attack <= 0. {
                match self.kind {
                    Hound if (2.1..9.).contains(&distance) => {
                        self.windup = 0.26;
                        self.attack = 2.8;
                    }
                    Weaver if distance < 9. => {
                        self.windup = 0.63;
                        self.attack = 4.65;
                    }
                    Husk if distance < 2.3 => self.windup = 0.9,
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
                Weaver if distance < 6.35 => return None,
                Stinger if distance < 8. => travel = self.facing.perp() * flank,
                Stalker if (3.4..13.).contains(&distance) && (!straggler || distance < 8.5) => {
                    // Converge obliquely so the pack splits around the player.
                    travel = self.facing.turn(flank * 0.68);
                }
                _ if distance <= self.radius() => return None,
                _ => {}
            }
            self.facing = travel;
            // A lone heavy otherwise trails a circling operator indefinitely,
            // just outside the closest zoom and even outside shotgun range.
            let lit = self.kind == Shade && distance < 11. && gap.dot(aim) < -0.934 * distance;
            let speed = if lit {
                0.62
            } else if hunting {
                6.4 + (distance * 0.22).min(2.6)
            } else if straggler && distance > 8.5 {
                if gap.dot(pursuit.velocity) > 0. {
                    7. + ((distance - 8.5) * 0.45).min(3.)
                } else {
                    4.8
                }
            } else {
                self.kind.pace() * if self.frenzy > 0. { 1.25 } else { 1. }
            };
            self.pos += travel * (DT * speed * pace);
        }
        self.stride = (self.stride + (self.pos - before).len() / self.kind.stride()).fract();
        None
    }
}
