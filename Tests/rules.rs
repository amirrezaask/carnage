use carnage::{
    arena::*,
    difficulty::Difficulty,
    math::*,
    run::*,
    support::Ability::{Airstrike, Shockwave},
    weather::Weather,
};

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
fn tuned_enemy_stats_and_arrival_rate_are_independent() {
    let make = |values| Arena::with_difficulty(11, Difficulty::from_percent(values).unwrap());
    let mut standard = make([100; 8]);
    let mut hard = make([160, 200, 150, 200, 125, 175, 250, 100]);
    for a in [&mut standard, &mut hard] {
        a.frame(DT, Controls::default());
        assert_eq!(a.foes.len(), 3);
    }
    let before = hard.foes[0].pos;
    assert_eq!(hard.foes[0].hp, standard.foes[0].hp * 2.);
    assert!(hard.run.hit(28));
    assert_eq!(hard.run.hp, 65);
    assert_eq!(hard.run.shoot(), Some(63.));
    for a in [&mut standard, &mut hard] {
        a.frame(DT, Controls::default());
    }
    let faster = (before - hard.foes[0].pos).len();
    let normal = standard.foes[0].pos;
    standard.frame(DT, Controls::default());
    assert!((faster / (standard.foes[0].pos - normal).len() - 1.5).abs() < 0.001);
    for _ in 0..34 {
        standard.frame(DT, Controls::default());
        hard.frame(DT, Controls::default());
    }
    assert_eq!((standard.foes.len(), hard.foes.len()), (3, 4));
    assert_eq!(hard.run.remaining + hard.foes.len(), 42);
}

#[test]
fn custom_support_timers_are_exact_at_both_ends_of_the_range() {
    for (rate, air, shock) in [(50, 300, 240), (250, 60, 48)] {
        let d = Difficulty::from_percent([100, 100, 100, 100, 100, 100, rate, 100]).unwrap();
        let mut a = Arena::with_difficulty(573, d);
        a.run.remaining = 0;
        assert!(a.call(Airstrike) && a.call(Shockwave));
        a.frame(DT, Controls::default());
        assert_eq!(a.recharge(Airstrike), air as f32);
        assert_eq!(a.recharge(Shockwave), shock as f32);
        assert!(a.depart());
        a.run.remaining = 0;
        for i in 1..=air * 120 {
            a.frame(DT, Controls::default());
            assert_eq!(a.recharge(Shockwave) == 0., i >= shock * 120);
            assert_eq!(a.recharge(Airstrike) == 0., i == air * 120);
        }
    }
}

