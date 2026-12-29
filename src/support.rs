//! One charge per ability. Durations use fixed simulation ticks so the HUD can
//! never show an ability as ready one frame before the simulation accepts it.
use crate::math::V;

pub const AIR_SECONDS: u16 = 150;
pub const SHOCK_SECONDS: u16 = 120;
pub const SHOCK_RADIUS: f32 = 6.25;
pub(crate) const TICKS_PER_SECOND: u16 = 120;
pub(crate) const AIR_DELAY: u16 = 90;
pub(crate) const AIR_INTERVAL: u16 = 19;
pub(crate) const AIR_SPACING: f32 = 3.;
pub(crate) const AIR_COUNT: u16 = 6;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Ability {
    Airstrike,
    Shockwave,
}

#[derive(Default)]
enum Charge {
    #[default]
    Ready,
    Queued,
    Cooling(u16),
}

impl Charge {
    fn queue(&mut self) -> bool {
        if matches!(self, Self::Ready) {
            *self = Self::Queued;
            true
        } else {
            false
        }
    }

    fn step(&mut self, seconds: u16) -> bool {
        match *self {
            Self::Ready => return false,
            Self::Queued => {
                *self = Self::Cooling(seconds * TICKS_PER_SECOND);
                return true;
            }
            Self::Cooling(1) => *self = Self::Ready,
            Self::Cooling(ticks) => *self = Self::Cooling(ticks - 1),
        }
        false
    }

    fn remaining(&self, seconds: u16) -> f32 {
        match *self {
            Self::Ready => 0.,
            Self::Queued => f32::from(seconds),
            Self::Cooling(ticks) => f32::from(ticks) / f32::from(TICKS_PER_SECOND),
        }
    }
}

struct Flight {
    origin: V,
    direction: V,
    delay: u16,
    dropped: u16,
}

#[derive(Default)]
pub(crate) struct Support {
    air: Charge,
    shock: Charge,
    flight: Option<Flight>,
}

pub(crate) struct Orders {
    pub called: bool,
    pub shock: bool,
    pub impact: Option<V>,
}

impl Support {
    pub fn queue(&mut self, ability: Ability) -> bool {
        match ability {
            Ability::Airstrike => self.air.queue(),
            Ability::Shockwave => self.shock.queue(),
        }
    }

    pub fn remaining(&self, ability: Ability) -> f32 {
        match ability {
            Ability::Airstrike => self.air.remaining(AIR_SECONDS),
            Ability::Shockwave => self.shock.remaining(SHOCK_SECONDS),
        }
    }

    pub fn clear_flight(&mut self) {
        self.flight = None;
    }

    pub fn in_flight(&self) -> bool {
        self.flight.is_some()
    }

    pub fn rebase(&mut self, delta: V) {
        if let Some(run) = &mut self.flight {
            run.origin -= delta;
        }
    }

    pub fn step(&mut self, origin: V, direction: V) -> Orders {
        let called = self.air.step(AIR_SECONDS);
        let shock = self.shock.step(SHOCK_SECONDS);
        let mut impact = None;
        if called {
            self.flight = Some(Flight {
                origin,
                direction,
                delay: AIR_DELAY,
                dropped: 0,
            });
        } else if let Some(run) = &mut self.flight {
            run.delay -= 1;
            if run.delay == 0 {
                run.dropped += 1;
                impact = Some(run.origin + run.direction * (AIR_SPACING * f32::from(run.dropped)));
                run.delay = AIR_INTERVAL;
                if run.dropped == AIR_COUNT {
                    self.clear_flight();
                }
            }
        }
        Orders {
            called,
            shock,
            impact,
        }
    }
}
