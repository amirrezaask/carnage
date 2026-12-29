use crate::difficulty::Difficulty;

#[derive(Clone, Copy)]
pub struct Gun {
    pub cost: u32,
    pub capacity: u16,
    pub interval: f32,
    base: f32,
    gain: f32,
    pub spread: f32,
    pub pellets: u16,
    pub muzzle: f32,
    beam: f32,
    pub reload: f32,
}

impl Gun {
    pub fn damage(self, level: u8) -> f32 {
        // The last upgrades taper off, especially on high-rate and explosive guns.
        let step = [0., 1., 1.88, 2.61, 3.2];
        self.base * (1. + self.gain * step[usize::from(level.clamp(1, MAX_LEVEL) - 1)])
    }

    pub fn tracer_width(self, level: u8) -> f32 {
        self.beam * (1. + 0.35 * f32::from(level.clamp(1, MAX_LEVEL) - 1))
    }
}

pub const SHOTGUN: usize = 1;
pub const RIFLE: usize = 2;
pub const MINIGUN: usize = 3;
pub const ROCKET: usize = 4;
pub const MAX_LEVEL: u8 = 5;

pub const fn wave_size(wave: u32) -> usize {
    26 + 18 * wave.saturating_sub(1) as usize
}

pub const GUNS: [Gun; 5] = [
    Gun {
        cost: 0,
        capacity: 15,
        interval: 0.24,
        base: 36.,
        gain: 0.25,
        spread: 0.,
        pellets: 1,
        muzzle: 0.35,
        beam: 0.055,
        reload: 1.15,
    },
    Gun {
        cost: 180,
        capacity: 8,
        interval: 0.62,
        base: 34.,
        gain: 0.18,
        spread: 0.225,
        pellets: 9,
        muzzle: 0.96,
        beam: 0.035,
        reload: 1.15,
    },
    Gun {
        cost: 340,
        capacity: 32,
        interval: 0.09,
        base: 30.,
        gain: 0.20,
        spread: 0.018,
        pellets: 1,
        muzzle: 0.88,
        beam: 0.065,
        reload: 1.15,
    },
    Gun {
        cost: 800,
        capacity: 140,
        interval: 0.043,
        base: 24.,
        gain: 0.16,
        spread: 0.061,
        pellets: 1,
        muzzle: 1.03,
        beam: 0.073,
        reload: 2.4,
    },
    Gun {
        cost: 1200,
        capacity: 5,
        interval: 0.74,
        base: 225.,
        gain: 0.15,
        spread: 0.,
        pellets: 1,
        muzzle: 1.03,
        beam: 0.148,
        reload: 1.15,
    },
];

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    Title,
    Combat,
    Shop,
    Dead,
}

pub struct Run {
    pub(crate) difficulty: Difficulty,
    pub phase: Phase,
    pub wave: u32,
    pub remaining: usize,
    pub cash: u32,
    pub kills: u32,
    pub hp: u16,
    pub selected: usize,
    pub level: [u8; 5],
    pub rounds: [u16; 5],
    pub cooldown: f32,
    pub reload: f32,
    pub protection: f32,
}

impl Default for Run {
    fn default() -> Self {
        Self::new(Difficulty::default())
    }
}
impl Run {
    pub(crate) fn new(difficulty: Difficulty) -> Self {
        Self {
            difficulty,
            phase: Phase::Combat,
            wave: 1,
            remaining: difficulty.count(wave_size(1)),
            cash: 0,
            kills: 0,
            hp: 100,
            selected: 0,
            level: [1, 0, 0, 0, 0],
            rounds: [15, 0, 0, 0, 0],
            cooldown: 0.,
            reload: 0.,
            protection: 0.,
        }
    }

    pub(crate) fn wave_total(&self) -> usize {
        self.difficulty.count(wave_size(self.wave))
    }
    pub(crate) fn damage(&self, slot: usize, level: u8) -> f32 {
        GUNS[slot].damage(level) * self.difficulty.weapon_damage
    }
    pub fn price(&self, slot: usize) -> u32 {
        let cost = GUNS[slot].cost;
        match self.level[slot] {
            0 => cost,
            MAX_LEVEL => 0,
            n => (110 + cost / 3) * [1, 2, 4, 7][usize::from(n - 1)],
        }
    }
    pub fn purchase(&mut self, slot: usize) -> bool {
        if self.phase != Phase::Shop
            || slot >= GUNS.len()
            || self.level[slot] >= MAX_LEVEL
            || self.cash < self.price(slot)
        {
            return false;
        }
        self.cash -= self.price(slot);
        self.level[slot] += 1;
        self.rounds[slot] = GUNS[slot].capacity;
        self.selected = slot;
        self.reload = 0.;
        true
    }
    pub fn equip(&mut self, slot: usize) -> bool {
        if !matches!(self.phase, Phase::Shop | Phase::Combat)
            || slot >= GUNS.len()
            || self.level[slot] == 0
        {
            return false;
        }
        if self.selected != slot {
            self.selected = slot;
            self.reload = 0.;
        }
        true
    }
    pub fn depart(&mut self) -> bool {
        if self.phase != Phase::Shop {
            return false;
        }
        self.phase = Phase::Combat;
        self.wave += 1;
        self.remaining = self.wave_total();
        self.hp = 100.min(self.hp + 45);
        for (i, g) in GUNS.iter().enumerate() {
            if self.level[i] > 0 {
                self.rounds[i] = g.capacity;
            }
        }
        self.cooldown = 0.;
        self.reload = 0.;
        true
    }
    pub fn reward(&mut self) {
        self.kills += 1;
        self.cash += 10;
    }
    pub fn hit(&mut self, dmg: u16) -> bool {
        if self.phase != Phase::Combat || self.protection > 0. {
            return false;
        }
        self.hp = self.hp.saturating_sub(self.difficulty.incoming(dmg));
        self.protection = 0.43;
        if self.hp == 0 {
            self.phase = Phase::Dead;
        }
        true
    }
    pub fn advance(&mut self, dt: f32) {
        self.cooldown = (self.cooldown - dt).max(0.);
        self.protection = (self.protection - dt).max(0.);
        if self.reload > 0. {
            self.reload = (self.reload - dt).max(0.);
            if self.reload == 0. {
                self.rounds[self.selected] = GUNS[self.selected].capacity;
            }
        }
    }
    pub fn load(&mut self) -> bool {
        let gun = GUNS[self.selected];
        if self.phase != Phase::Combat
            || self.reload > 0.
            || self.rounds[self.selected] == gun.capacity
        {
            return false;
        }
        self.reload = gun.reload;
        true
    }
    pub fn shoot(&mut self) -> Option<f32> {
        if self.phase != Phase::Combat || self.cooldown > 1e-5 || self.reload > 0. {
            return None;
        }
        if self.rounds[self.selected] == 0 {
            self.load();
            return None;
        }
        self.rounds[self.selected] -= 1;
        let g = GUNS[self.selected];
        self.cooldown = g.interval;
        Some(self.damage(self.selected, self.level[self.selected]))
    }
}
