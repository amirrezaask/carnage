use crate::difficulty::Difficulty;
use crate::math::{Dice, V, v};
use crate::pursuit::Pursuit;
use crate::run::{GUNS, Phase, RIFLE, ROCKET, Run, SHOTGUN};
use crate::street::{BLOCKS, SIZE, Street};
use crate::support::{Ability, SHOCK_RADIUS, Support, TICKS_PER_SECOND};
use crate::threat::Attack;
pub use crate::threat::{Enemy, Kind, Rank};
use crate::weather::Weather;
use std::f32::consts::FRAC_1_SQRT_2;

pub const LIMIT: usize = 320;
pub const DT: f32 = 1. / TICKS_PER_SECOND as f32;
const BLAST_RADIUS: f32 = 4.8;
const BLAST_CORE: f32 = 1.4;
const HOME: V = v(18.25, 18.25);

#[derive(Clone, Copy, Debug)]
pub enum Payload {
    Acid,
    Rocket(f32),
    Barb,
    Web,
}

#[derive(Clone, Copy, Debug)]
pub struct Projectile {
    pub pos: V,
    pub dir: V,
    pub life: f32,
    pub payload: Payload,
}

#[derive(Clone, Copy, Debug)]
pub enum Effect {
    Shot(V, V, usize),
    Death(V, V, usize, Kind),
    Wound(V, V, usize, Kind),
    Blast(V),
    Acid(V),
    Hit(V),
    Armor(V, V, u8, Kind),
    Howl(V),
    Barb(V),
    Web(V),
    Rupture(V),
    Airstrike(V, V),
    Shockwave(V),
}

#[derive(Default, Clone, Copy)]
pub struct Controls {
    pub movement: V,
    pub aim: V,
    pub firing: bool,
}

pub struct Arena {
    pub run: Run,
    pub weather: Weather,
    pub player: V,
    pub aim: V,
    pub gait: f32,
    pub webbed: f32,
    pub moving: bool,
    pub time: f32,
    pub foes: Vec<Enemy>,
    pub bolts: Vec<Projectile>,
    pub events: Vec<Effect>,
    support: Support,
    street: Street,
    pursuit: Pursuit,
    dice: Dice,
    spawn_timer: f32,
    next_id: u32,
    accumulator: f32,
    trigger: bool,
}

fn screen_space(right: f32, up: f32) -> V {
    v(up + right, up - right) * FRAC_1_SQRT_2
}

impl Arena {
    pub fn new(seed: u32) -> Self {
        Self::with_difficulty(seed, Difficulty::default())
    }

    pub fn with_difficulty(seed: u32, difficulty: Difficulty) -> Self {
        Self {
            run: Run::new(difficulty),
            weather: Weather::new(seed),
            player: HOME,
            aim: v(0.94, -0.34).unit(),
            gait: 0.,
            webbed: 0.,
            moving: false,
            time: 0.,
            foes: Vec::with_capacity(LIMIT),
            bolts: Vec::with_capacity(80),
            events: Vec::with_capacity(80),
            support: Support::new(difficulty),
            street: Street::new(),
            pursuit: Pursuit::default(),
            dice: Dice::new(seed),
            spawn_timer: 0.,
            next_id: 1,
            accumulator: 0.,
            trigger: false,
        }
    }

