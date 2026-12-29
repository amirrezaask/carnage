use carnage::{arena::*, math::*, run::*, weather::Weather};

#[test]
fn no_auto_fire_and_no_dropped_taps() {
    let mut a = Arena::new(1);
    let standby = Controls::default();
    for _ in 0..60 {
        a.frame(DT, standby);
    }
    assert_eq!(a.run.rounds[0], 15);
    a.frame(
        0.001,
        Controls {
            firing: true,
            ..standby
        },
    );
    a.frame(DT, standby);
    assert_eq!(a.run.rounds[0], 14);
    a.frame(0.1, standby);
    assert_eq!(a.run.rounds[0], 14);
    assert!(!a.run.equip(3));
    assert!(a.run.load());
    for _ in 0..150 {
        a.frame(DT, standby);
    }
    assert_eq!(a.run.rounds[0], 15);
}

#[test]
fn shop_is_between_waves_and_obeys_prices() {
    let mut r = Run::default();
    assert!(!r.purchase(1));
    for n in 1..=25 {
        assert_eq!(r.remaining, 14 + 10 * (n - 1));
        for _ in 0..r.remaining {
            r.reward();
        }
        r.phase = Phase::Shop;
        assert!(r.shoot().is_none());
        assert!(!r.purchase(6));
        if n == 1 {
            assert_eq!(r.cash, 210);
            assert!(!r.purchase(2));
            assert!(r.purchase(1));
            assert_eq!(r.cash, 30);
            assert_eq!(r.selected, 1);
        }
        for (slot, g) in GUNS.iter().enumerate() {
            assert_eq!(g.damage(0), g.damage(1));
            for level in 1..MAX_LEVEL {
                assert!(g.damage(level + 1) > g.damage(level));
                assert!(g.tracer_width(level + 1) > g.tracer_width(level));
            }
            assert!((g.tracer_width(5) / g.tracer_width(1) - 2.4).abs() < 1e-5);
            while r.purchase(slot) {
                assert!(r.level[slot] <= MAX_LEVEL);
            }
        }
        assert!(r.depart());
        assert!(!r.depart());
    }
    assert_eq!(r.level, [5; 5]);
    assert!(r.hit(60));
    assert!(!r.hit(60));
    r.advance(1.);
    assert!(r.hit(60));
    assert_eq!(r.phase, Phase::Dead);
    assert!(!r.depart());
}

#[test]
fn bullets_keep_their_path_and_rockets_have_travel_and_splash() {
    let mut a = Arena::new(42);
    a.player = V::ZERO;
    a.run.remaining = 0;
    for (i, x) in [5., 2.].into_iter().enumerate() {
        let mut e = Enemy::new(v(x, 0.), Kind::Runner, 1, i as u32);
        e.hp = 30.;
        a.foes.push(e);
    }
    let input = Controls {
        aim: V::X,
        firing: true,
        ..Default::default()
    };
    a.frame(DT, input);
    assert_eq!(a.foes.len(), 1);
    assert!(a.foes[0].pos.x > 4.9);
    assert!(matches!(a.events[0],Effect::Shot(p,q,0) if p.x==0.35 && p.y == -0.06 && q.x==2.));
    for _ in 0..40 {
        a.frame(DT, input);
    }
    assert_eq!(a.run.phase, Phase::Shop);
    assert_eq!(a.run.kills, 2);
    a.run.cash = 1200;
    assert!(a.run.purchase(ROCKET));
    assert!(a.depart());
    a.run.remaining = 0;
    for i in 0..3 {
        a.foes
            .push(Enemy::new(v(5., i as f32 * 2.5), Kind::Runner, 2, i));
    }
    a.frame(DT, input);
    assert_eq!(a.bolts.len(), 1);
    assert_eq!(a.run.kills, 2);
    for _ in 0..20 {
        a.frame(DT, Controls::default());
    }
    assert_eq!(a.foes.len(), 1);
    assert_eq!(a.run.kills, 4);
}

#[test]
fn weather_crosses_all_sky_states() {
    let mut w = Weather::new(42);
    let (mut seen, mut strikes) = (0, 0);
    for _ in 0..120 * 3600 {
        w.advance(DT);
        seen |= 1 << w.sky;
        strikes += usize::from(w.flash == 1.);
        assert!((0.0..=1.0).contains(&w.rain) && w.mist > 0.);
    }
    assert_eq!(seen, 15);
    assert!(strikes > 0);
}

