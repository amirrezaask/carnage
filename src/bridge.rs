//! One producer and one synchronous browser consumer. The view of our float
//! buffer is valid until the next call into the module. JavaScript reacquires
//! it each frame in case WebAssembly memory has grown.
use crate::arena::{Arena, Controls, DT, Effect, Payload};
use crate::difficulty::Difficulty;
use crate::math::{V, v};
use crate::run::{GUNS, Phase};
use crate::street::{BLOCKS, CROSSING, SIZE, block, seed, style};
use crate::support::{
    AIR_COUNT, AIR_DELAY, AIR_INTERVAL, AIR_SECONDS, AIR_SPACING, Ability, SHOCK_RADIUS,
    SHOCK_SECONDS,
};
use std::cell::RefCell;

struct Session {
    game: Arena,
    data: Vec<f32>,
    tile: [f32; 18],
}

thread_local! {
    static SESSION: RefCell<Session> = RefCell::new(Session{game:Arena::title(),data:Vec::with_capacity(8192),tile:[0.;18]});
}

impl Session {
    fn snapshot(&mut self) -> *const f32 {
        let a = &self.game;
        let r = &a.run;
        let w = &a.weather;
        let f = &mut self.data;
        f.clear();
        // Header, weapon rows, actor rows, projectiles, then this frame's effects.
        f.extend_from_slice(&[
            0.,
            r.phase as u8 as f32,
            a.time,
            r.wave as f32,
            (r.remaining + a.foes.len()) as f32,
            r.hp as f32,
            r.kills as f32,
            r.cash as f32,
            r.selected as f32,
            r.cooldown,
            r.reload,
            r.protection,
            a.player.x,
            a.player.y,
            a.aim.x,
            a.aim.y,
            a.gait,
            u8::from(a.moving) as f32,
            w.sky as f32,
            w.rain,
            w.mist,
            w.wind,
            w.flash,
            a.foes.len() as f32,
            a.bolts.len() as f32,
            a.events.len() as f32,
            a.webbed,
            a.recharge(Ability::Airstrike),
            a.recharge(Ability::Shockwave),
            a.origin()[0] as f32,
            a.origin()[1] as f32,
        ]);
        for (i, g) in GUNS.iter().enumerate() {
            let l = r.level[i];
            f.extend_from_slice(&[
                l as f32,
                r.rounds[i] as f32,
                g.capacity as f32,
                r.price(i) as f32,
                r.damage(i, l),
                r.damage(i, (l + 1).min(5)),
                g.pellets as f32,
                g.reload,
                g.tracer_width(l),
            ]);
        }
        for e in &a.foes {
            f.extend_from_slice(&[
                e.pos.x,
                e.pos.y,
                e.facing.x,
                e.facing.y,
                e.kind as u8 as f32,
                e.stride,
                e.windup,
                e.hurt,
                e.id as f32,
                e.rush,
                e.rank() as u8 as f32,
                e.frenzy,
                e.stun,
            ]);
        }
        for b in &a.bolts {
            let kind = match b.payload {
                Payload::Acid => 0.,
                Payload::Rocket(_) => 1.,
                Payload::Barb => 2.,
                Payload::Web => 3.,
            };
            f.extend_from_slice(&[b.pos.x, b.pos.y, b.dir.x, b.dir.y, kind, b.life]);
        }
        for event in &a.events {
            let (id, origin, vector, slot, kind) = match *event {
                Effect::Shot(p, end, slot) => (0, p, end, slot, 0),
                Effect::Death(p, d, slot, kind) => (1, p, d, slot, kind as u8),
                Effect::Wound(p, d, slot, kind) => (2, p, d, slot, kind as u8),
                Effect::Blast(p) => (3, p, V::ZERO, 0, 0),
                Effect::Acid(p) => (4, p, V::ZERO, 0, 0),
                Effect::Hit(p) => (5, p, V::ZERO, 0, 0),
                Effect::Armor(p, d, pieces, kind) => (6, p, d, usize::from(pieces), kind as u8),
                Effect::Howl(p) => (7, p, V::ZERO, 0, 0),
                Effect::Barb(p) => (8, p, V::ZERO, 0, 0),
                Effect::Web(p) => (9, p, V::ZERO, 0, 0),
                Effect::Rupture(p) => (10, p, V::ZERO, 0, 0),
                Effect::Airstrike(p, d) => (11, p, d, 0, 0),
                Effect::Shockwave(p) => (12, p, V::ZERO, 0, 0),
            };
            f.extend_from_slice(&[
                id as f32,
                origin.x,
                origin.y,
                vector.x,
                vector.y,
                slot as f32,
                kind as f32,
            ]);
        }
        f[0] = f.len() as f32;
        f.as_ptr()
    }
}