    pub fn title() -> Self {
        use Kind::*;
        let mut a = Self::new(819);
        a.run.phase = Phase::Title;
        a.run.selected = RIFLE;
        a.aim = screen_space(0.83, -0.54);
        // Keep the center and the lower left of the street clear for deployment.
        for (x, y, k) in [
            (-13., 0.3, Brute),
            (-10.8, 1.1, Weaver),
            (-9.1, 2.4, Stalker),
            (-11., 3.8, Runner),
            (-8.4, 5.6, Brute),
            (-6.3, 4.7, Stinger),
            (-5.3, 6.6, Runner),
            (-4.3, 8.2, Leaper),
            (-3.1, 6.0, Spitter),
            (-2.2, 8.9, Spitter),
            (-0.2, 8.25, Ravager),
            (1.6, 7.4, Husk),
            (3.4, 7.7, Bellower),
            (5.5, 6.4, Runner),
            (7.7, 6.3, Stalker),
            (9., 4.7, Hound),
            (11.4, 3.8, Leaper),
            (13.7, 1.6, Brute),
            (12., 0.4, Ravager),
            (14.6, -1.7, Runner),
            (11., -2.2, Shade),
            (9.65, -4.3, Stinger),
            (12.3, -4.5, Runner),
            (13.7, -6.8, Runner),
            (8.5, -7.2, Brute),
            (6.1, -7.8, Stalker),
            (4.1, -6.6, Leaper),
            (2.4, -8.6, Runner),
            (-14.4, -2., Runner),
            (-13.5, 2.5, Runner),
            (-7., 7.3, Runner),
            (10.1, -8.9, Runner),
        ] {
            let rank = match k {
                Brute if y > 4. => Rank::Elite,
                Ravager if y < 5. => Rank::Elite,
                Stalker if x < 0. => Rank::Plated,
                Brute if y < -5. => Rank::Plated,
                Runner if x > 4. && x < 6. => Rank::Plated,
                _ => Rank::Bare,
            };
            a.add(HOME + screen_space(x, y), k, rank);
        }
        a
    }

    fn add(&mut self, pos: V, kind: Kind, rank: Rank) {
        let mut e = Enemy::new(pos, kind, self.run.wave, self.next_id).armored(rank);
        e.hp *= self.run.difficulty.enemy_health;
        e.pos = self.street.slide(pos, e.radius());
        e.facing = (self.player - pos).unit();
        e.stride = self.dice.range(0., 1.);
        e.attack = self.dice.range(0., 0.28);
        self.next_id += 1;
        self.foes.push(e);
    }

    fn spawn(&mut self) {
        let slot = self.run.wave_total() - self.run.remaining;
        // All three scouts are present in the first playable frame.
        if self.run.wave == 1 && slot == 0 {
            for (i, (x, up)) in [(2.7, 6.7), (-8.5, 3.1), (9., 4.8)].into_iter().enumerate() {
                self.add_wave_enemy(HOME + screen_space(x, up), i);
                self.run.remaining -= 1;
            }
            return;
        }
        let p = self.pursuit.arrival(
            &mut self.dice,
            &self.street,
            self.player,
            slot,
            self.weather.dark(),
        );
        self.add_wave_enemy(p, slot);
        self.run.remaining -= 1;
    }

    fn add_wave_enemy(&mut self, p: V, slot: usize) {
        let kind = Kind::pick(self.run.wave, slot, self.dice.roll(100));
        let rank = if self.run.wave >= 3 {
            Rank::choose(self.run.wave, slot, self.dice.roll(100))
        } else {
            Rank::Bare
        };
        self.add(p, kind, rank);
    }

    pub fn depart(&mut self) -> bool {
        if !self.run.depart() {
            return false;
        }
        self.spawn_timer = 0.;
        self.pursuit = Pursuit::default();
        self.webbed = 0.;
        self.trigger = false;
        true
    }

    fn resolve_kills(&mut self, weapon: usize, direction: V, epicenter: Option<V>) {
        self.foes.retain(|e| {
            if e.hp > 0. {
                return true;
            }
            let axis = epicenter.map_or(direction, |p| (e.pos - p).unit());
            self.events.push(Effect::Death(e.pos, axis, weapon, e.kind));
            self.run.reward();
            false
        });
        if self.run.remaining == 0 && self.foes.is_empty() && self.run.phase == Phase::Combat {
            self.run.phase = Phase::Shop;
            self.support.clear_flight();
            self.run.reload = 0.;
            self.bolts.clear();
            self.moving = false;
        }
    }