#[test]
fn shop_is_between_waves_and_obeys_prices() {
    let mut r = Run::default();
    assert!(!r.purchase(1));
    for n in 1..=25 {
        assert_eq!(r.remaining, 26 + 18 * (n - 1));
        for _ in 0..r.remaining {
            r.reward();
        }
        r.phase = Phase::Shop;
        assert!(r.shoot().is_none());
        assert!(!r.purchase(6));
        if n == 1 {
            assert_eq!(r.cash, 260);
            assert!(!r.purchase(2));
            assert!(r.purchase(1));
            assert_eq!(r.cash, 80);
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
fn lightning_is_a_sudden_single_second_reveal() {
    let mut storm = Weather::new(1803);
    for _ in 0..500 {
        storm.advance(DT);
        if storm.flash > 0. {
            break;
        }
    }
    assert_eq!(storm.flash, 1.);
    for i in 1..=120 {
        let old = storm.flash;
        storm.advance(DT);
        assert!(storm.flash <= old);
        if i <= 60 {
            assert!(storm.flash >= 0.87);
        }
        if i == 90 {
            assert!((0.4..0.6).contains(&storm.flash));
        }
        if i == 110 {
            assert!(storm.flash > 0.);
        }
    }
    assert!(storm.flash <= 0.00001);
    for _ in 0..120 {
        storm.advance(DT);
        assert_eq!(storm.flash, 0.);
    }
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
    assert!(a.player.x > 30., "player stopped at the old perimeter");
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
        assert!(e.pos.sq().is_finite());
        assert!((e.pos - a.player).len() < 51.);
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

fn encounter(kind: Kind, distance: f32, rank: Rank) -> Arena {
    let mut a = Arena::new(1);
    a.run.remaining = 0;
    a.player = V::ZERO;
    a.foes
        .push(Enemy::new(v(distance, 0.), kind, 7, 1).armored(rank));
    a
}

#[test]
fn elite_sheds_helmet_then_plate_before_flesh_takes_damage() {
    let mut a = encounter(Kind::Runner, 6., Rank::Elite);
    let hp = a.foes[0].hp;
    for (rank, mask, loss) in [
        (Rank::Plated, 2, 0.),
        (Rank::Bare, 1, 4.),
        (Rank::Bare, 0, 40.),
    ] {
        a.run.cooldown = 0.;
        a.frame(
            DT,
            Controls {
                aim: V::X,
                firing: true,
                ..Controls::default()
            },
        );
        let e = &a.foes[0];
        assert_eq!(e.rank(), rank);
        assert_eq!(e.hp, hp - loss);
        let dropped = a
            .events
            .iter()
            .filter_map(|e| {
                if let Effect::Armor(_, _, bits, _) = e {
                    Some(*bits)
                } else {
                    None
                }
            })
            .sum::<u8>();
        assert_eq!(dropped, mask);
        assert_eq!(
            a.events.iter().any(|e| matches!(e, Effect::Wound(..))),
            loss > 0.
        );
    }
    assert_eq!(a.run.kills, 0);
}

#[test]
fn shotgun_can_knock_off_both_pieces_but_never_drops_them_twice() {
    let mut a = encounter(Kind::Brute, 2., Rank::Elite);
    a.run.level[SHOTGUN] = 5;
    a.run.rounds[SHOTGUN] = 8;
    a.run.equip(SHOTGUN);
    a.frame(
        DT,
        Controls {
            aim: V::X,
            firing: true,
            ..Controls::default()
        },
    );
    let armor: Vec<_> = a
        .events
        .iter()
        .filter(|e| matches!(e, Effect::Armor(..)))
        .collect();
    assert!(matches!(
        armor.as_slice(),
        [Effect::Armor(_, _, 3, Kind::Brute)]
    ));
    assert_eq!(a.run.kills, 1);
}

#[test]
fn rockets_obey_falloff_and_upgrade_gains_taper_without_dimming_the_beam() {
    let mut a = encounter(Kind::Brute, 5., Rank::Bare);
    for y in [2., 4.2, 5.7] {
        let mut e = Enemy::new(v(5., y), Kind::Brute, 7, 2);
        e.hp = 500.;
        a.foes.push(e);
    }
    a.foes[0].hp = 500.;
    a.run.level[ROCKET] = 5;
    a.run.rounds[ROCKET] = 5;
    a.run.equip(ROCKET);
    a.frame(
        DT,
        Controls {
            aim: V::X,
            firing: true,
            ..Controls::default()
        },
    );
    for _ in 0..17 {
        a.frame(DT, Controls::default());
    }
    assert!(a.bolts.is_empty());
    assert_eq!(a.foes[0].hp, 500. - GUNS[ROCKET].damage(5));
    assert!(a.foes.windows(2).all(|pair| pair[0].hp < pair[1].hp));
    assert_eq!(a.foes[3].hp, 500.);
    for gun in GUNS {
        let first = gun.damage(2) - gun.damage(1);
        let last = gun.damage(5) - gun.damage(4);
        assert!(first > last && last > 0.);
        assert!(gun.damage(5) < gun.damage(1) * 1.81);
        assert!(gun.tracer_width(5) > gun.tracer_width(1) * 2.39);
    }
}

#[test]
fn rockets_clear_a_pack_but_heavies_and_outer_armor_can_survive() {
    let mut a = encounter(Kind::Brute, 6., Rank::Bare);
    for (i, (y, kind, rank)) in [
        (-1.6, Kind::Runner, Rank::Elite),
        (1.5, Kind::Runner, Rank::Bare),
        (2.6, Kind::Stalker, Rank::Plated),
        (-3.2, Kind::Brute, Rank::Elite),
        (4.4, Kind::Runner, Rank::Elite),
        (-5.8, Kind::Runner, Rank::Bare),
    ]
    .into_iter()
    .enumerate()
    {
        a.foes
            .push(Enemy::new(v(6., y), kind, 7, i as u32 + 2).armored(rank));
    }
    let outside = a.foes[6].hp;
    a.run.level[ROCKET] = 1;
    a.run.rounds[ROCKET] = 5;
    assert!(a.run.equip(ROCKET));
    a.frame(
        DT,
        Controls {
            aim: V::X,
            firing: true,
            ..Default::default()
        },
    );
    for _ in 0..20 {
        a.frame(DT, Controls::default());
    }
    assert_eq!(a.run.kills, 4);
    assert_eq!(a.run.cash, 40);
    assert_eq!(a.foes.len(), 3);
    assert_eq!(a.foes[0].kind, Kind::Brute);
    assert_eq!(a.foes[1].rank(), Rank::Bare);
    assert!(a.foes[1].hp < outside);
    assert_eq!(a.foes[2].hp, outside);
}

#[test]
fn each_new_threat_has_a_distinct_counterplay() {
    let mut a = encounter(Kind::Stalker, 8., Rank::Bare);
    a.foes.push(Enemy::new(v(-8., 0.), Kind::Stalker, 7, 2));
    a.frame(DT, Controls::default());
    assert!(a.foes.iter().all(|e| e.pos.y.abs() > 0.01));
    assert!(a.foes[0].facing.y * a.foes[1].facing.y > 0.);

    let mut a = encounter(Kind::Ravager, 8., Rank::Bare);
    a.frame(DT, Controls::default());
    assert!(a.foes[0].windup > 0.7);
    for _ in 0..174 {
        a.frame(
            DT,
            Controls {
                movement: v(0., 1.),
                ..Default::default()
            },
        );
    }
    assert!(a.foes[0].pos.x < 0. && a.foes[0].pos.y.abs() < 0.01);
    assert_eq!(a.run.hp, 100);
    let stopped = a.foes[0].pos;
    for _ in 0..48 {
        a.frame(DT, Controls::default());
    }
    assert_eq!(stopped, a.foes[0].pos);

    let mut a = encounter(Kind::Stinger, 8., Rank::Bare);
    for _ in 0..60 {
        a.frame(DT, Controls::default());
    }
    assert!(a.bolts.is_empty() && a.foes[0].windup > 0.);
    for _ in 0..10 {
        a.frame(DT, Controls::default());
    }
    assert_eq!(a.bolts.len(), 3);
    assert!(a.bolts.iter().all(|b| matches!(b.payload, Payload::Barb)));
    assert!(a.bolts[0].dir.y * a.bolts[2].dir.y < 0.);

    let mut a = encounter(Kind::Bellower, 9., Rank::Bare);
    a.foes.push(Enemy::new(v(8., 3.), Kind::Runner, 7, 2));
    a.foes.push(Enemy::new(v(-9., 0.), Kind::Runner, 7, 3));
    let mut howls = 0;
    for _ in 0..105 {
        a.frame(DT, Controls::default());
        howls += a
            .events
            .iter()
            .filter(|e| matches!(e, Effect::Howl(_)))
            .count();
    }
    assert_eq!(howls, 1);
    assert_eq!(a.foes[0].frenzy, 0.);
    assert!(a.foes[1].frenzy > 2.);
    assert_eq!(a.foes[2].frenzy, 0.);
}

#[test]
fn armor_and_species_enter_on_schedule_and_stragglers_close_the_gap() {
    let mut seen = [false; 12];
    for wave in 1..=7 {
        let mut a = Arena::new(179);
        a.run.wave = wave;
        a.run.remaining = wave_size(wave);
        for _ in 0..125 {
            a.frame(DT, Controls::default());
        }
        for e in &a.foes {
            seen[e.kind as usize] = true;
            if wave < 3 {
                assert_eq!(e.rank(), Rank::Bare);
            }
            if wave < 7 {
                assert_ne!(e.rank(), Rank::Elite);
            }
        }
        if wave >= 3 {
            assert!(a.foes.iter().any(|e| e.rank() == Rank::Plated));
        }
        if wave == 7 {
            assert!(a.foes.iter().any(|e| e.rank() == Rank::Elite));
        }
        assert_eq!(a.run.remaining + a.foes.len(), wave_size(wave));
    }
    assert!(seen.into_iter().all(|x| x));
    let mut a = encounter(Kind::Brute, 23., Rank::Bare);
    for _ in 0..360 {
        a.frame(DT, Controls::default());
    }
    assert!(a.foes[0].pos.x < 11.);
}

#[test]
fn the_last_flanker_closes_on_a_circling_player() {
    let mut a = Arena::new(900);
    a.run.remaining = 0;
    a.player = v(17., 0.);
    a.foes.push(Enemy::new(v(12., -12.), Kind::Stalker, 2, 1));
    for _ in 0..1200 {
        let target = V::X.turn(a.time * 0.27) * 17.;
        a.frame(
            DT,
            Controls {
                movement: target - a.player,
                ..Default::default()
            },
        );
        if (a.foes[0].pos - a.player).sq() < 9.5 * 9.5 {
            return;
        }
    }
    panic!("Flanker never closed to flashlight range");
}

#[test]
fn hound_telegraphs_then_tracks_and_tires() {
    let mut a = encounter(Kind::Hound, 8., Rank::Bare);
    a.frame(DT, Controls::default());
    assert!(a.foes[0].windup > 0.24);
    for _ in 0..34 {
        a.frame(DT, Controls::default());
    }
    assert!(a.foes[0].rush > 0.5);
    a.player.y = -2.;
    a.frame(DT, Controls::default());
    assert!(a.foes[0].facing.y < -0.2);
    for _ in 0..90 {
        a.frame(DT, Controls::default());
    }
    let resting = a.foes[0].pos;
    a.frame(0.1, Controls::default());
    assert_eq!(a.foes[0].pos, resting);
}

#[test]
fn web_is_telegraphed_slowing_and_temporary() {
    let mut a = encounter(Kind::Weaver, 6., Rank::Bare);
    a.frame(DT, Controls::default());
    assert!(a.foes[0].windup > 0.6 && a.bolts.is_empty());
    let mut flew = false;
    for _ in 0..192 {
        a.frame(DT, Controls::default());
        flew |= a.bolts.iter().any(|b| matches!(b.payload, Payload::Web));
    }
    assert!(flew && a.webbed > 1.);
    assert_eq!(a.run.hp, 96);
    let retreat = Controls {
        movement: v(-1., 0.),
        ..Default::default()
    };
    a.frame(DT, retreat);
    assert!((a.player.x + DT * 3.72).abs() < 0.0001);
    for _ in 0..204 {
        a.frame(DT, retreat);
    }
    assert_eq!(a.webbed, 0.);
    let start = a.player.x;
    a.frame(DT, retreat);
    assert!((a.player.x - start + DT * 5.6).abs() < 0.0001);
}

#[test]
fn a_husk_gives_time_to_escape_before_its_one_blast() {
    for escape in [false, true] {
        let mut a = encounter(Kind::Husk, 1.5, Rank::Elite);
        a.frame(DT, Controls::default());
        assert!(a.foes[0].windup > 0.8);
        let mut blasts = 0;
        for _ in 0..145 {
            a.frame(
                DT,
                Controls {
                    movement: if escape { v(-1., 0.) } else { V::ZERO },
                    ..Default::default()
                },
            );
            blasts += a
                .events
                .iter()
                .filter(|e| matches!(e, Effect::Rupture(_)))
                .count();
        }
        assert_eq!(blasts, 1);
        assert_eq!(a.run.hp, if escape { 100 } else { 79 });
        assert_eq!((a.run.phase, a.run.kills, a.run.cash), (Phase::Shop, 1, 10));
    }
}

#[test]
fn aiming_at_the_shade_slows_it_only_in_beam_range() {
    let mut a = encounter(Kind::Shade, 8., Rank::Bare);
    let aim = Controls {
        aim: V::X,
        ..Default::default()
    };
    a.frame(DT, aim);
    assert!((8. - a.foes[0].pos.x - 0.62 * DT).abs() < 0.0001);
    let start = a.foes[0].pos.x;
    a.frame(
        DT,
        Controls {
            aim: V::X.perp(),
            ..aim
        },
    );
    assert!(start - a.foes[0].pos.x > 4.5 * DT);
    a.foes[0].pos = v(12., 0.);
    a.frame(DT, aim);
    assert!(12. - a.foes[0].pos.x > 4.5 * DT);
}

#[test]
fn support_recharges_only_during_combat_and_holds_a_single_charge() {
    let mut a = Arena::title();
    assert!(!a.call(Airstrike));
    assert!(!a.call(Shockwave));
    let mut a = Arena::new(1);
    a.run.remaining = 0;
    for skill in [Shockwave, Airstrike] {
        assert!(a.call(skill));
        assert!(!a.call(skill));
    }
    a.frame(0., Controls::default());
    assert!(a.events.is_empty());
    a.frame(DT, Controls::default());
    assert_eq!(a.run.phase, Phase::Shop);
    assert_eq!(
        a.events
            .iter()
            .filter(|e| matches!(e, Effect::Airstrike(..) | Effect::Shockwave(_)))
            .count(),
        2
    );
    for _ in 0..900 {
        a.frame(0.1, Controls::default());
    }
    assert_eq!(a.recharge(Airstrike), 150.);
    assert_eq!(a.recharge(Shockwave), 120.);
    assert!(!a.call(Shockwave));
    assert!(a.depart());
    a.run.remaining = 0;
    for _ in 0..120 * 120 - 1 {
        a.frame(DT, Controls::default());
        assert!(!a.call(Shockwave));
        assert!(!a.call(Airstrike));
        assert!(
            a.events.is_empty(),
            "a flight carried over to the next wave"
        );
    }
    a.frame(DT, Controls::default());
    assert_eq!(a.recharge(Shockwave), 0.);
    assert!(a.call(Shockwave));
    assert!(!a.call(Airstrike));
    assert!((a.recharge(Airstrike) - 30.).abs() < 0.0001);
    let next = Arena::new(2);
    assert_eq!(
        (next.recharge(Airstrike), next.recharge(Shockwave)),
        (0., 0.)
    );
}

#[test]
fn strike_locks_the_lane_and_uses_normal_armor_remains_and_rewards() {
    let mut a = encounter(Kind::Brute, 3., Rank::Elite);
    // A distant foe keeps the wave open until all six strikes have landed.
    a.foes.push(Enemy::new(v(-23., 0.), Kind::Runner, 2, 2));
    let ammo = a.run.rounds;
    assert!(a.call(Airstrike));
    let launch = Controls {
        aim: V::X,
        ..Default::default()
    };
    a.frame(DT, launch);
    assert!(matches!(
        a.events.as_slice(),
        [Effect::Airstrike(V::ZERO, V::X)]
    ));
    let mut hits = Vec::new();
    let mut helmet = false;
    let mut deaths = 0;
    for i in 1..=196 {
        a.frame(
            DT,
            Controls {
                movement: v(0., -1.),
                aim: V::X.perp(),
                ..Default::default()
            },
        );
        for e in &a.events {
            match *e {
                Effect::Blast(p) => hits.push((i, p)),
                Effect::Armor(_, _, 3, Kind::Brute) => helmet = true,
                Effect::Death(_, _, ROCKET, Kind::Brute) => deaths += 1,
                _ => {}
            }
        }
    }
    assert_eq!(
        hits,
        (0..6)
            .map(|i| (90 + 19 * i, v(3. * (i + 1) as f32, 0.)))
            .collect::<Vec<_>>()
    );
    assert_eq!(a.run.rounds, ammo);
    assert_eq!(
        (helmet, deaths, a.run.kills, a.run.cash, a.run.hp),
        (true, 1, 1, 10, 100)
    );
    assert!(!a.call(Airstrike));
    assert_eq!(a.recharge(Shockwave), 0.);
}

#[test]
fn shockwave_interrupts_attacks_clears_silk_and_preserves_friendly_rockets() {
    let mut a = encounter(Kind::Ravager, 2., Rank::Elite);
    a.foes[0].rush = 0.5;
    a.foes[0].frenzy = 2.;
    a.foes.push(Enemy::new(v(1., 0.), Kind::Runner, 1, 2));
    a.foes
        .push(Enemy::new(v(0., -5.), Kind::Husk, 8, 3).armored(Rank::Plated));
    a.foes[2].windup = DT;
    a.foes.push(Enemy::new(v(-7., 0.), Kind::Brute, 9, 4));
    let outside_hp = a.foes[3].hp;
    a.webbed = 1.;
    for payload in [
        Payload::Acid,
        Payload::Barb,
        Payload::Web,
        Payload::Rocket(100.),
    ] {
        a.bolts.push(Projectile {
            pos: v(0., 0.4),
            dir: V::X.perp(),
            payload,
            life: 1.,
        });
    }
    a.bolts.push(Projectile {
        pos: v(0., 9.),
        dir: V::X,
        payload: Payload::Web,
        life: 2.,
    });
    assert!(a.call(Shockwave));
    a.frame(DT, Controls::default());
    assert_eq!(a.player, V::ZERO);
    assert_eq!(a.webbed, 0.);
    assert_eq!(a.bolts.len(), 2);
    assert!(matches!(a.bolts[0].payload, Payload::Rocket(_)));
    assert!(matches!(a.bolts[1].payload, Payload::Web));
    assert_eq!((a.run.hp, a.run.kills, a.run.cash), (100, 1, 10));
    assert_eq!(a.foes[0].rank(), Rank::Plated);
    assert_eq!(a.foes[2].hp, outside_hp);
    for e in &a.foes[..2] {
        assert!(e.stun > 1.);
        assert_eq!((e.rush, e.windup, e.frenzy), (0., 0., 0.));
    }
    assert_eq!(a.foes[2].stun, 0.);
    for _ in 0..60 {
        a.frame(DT, Controls::default());
    }
    assert!(a.foes[0].pos.x > 4.);
    assert!(!a.call(Shockwave));
}

#[test]
fn airstrike_rearms_after_exactly_two_and_a_half_minutes() {
    let mut a = Arena::new(2);
    a.run.remaining = 0;
    assert!(a.call(Airstrike));
    a.frame(DT, Controls::default());
    // Each detonation checks for a cleared wave. Hold one monster out of
    // combat range while the bombs land, then isolate the recharge timer.
    a.foes.push(Enemy::new(v(-24., 0.), Kind::Runner, 2, 1));
    for i in 1..=18000 {
        if i == 200 {
            a.foes.clear();
        }
        assert!(!a.call(Airstrike));
        a.frame(DT, Controls::default());
    }
    assert_eq!(a.recharge(Airstrike), 0.);
    assert!(a.call(Airstrike));
    assert!(!a.call(Airstrike));
}

#[test]
fn a_whole_pack_beyond_the_beam_closes_after_the_last_spawn() {
    let mut a = Arena::new(1);
    a.run.remaining = 0;
    a.player = V::ZERO;
    // An open lane, clear of the cars. Focus this test on pursuit speed.
    for id in 0..6 {
        let p = v(13., (id as f32 - 2.5) * 1.15);
        a.foes.push(Enemy::new(p, Kind::Stalker, 6, id));
    }
    for _ in 0..66 {
        a.frame(DT, Controls::default());
    }
    assert!(a.foes.iter().all(|e| e.pos.len() < 11.));
}

fn street_position(a: &Arena) -> V {
    let [x, y] = a.origin();
    a.player + v(x as f32, y as f32) * 24.
}

#[test]
fn kilometres_of_uninterrupted_road_retrace_to_the_same_crossing() {
    let mut a = Arena::new(109);
    a.run.remaining = 0;
    a.player = v(10.4, 18.5);
    let home = a.player;
    for dir in [V::X, V::X.perp(), V::X * -1., V::X.perp() * -1.] {
        let start = street_position(&a);
        // Turn at the 98th intersection so each leg follows the open road.
        for _ in 0..4200 {
            let previous = street_position(&a);
            a.frame(
                0.1,
                Controls {
                    movement: dir,
                    ..Default::default()
                },
            );
            let delta = street_position(&a) - previous;
            assert!(
                delta.dot(dir) > 0.50 && delta.dot(dir) < 0.62,
                "stalled near {previous:?} with direction {dir:?} and step {delta:?}"
            );
            assert!(a.player.x.abs() < 289. && a.player.y.abs() < 289.);
        }
        assert!(((street_position(&a) - start).len() - 2352.).abs() < 0.3);
    }
    assert!((street_position(&a) - home).len() < 0.2);
}

#[test]
fn a_rocket_and_six_airstrike_impacts_keep_their_world_positions_across_a_shift() {
    let mut a = Arena::new(91);
    a.player = v(287.93, 18.5);
    a.run.remaining = 0;
    a.foes
        .push(Enemy::new(a.player + v(0., -27.), Kind::Brute, 1, 1));
    a.run.level[ROCKET] = 1;
    a.run.rounds[ROCKET] = 5;
    a.run.selected = ROCKET;
    assert!(a.call(Airstrike));
    let mut hits = Vec::new();
    for frame in 0..190 {
        a.frame(
            DT,
            Controls {
                movement: V::X,
                aim: if frame == 0 { V::X } else { V::X.perp() },
                firing: frame == 0,
            },
        );
        if frame == 10 {
            assert_eq!(a.origin(), [12, 0]);
            assert_eq!(a.bolts.len(), 1);
            assert!((a.bolts[0].pos.x + 288. - (287.93 + 5.6 * DT + 11. * 48. * DT)).abs() < 0.002);
        }
        for effect in &a.events {
            if let Effect::Blast(p) = effect {
                hits.push(p.x + a.origin()[0] as f32 * 24.);
            }
        }
    }
    assert_eq!(hits.len(), 6);
    for (i, pos) in hits.into_iter().enumerate() {
        assert!((pos - (287.93 + 5.6 * DT + 3. * (i as f32 + 1.))).abs() < 0.002);
    }
}

#[test]
fn losing_a_pack_in_the_dark_preserves_its_injuries_and_rewards() {
    let mut a = encounter(Kind::Brute, -64., Rank::Elite);
    a.foes[0].hp = 13.;
    a.frame(DT, Controls::default());
    let e = &a.foes[0];
    assert_eq!((e.id, e.hp, e.rank()), (1, 13., Rank::Elite));
    assert!(e.pos.x > 0. && (18.35..25.5).contains(&e.pos.len()));
    assert_eq!((a.run.remaining, a.run.kills, a.run.cash), (0, 0, 0));
}

#[test]
fn reinforcements_arrive_beyond_the_light_even_when_crossing_two_seams() {
    let mut front = 0;
    for seed in 1..=512 {
        let mut a = Arena::new(seed * 31337);
        a.player = v(288.2, -289.);
        a.run.wave = 9;
        a.run.remaining = wave_size(9);
        let direction = V::X.turn(seed as f32 * 0.1);
        a.frame(
            DT,
            Controls {
                movement: direction,
                ..Default::default()
            },
        );
        assert_eq!(a.origin(), [12, -12]);
        assert_eq!(a.foes.len(), 1);
        let gap = a.foes[0].pos - a.player;
        assert!((18.35..31.).contains(&gap.len()));
        if gap.dot(direction) > 0. {
            front += 1;
        }
    }
    assert!(front > 256 && front < 500);
}

#[test]
fn a_stationary_player_gets_a_surround_not_a_single_column() {
    for seed in 1..=48 {
        let mut a = Arena::new(7919 * seed);
        a.run.wave = 4;
        a.run.remaining = wave_size(4);
        let mut sides = [0; 4];
        let mut previous = 0;
        for _ in 0..380 {
            a.frame(DT, Controls::default());
            if a.foes.len() > previous {
                let gap = a.foes[previous].pos - a.player;
                let q = usize::from(gap.x > 0.) + 2 * usize::from(gap.y > 0.);
                sides[q] += 1;
                assert!(gap.len() > 18.);
                previous = a.foes.len();
            }
        }
        assert!(
            sides.iter().all(|n| *n > 0),
            "seed {seed} approached from {sides:?}"
        );
    }
}

#[test]
fn lightning_holds_the_pursuit_in_place_and_pushes_new_arrivals_beyond_view() {
    let mut a = encounter(Kind::Brute, -64., Rank::Elite);
    a.run.wave = 2;
    a.run.remaining = wave_size(2) - 1;
    while a.weather.flash == 0. {
        a.weather.advance(DT);
    }
    let mut count = 1;
    for _ in 0..158 {
        let old = a.foes[0].pos;
        a.frame(DT, Controls::default());
        assert!((a.foes[0].pos - old).len() < 0.06);
        for e in &a.foes[count..] {
            assert!((e.pos - a.player).len() > 30.);
        }
        count = a.foes.len();
    }
    assert!(count >= 3);
    for _ in 0..30 {
        a.frame(DT, Controls::default());
    }
    assert!(a.foes[0].pos.x > 0.);
}

#[test]
fn an_airstrike_keeps_its_targets_until_the_last_impact() {
    let mut a = encounter(Kind::Brute, -58., Rank::Elite);
    assert!(a.call(Airstrike));
    for _ in 0..184 {
        a.frame(DT, Controls::default());
        assert!(a.foes[0].pos.x < -48.);
    }
    for _ in 0..10 {
        a.frame(DT, Controls::default());
    }
    assert!(a.foes[0].pos.x > 0.);
}

#[test]
fn running_without_firing_no_longer_solves_the_whole_wave() {
    for seed in 1..=8 {
        for path in 0..3 {
            let mut a = Arena::new(seed * 7919);
            for frame in 0..1800 {
                let movement = match path {
                    0 => V::X,
                    1 => V::X.turn(a.time * 0.35),
                    _ if frame % 360 < 210 => V::X,
                    _ => V::ZERO,
                };
                a.frame(
                    1. / 30.,
                    Controls {
                        movement,
                        ..Default::default()
                    },
                );
                assert_eq!(a.run.remaining + a.foes.len(), wave_size(1));
                if a.run.phase == Phase::Dead {
                    break;
                }
            }
            assert_eq!(a.run.phase, Phase::Dead, "seed {seed}, path {path}");
        }
    }
}
