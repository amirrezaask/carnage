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
        assert_eq!(r.remaining, 20 + 14 * (n - 1));
        for _ in 0..r.remaining {
            r.reward();
        }
        r.phase = Phase::Shop;
        assert!(r.shoot().is_none());
        assert!(!r.purchase(6));
        if n == 1 {
            assert_eq!(r.cash, 200);
            assert!(!r.purchase(2));
            assert!(r.purchase(1));
            assert_eq!(r.cash, 20);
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
    let mut seen = [false; 8];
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