    fn fire(&mut self) {
        let Some(damage) = self.run.shoot() else {
            return;
        };
        let slot = self.run.selected;
        let gun = GUNS[slot];
        // The carried gun is on the operator's right shoulder.
        let start = self.player + self.aim * gun.muzzle - self.aim.perp() * 0.06;
        if slot == ROCKET {
            self.bolts.push(Projectile {
                pos: self.player,
                dir: self.aim,
                life: 1.75,
                payload: Payload::Rocket(damage),
            });
            self.events
                .push(Effect::Shot(start, start + self.aim, slot));
            return;
        }
        // A pellet fan can hit one target several times. Give every surviving
        // target one exit spray per trigger pull, independent of the hit flash.
        let mut wounded = [None; GUNS[SHOTGUN].pellets as usize];
        for i in 0..gun.pellets {
            let offset = if gun.pellets == 1 {
                self.dice.range(-gun.spread, gun.spread)
            } else {
                gun.spread * (2. * f32::from(i) / f32::from(gun.pellets - 1) - 1.)
            };
            let ray = self.aim.turn(offset);
            let mut distance = if slot == SHOTGUN { 14.5 } else { 85. };
            let mut target = None;
            for (j, e) in self.foes.iter().enumerate() {
                if e.hp <= 0. {
                    continue;
                }
                let gap = e.pos - self.player;
                let along = gap.dot(ray);
                if along >= 0. && along < distance && gap.dot(ray.perp()).abs() <= e.radius() {
                    target = Some(j);
                    distance = along;
                }
            }
            self.events.push(Effect::Shot(
                start,
                self.player + ray * distance.min(26.5),
                slot,
            ));
            if let Some(index) = target {
                let e = &mut self.foes[index];
                let old = (e.rank(), e.hp);
                e.strike(damage);
                if !wounded[..usize::from(i)]
                    .iter()
                    .flatten()
                    .any(|&(j, _, _)| j == index)
                {
                    wounded[usize::from(i)] = Some((index, ray, old));
                }
            }
        }
        for (index, ray, old) in wounded.into_iter().flatten() {
            report_impact(&mut self.events, &self.foes[index], old, ray, slot);
        }
        self.resolve_kills(slot, self.aim, None);
    }