#[test]
fn fixed_steps_keep_the_game_independent_of_refresh_rate() {
    let (mut a, mut b) = (Arena::new(72), Arena::new(72));
    let input = Controls {
        movement: v(1., -1.),
        aim: V::X,
        firing: true,
    };
    for _ in 0..600 {
        a.frame(DT, input);
    }
    for _ in 0..150 {
        b.frame(4. * DT, input);
    }
    assert_eq!(a.player, b.player);
    assert_eq!(a.foes.len(), b.foes.len());
    assert_eq!(a.player.x, EDGE - 0.8);
    assert_eq!(a.run.rounds, b.run.rounds);
}

#[test]
fn a_large_pack_is_bounded_and_can_kill_the_player() {
    let mut a = Arena::new(12);
    a.run.wave = 35;
    a.run.remaining = 0;
    a.player = V::ZERO;
    for i in 0..240 {
        let pos = V::X.turn(i as f32 * 0.68) * (6. + i as f32 * 0.025);
        a.foes.push(Enemy::new(pos, Kind::Runner, 35, i));
    }
    for _ in 0..1200 {
        a.frame(DT, Controls::default());
    }
    assert_eq!(a.run.phase, Phase::Dead);
    assert_eq!(a.run.hp, 0);
    for e in a.foes {
        assert_eq!(e.pos.limit(EDGE), e.pos);
    }
}

#[test]
fn ten_waves_of_active_combat() {
    let mut achieved = 0;
    for seed in 1..=8 {
        let mut a = Arena::new(seed);
        for _ in 0..120 * 400 {
            let r = &mut a.run;
            if r.wave > 10 {
                achieved += 1;
                break;
            }
            if r.phase == Phase::Dead {
                break;
            }
            if r.phase == Phase::Shop {
                for i in [RIFLE, MINIGUN, SHOTGUN] {
                    if r.level[i] == 0 && r.cash >= GUNS[i].cost {
                        r.purchase(i);
                        break;
                    }
                }
                let s = if r.level[MINIGUN] > 0 {
                    MINIGUN
                } else if r.level[RIFLE] > 0 {
                    RIFLE
                } else if r.level[SHOTGUN] > 0 {
                    SHOTGUN
                } else {
                    0
                };
                while r.purchase(s) {}
                r.equip(s);
                a.depart();
            }
            let target = a
                .foes
                .iter()
                .map(|e| e.pos - a.player)
                .min_by(|x, y| x.sq().total_cmp(&y.sq()));
            let movement = V::X.turn(a.time * 0.27) * 17. - a.player;
            a.frame(
                2. * DT,
                Controls {
                    movement,
                    aim: target.unwrap_or(V::X),
                    firing: target.is_some_and(|p| p.len() < 15.),
                },
            );
            assert!(a.foes.len() <= LIMIT && a.bolts.len() <= 2 * LIMIT);
        }
    }
    assert!(achieved > 0, "No seed completed ten waves");
}

#[test]
fn rapid_hits_keep_spraying_and_pellets_share_one_impact() {
    for slot in [MINIGUN, SHOTGUN] {
        let mut a = Arena::new(73);
        a.player = V::ZERO;
        a.run.remaining = 0;
        a.run.level[slot] = 1;
        a.run.rounds[slot] = GUNS[slot].capacity;
        a.run.selected = slot;
        let mut e = Enemy::new(v(5.8, 0.), Kind::Brute, 1, 1);
        e.hp = 1500.;
        a.foes.push(e);
        let input = Controls {
            aim: V::X,
            firing: true,
            ..Default::default()
        };
        let shoot = |a: &mut Arena| {
            for _ in 0..120 {
                if a.run.cooldown <= DT {
                    a.frame(DT, input);
                    return;
                }
                a.frame(DT, Controls::default());
            }
            panic!("weapon did not recover");
        };
        for _ in 0..3 {
            shoot(&mut a);
            let wounds = a
                .events
                .iter()
                .filter(|event| {
                    matches!(event,
                      Effect::Wound(_, v, weapon, Kind::Brute) if v.x > 0.9 && *weapon == slot
                    )
                })
                .count();
            assert_eq!(wounds, 1);
        }
        a.foes[0].hp = 1.;
        shoot(&mut a);
        assert!(a.events.iter().any(|e| matches!(e, Effect::Death(..))));
        assert!(!a.events.iter().any(|e| matches!(e, Effect::Wound(..))));
    }
}
