#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <random>

namespace Night
{
struct Gun
{
    const char *name;
    int price, capacity;
    float interval, damage, spread;
    int pellets;
    float damageAt(int level) const
    {
        return damage * (1 + .35f * (std::max(1, level) - 1));
    }
};

inline constexpr Gun guns[] = {{"Pistol", 0, 15, .24f, 36, 0, 1},
                               {"Pump shotgun", 180, 8, .70f, 32, .32f, 9},
                               {"Assault rifle", 340, 32, .09f, 30, .018f, 1},
                               {"Minigun", 800, 140, .043f, 24, .075f, 1},
                               {"Rocket launcher", 1200, 5, .82f, 200, 0, 1}};

enum class Phase
{
    Combat,
    Shop,
    Dead
};
struct Run
{
    Phase phase = Phase::Combat;
    int wave = 1, remaining = 14, alive = 0, cash = 0, kills = 0, hp = 100;
    int selected = 0;
    std::array<int, 5> level{1}, rounds{15};
    float cooldown = 0, reload = 0, protection = 0;

    int price(int i) const
    {
        return level[i] ? (80 + guns[i].price / 4) * level[i] : guns[i].price;
    }
    bool purchase(int i)
    {
        if (phase != Phase::Shop || i < 0 || i >= 5 || level[i] >= 5 || cash < price(i))
            return false;
        cash -= price(i);
        ++level[i];
        rounds[i] = guns[i].capacity;
        selected = i;
        return true;
    }
    void equip(int i)
    {
        if (i >= 0 && i < 5 && level[i] && selected != i)
        {
            selected = i;
            reload = 0;
        }
    }
    void next()
    {
        if (phase != Phase::Shop)
            return;
        phase = Phase::Combat;
        remaining = 14 + 10 * (++wave - 1);
        hp = std::min(hp + 30, 100);
        for (int i = 0; i < 5; ++i)
            if (level[i])
                rounds[i] = guns[i].capacity;
        cooldown = reload = 0;
    }
    void spawned()
    {
        --remaining;
        ++alive;
    }
    void killed()
    {
        ++kills;
        cash += 15;
        if (--alive == 0 && !remaining && phase == Phase::Combat)
            phase = Phase::Shop;
    }
    void hit(int amount)
    {
        if (phase != Phase::Combat || protection > 0)
            return;
        hp = std::max(0, hp - amount);
        protection = .43f;
        if (!hp)
            phase = Phase::Dead;
    }
    void tick(float dt)
    {
        cooldown -= dt;
        protection -= dt;
        if (reload > 0 && (reload -= dt) <= 0)
            rounds[selected] = guns[selected].capacity;
    }
    void load()
    {
        if (reload <= 0 && rounds[selected] < guns[selected].capacity)
            reload = selected == 3 ? 2.4f : 1.15f;
    }
    float shoot()
    {
        if (phase != Phase::Combat || cooldown > 0 || reload > 0)
            return 0;
        if (!rounds[selected])
        {
            load();
            return 0;
        }
        --rounds[selected];
        cooldown = guns[selected].interval;
        return guns[selected].damageAt(level[selected]);
    }
};

enum class Sky
{
    Mist,
    Drizzle,
    Downpour,
    Thunder
};
struct Weather
{
    std::mt19937 rng;
    Sky sky = Sky::Downpour;
    float rain = .78f, fog = .023f, flash = 0, wind = 0, change = 14, strike = 4;
    explicit Weather(unsigned seed) : rng(seed)
    {
    }
    float between(float a, float b)
    {
        return std::uniform_real_distribution<float>(a, b)(rng);
    }
    void tick(float dt)
    {
        if ((change -= dt) <= 0)
        {
            sky = Sky((static_cast<int>(sky) + 1 + rng() % 3) % 4);
            change = between(12, 38);
            wind = between(-.5f, .5f);
            strike = between(1, 4);
        }
        constexpr float depth[] = {0, .23f, .78f, 1};
        constexpr float density[] = {.06f, .038f, .023f, .032f};
        const auto i = static_cast<int>(sky);
        const float blend = 1 - std::exp(-dt * .55f);
        rain += (depth[i] - rain) * blend;
        fog += (density[i] - fog) * blend;
        flash *= std::exp(-dt * 9);
        if (sky == Sky::Thunder && (strike -= dt) <= 0)
        {
            flash = 1;
            strike = between(5, 11);
        }
    }
};
} // namespace Night