    fn advance_enemies(&mut self) {
        self.pursuit.intercept(
            &mut self.dice,
            &self.street,
            self.player,
            &mut self.foes,
            self.weather.dark() && !self.support.in_flight(),
        );
        let stragglers = self
            .foes
            .iter()
            .all(|e| (e.pos - self.player).sq() > 8.5 * 8.5);
        self.pursuit.hunt(self.player, &self.foes);
        let mut ruptured = false;
        for i in 0..self.foes.len() {
            let e = &mut self.foes[i];
            let from = e.pos;
            let attack = e.advance(
                self.player,
                self.aim,
                &self.pursuit,
                stragglers,
                self.run.difficulty.enemy_speed,
            );
            if e.rush <= 0. && e.stun <= 0. && e.pos != from {
                e.pos = self.street.chase(from, e.pos, self.player, e.radius());
            }
            if e.kind != Kind::Husk
                && e.stun <= 0.
                && (self.player - e.pos).sq() < (e.radius() + 0.36).powi(2)
                && self.run.hit(e.contact())
            {
                self.events.push(Effect::Hit(e.pos));
            }
            match attack {
                None => {}
                Some(Attack::Acid) => self.bolts.push(Projectile {
                    pos: e.pos + e.facing * 0.9,
                    dir: e.facing,
                    life: 2.6,
                    payload: Payload::Acid,
                }),
                Some(Attack::Barbs) => {
                    for theta in [-0.28, 0., 0.28] {
                        self.bolts.push(Projectile {
                            pos: e.pos + e.facing * 0.42,
                            dir: e.facing.turn(theta),
                            life: 1.75,
                            payload: Payload::Barb,
                        })
                    }
                }
                Some(Attack::Web) => self.bolts.push(Projectile {
                    pos: e.pos + e.facing * 0.51,
                    dir: e.facing,
                    life: 1.76,
                    payload: Payload::Web,
                }),
                Some(Attack::Rupture) => {
                    let before = (e.rank(), e.hp);
                    e.strike(e.hp + 200.);
                    report_impact(&mut self.events, e, before, e.facing, ROCKET);
                    self.events.push(Effect::Rupture(e.pos));
                    ruptured = true;
                    if (self.player - e.pos).sq() <= 3.05 * 3.05 && self.run.hit(21) {
                        self.events.push(Effect::Hit(e.pos));
                    }
                }
                Some(Attack::Howl) => {
                    let source = e.pos;
                    self.events.push(Effect::Howl(source));
                    for ally in &mut self.foes {
                        if ally.kind != Kind::Bellower && (ally.pos - source).sq() <= 6.5 * 6.5 {
                            ally.frenzy = 2.4;
                        }
                    }
                }
            }
        }
        if ruptured {
            // Baiting the blast and getting away also earns the bounty.
            self.resolve_kills(ROCKET, V::X, Some(self.player));
        }
        for i in 1..self.foes.len() {
            let (left, right) = self.foes.split_at_mut(i);
            let a = &mut right[0];
            for b in left {
                let gap = a.pos - b.pos;
                let d = gap.sq();
                let space = a.radius() + b.radius();
                if d >= space * space {
                    continue;
                }
                let push = if d < 1e-8 {
                    v(space * 0.5, 0.)
                } else {
                    gap * (0.5 * (space / d.sqrt() - 1.))
                };
                a.pos += push;
                b.pos -= push;
            }
        }
        for e in &mut self.foes {
            e.pos = self.street.slide(e.pos, e.radius());
        }
    }

    fn blast(&mut self, center: V, damage: f32) {
        self.events.push(Effect::Blast(center));
        for e in &mut self.foes {
            let delta = e.pos - center;
            if delta.sq() < BLAST_RADIUS * BLAST_RADIUS {
                let old = (e.rank(), e.hp);
                e.strike(blast_damage(damage, delta.len()));
                report_impact(&mut self.events, e, old, delta.unit(), ROCKET);
            }
        }
        self.resolve_kills(ROCKET, V::X, Some(center));
    }

    pub fn call(&mut self, ability: Ability) -> bool {
        self.run.phase == Phase::Combat && self.support.queue(ability)
    }

    pub fn recharge(&self, ability: Ability) -> f32 {
        self.support.remaining(ability)
    }

    fn advance_support(&mut self) {
        let orders = self.support.step(self.player, self.aim);
        if orders.called {
            self.events.push(Effect::Airstrike(self.player, self.aim));
        }
        if orders.shock {
            self.events.push(Effect::Shockwave(self.player));
            self.webbed = 0.;
            self.bolts.retain(|b| {
                matches!(b.payload, Payload::Rocket(_))
                    || (b.pos - self.player).sq() > SHOCK_RADIUS * SHOCK_RADIUS
            });
            for e in &mut self.foes {
                let delta = e.pos - self.player;
                if delta.sq() > SHOCK_RADIUS * SHOCK_RADIUS {
                    continue;
                }
                let old = (e.rank(), e.hp);
                let dir = if delta.sq() < 1e-6 {
                    self.aim
                } else {
                    delta.unit()
                };
                let force = 1. - delta.len() / SHOCK_RADIUS;
                e.strike(48. + force * 46.);
                report_impact(&mut self.events, e, old, dir, SHOTGUN);
                e.repel(dir, 15. + 21. * force);
            }
            self.resolve_kills(SHOTGUN, self.aim, Some(self.player));
        }
        if self.run.phase == Phase::Combat
            && let Some(center) = orders.impact
        {
            self.blast(center, 378.);
        }
    }