// SAFETY: Unique WebAssembly export, fixed scalar result as for carnage_frame.
// A startup read shares collision geometry and ability timing with the renderer.
#[unsafe(no_mangle)]
pub extern "C" fn carnage_rules() -> *const f32 {
    SESSION.with_borrow_mut(|s| {
        s.data.clear();
        s.data.extend_from_slice(&[
            f32::from(AIR_SECONDS),
            f32::from(SHOCK_SECONDS),
            f32::from(AIR_DELAY) * DT,
            f32::from(AIR_INTERVAL) * DT,
            AIR_SPACING,
            f32::from(AIR_COUNT),
            SHOCK_RADIUS,
            SIZE,
            CROSSING.x,
            CROSSING.y,
            BLOCKS as f32,
            crate::pursuit::BLACKOUT,
        ]);
        s.data.as_ptr()
    })
}

// SAFETY: As above. This fixed-size buffer is separate from the live combat
// snapshot. Looking up scenery cannot invalidate the current frame.
#[unsafe(no_mangle)]
pub extern "C" fn carnage_block(x: i32, y: i32) -> *const f32 {
    SESSION.with_borrow_mut(|s| {
        s.tile[0] = seed(x, y) as f32;
        s.tile[1] = style(x, y) as f32;
        let mut occupied = 0u8;
        for (i, wall) in block(x, y).into_iter().enumerate() {
            if let Some(w) = wall {
                occupied |= 1 << i;
                let at = 3 + i * 3;
                s.tile[at..at + 3].copy_from_slice(&[
                    w.center.x,
                    w.center.y,
                    w.axis.y.atan2(w.axis.x),
                ]);
            }
        }
        s.tile[2] = f32::from(occupied);
        s.tile.as_ptr()
    })
}

// SAFETY: Numeric arguments only. The profile is copied once, at deployment.
// No entry point can change its values while a run is in progress.
#[unsafe(no_mangle)]
pub extern "C" fn carnage_deploy(
    seed: u32,
    swarm: u32,
    arrival: u32,
    pace: u32,
    health: u32,
    taken: u32,
    weapon: u32,
    recharge: u32,
    speed: u32,
) -> bool {
    let Some(settings) =
        Difficulty::from_percent([swarm, arrival, pace, health, taken, weapon, recharge, speed])
    else {
        return false;
    };
    SESSION.with_borrow_mut(|s| {
        if !matches!(s.game.run.phase, Phase::Dead | Phase::Title) {
            return false;
        }
        s.game = Arena::with_difficulty(seed, settings);
        true
    })
}

// SAFETY: Names are unique in this standalone module and its exports use
// only numeric arguments. The host never supplies an address.
#[unsafe(no_mangle)]
pub extern "C" fn carnage_frame(
    dt: f32,
    dx: f32,
    dy: f32,
    ax: f32,
    ay: f32,
    fire: u32,
) -> *const f32 {
    SESSION.with_borrow_mut(|s| {
        s.game.frame(
            dt,
            Controls {
                movement: v(dx, dy),
                aim: v(ax, ay),
                firing: fire != 0,
            },
        );
        s.snapshot()
    })
}

// SAFETY: Fixed WebAssembly export name and scalar ABI as above.
#[unsafe(no_mangle)]
pub extern "C" fn carnage_action(key: u32, arg: u32) -> bool {
    SESSION.with_borrow_mut(|s| {
        let a = &mut s.game;
        match key {
            0 => {
                *a = Arena::title();
                true
            }
            2 => a.run.equip(arg as usize),
            3 => a.run.load(),
            4 => a.run.purchase(arg as usize),
            5 => a.depart(),
            6 => a.call(Ability::Airstrike),
            7 => a.call(Ability::Shockwave),
            #[cfg(feature = "review")]
            101 => {
                *a = Arena::stage_at(4, 44, 2, arg);
                true
            }
            #[cfg(feature = "review")]
            102 => {
                *a = Arena::stage_at(25, 240, 3, arg);
                true
            }
            #[cfg(feature = "review")]
            105 => {
                *a = Arena::stage_at(14, 86, 2, arg);
                a.run.level = [4, 4, 5, 5, 4];
                true
            }
            #[cfg(feature = "review")]
            106 => {
                *a = Arena::new(arg);
                a.run.remaining = 0;
                true
            }
            #[cfg(feature = "review")]
            107 if arg <= 480 => {
                for _ in 0..arg {
                    a.weather.advance(DT);
                }
                true
            }
            #[cfg(feature = "review")]
            104 if (1..=5).contains(&arg) => {
                *a = Arena::stage(4, 44, 2);
                a.run.level[2] = arg as u8;
                true
            }
            #[cfg(feature = "review")]
            103 => {
                *a = Arena::stage(4, 0, 2);
                a.run.phase = Phase::Shop;
                a.run.level = [1, 0, 3, 0, 0];
                a.run.remaining = 0;
                true
            }
            _ => false,
        }
    })
}