    fn advance_projectiles(&mut self) {
        let mut i = 0;
        while i < self.bolts.len() {
            let b = &mut self.bolts[i];
            let speed = match b.payload {
                Payload::Rocket(_) => 48.,
                Payload::Acid => 6.2,
                Payload::Barb => 8.7,
                Payload::Web => 7.35,
            };
            b.pos += b.dir * (DT * speed);
            b.life -= DT;
            let gone = b.life <= 0.;
            if let Payload::Rocket(damage) = b.payload {
                if !gone
                    && !self
                        .foes
                        .iter()
                        .any(|e| (e.pos - b.pos).sq() < (e.radius() + 0.12).powi(2))
                {
                    i += 1;
                    continue;
                }
                let hit = self.bolts.swap_remove(i);
                self.blast(hit.pos, damage);
            } else if gone || (self.player - b.pos).sq() < 0.55 * 0.55 {
                let hit = self.bolts.swap_remove(i);
                let (impact, damage) = match hit.payload {
                    Payload::Acid => (Effect::Acid(hit.pos), 15),
                    Payload::Barb => (Effect::Barb(hit.pos), 9),
                    Payload::Web => (Effect::Web(hit.pos), 4),
                    Payload::Rocket(_) => unreachable!("rockets already resolved"),
                };
                self.events.push(impact);
                if !gone && self.run.hit(damage) {
                    if matches!(hit.payload, Payload::Web) {
                        self.webbed = 1.55;
                    }
                    self.events.push(Effect::Hit(hit.pos));
                }
            } else {
                i += 1;
            }
        }
    }

    fn step(&mut self, c: Controls) {
        self.time += DT;
        // Keep the lightning reveal at one real second, even in slow motion.
        self.weather.advance(DT / self.run.difficulty.speed);
        if self.run.phase != Phase::Combat {
            return;
        }
        self.run.advance(DT);
        let before = self.player;
        self.webbed = (self.webbed - DT).max(0.);
        let speed = if self.webbed > 0. { 3.72 } else { 5.6 };
        let next = self.player + c.movement.unit() * (speed * DT);
        self.player = self.street.slide(next, 0.36);
        self.street.follow(self.player);
        let delta = self.player - before;
        self.pursuit.track(delta);
        if c.aim.sq() > 1e-5 {
            self.aim = c.aim.unit();
        }
        self.moving = delta.sq() > 1e-6;
        if self.moving {
            self.gait =
                (self.gait + delta.len().copysign(delta.dot(self.aim)) / 2.53).rem_euclid(1.);
        }
        if self.run.remaining > 0 && self.foes.len() < LIMIT {
            self.spawn_timer -= DT;
            if self.spawn_timer <= 0. {
                self.spawn();
                // Send reinforcements in packs instead of dumping the entire
                // wave at the perimeter before the first engagement.
                let deployed = self.run.wave_total() - self.run.remaining;
                let pack = 12 + self.run.wave.min(14) as usize;
                self.spawn_timer = if deployed.is_multiple_of(pack) {
                    1.15
                } else {
                    // Keep the first two waves within the rate the pistol and
                    // pump gun can handle. Later packs close up as guns improve.
                    match self.run.wave {
                        1 => 0.43,
                        2 => 0.47,
                        n => (0.60 / ((n - 1) as f32).sqrt()).max(0.26),
                    }
                } / self.run.difficulty.arrival_rate;
            }
        }
        self.advance_support();
        if self.run.phase != Phase::Combat {
            return;
        }
        if self.trigger || c.firing {
            self.fire();
            self.trigger = false;
        }
        if self.run.phase != Phase::Combat {
            return;
        }
        self.advance_enemies();
        if self.run.phase == Phase::Combat {
            self.advance_projectiles();
        }
    }

    pub fn origin(&self) -> [i32; 2] {
        self.street.origin
    }

    // Keep metre coordinates small enough for precise hits and shadows.
    // Rebase only between frames so every event uses one coordinate system.
    fn rebase(&mut self) {
        let span = SIZE * BLOCKS as f32;
        if self.player.x.abs() < span && self.player.y.abs() < span {
            return;
        }
        let dx = (self.player.x / span) as i32 * BLOCKS;
        let dy = (self.player.y / span) as i32 * BLOCKS;
        let delta = v(dx as f32, dy as f32) * SIZE;
        self.street.origin[0] += dx;
        self.street.origin[1] += dy;
        self.player -= delta;
        for e in &mut self.foes {
            e.pos -= delta;
        }
        for b in &mut self.bolts {
            b.pos -= delta;
        }
        self.support.rebase(delta);
        self.street.follow(self.player);
    }

    /// Keep a click received between simulation ticks. Discard excess time on
    /// return from a suspended tab, so a hidden game cannot fast-forward.
    pub fn frame(&mut self, seconds: f32, c: Controls) {
        self.events.clear();
        self.rebase();
        self.trigger |= c.firing && self.run.phase == Phase::Combat;
        self.accumulator += seconds.clamp(0., 0.12) * self.run.difficulty.speed;
        while self.accumulator >= DT {
            self.accumulator -= DT;
            self.step(c);
        }
    }

    #[cfg(any(test, feature = "review"))]
    pub fn stage(wave: u32, count: usize, slot: usize) -> Self {
        Self::stage_at(wave, count, slot, 0)
    }

    #[cfg(any(test, feature = "review"))]
    pub(crate) fn stage_at(wave: u32, count: usize, slot: usize, address: u32) -> Self {
        let mut a = Self::new(819);
        // Zero retains the original benchmark. A one-based address stages
        // the encounter at another crossing using its real collision map.
        if (1..=(BLOCKS * BLOCKS) as u32).contains(&address) {
            let n = address as i32 - 1;
            a.player = crate::street::CROSSING + v((n % BLOCKS) as f32, (n / BLOCKS) as f32) * SIZE;
            a.street.follow(a.player);
        }
        a.run.wave = wave;
        a.run.level = [3; 5];
        a.run.rounds = GUNS.map(|g| g.capacity);
        a.run.selected = slot;
        a.run.cash = 1280;
        for _ in 0..count * 60 {
            if a.foes.len() == count.min(LIMIT) {
                break;
            }
            let theta = a.dice.range(0., std::f32::consts::TAU);
            let r = a.dice.range(if count > 100 { 3.65 } else { 6.3 }, 15.1);
            let gap = v(r, 0.).turn(theta);
            if gap.x.max(gap.y) > 10.25 || (gap.x + gap.y).abs() > 14.5 {
                continue;
            }
            let p = a.player + gap;
            if (a.street.slide(p, 0.76) - p).sq() > 0.0001 {
                continue;
            }
            if a.foes
                .iter()
                .any(|e| (e.pos - p).sq() < if count > 100 { 0.61 } else { 1.54 })
            {
                continue;
            }
            a.add_wave_enemy(p, a.foes.len());
        }
        a.run.remaining = a.run.wave_total().saturating_sub(a.foes.len());
        a
    }
}

fn blast_damage(damage: f32, distance: f32) -> f32 {
    // Full damage on a direct hit, tapering to 20% at the blast perimeter.
    let falloff = ((distance - BLAST_CORE) / (BLAST_RADIUS - BLAST_CORE)).clamp(0., 1.);
    damage * (1. - 0.8 * falloff)
}

fn report_impact(
    events: &mut Vec<Effect>,
    e: &Enemy,
    (before, health): (Rank, f32),
    ray: V,
    slot: usize,
) {
    let after = e.rank();
    if before != Rank::Bare {
        events.push(Effect::Armor(
            e.pos,
            ray,
            before.gear() ^ after.gear(),
            e.kind,
        ));
    }
    if e.hp < health && e.hp > 0. {
        events.push(Effect::Wound(e.pos, ray, slot, e.kind));
    }
}
