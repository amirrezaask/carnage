#pragma once
#include "Run.h"
#include <vector>

namespace Night
{
struct Point
{
    float x = 0, y = 0;
    Point operator+(Point b) const
    {
        return {x + b.x, y + b.y};
    }
    Point operator-(Point b) const
    {
        return {x - b.x, y - b.y};
    }
    Point operator*(float s) const
    {
        return {x * s, y * s};
    }
    float dot(Point b) const
    {
        return x * b.x + y * b.y;
    }
    float length() const
    {
        return std::sqrt(dot(*this));
    }
    Point unit() const
    {
        return *this * (1 / std::max(.0001f, length()));
    }
    Point turn(float a) const
    {
        return {x * std::cos(a) - y * std::sin(a), x * std::sin(a) + y * std::cos(a)};
    }
    Point bounded(float limit) const
    {
        return {std::clamp(x, -limit, limit), std::clamp(y, -limit, limit)};
    }
};
enum class Kind
{
    Runner,
    Brute,
    Spitter,
    Leaper
};
struct Mutant
{
    Point pos;
    Kind kind;
    float hp, attack = 0, leap = 0;
    Point direction{};
    float stride = 0;
    float radius() const
    {
        return kind == Kind::Brute ? 76 : 43;
    }
};
struct Bolt
{
    Point pos, velocity;
    float time;
};
struct Impact
{
    Point pos;
    int weapon;
    Kind kind;
    Point direction;
    float age = 0;
};
struct Shell
{
    Point start, velocity;
    float age = 0;
};
struct Trace
{
    Point start, end;
    float time;
};
struct Arena
{
    static constexpr float edge = 3000;
    Run run;
    Weather weather;
    std::mt19937 rng;
    Point player{}, aim{1, 0};
    std::vector<Mutant> foes;
    std::vector<Bolt> acid;
    std::vector<Impact> stains;
    std::vector<Trace> traces;
    std::vector<Shell> shells;
    float spawnTime = 0;
    explicit Arena(unsigned seed) : weather(seed), rng(seed)
    {
    }

    void spawn()
    {
        Point p;
        do
        {
            float t = std::uniform_real_distribution<float>(-edge, edge)(rng);
            p = Point{edge, t}.turn((rng() % 4) * 1.57079633f);
        } while ((p - player).length() < 1400);
        const auto roll = rng() % 100;
        Kind type = Kind::Runner;
        if (roll < 14 && run.wave >= 2)
            type = Kind::Brute;
        else if (roll >= 14 && roll < 28 && run.wave >= 3)
            type = Kind::Spitter;
        else if (roll >= 28 && roll < 43 && run.wave >= 4)
            type = Kind::Leaper;
        foes.push_back({p, type, (type == Kind::Brute ? 245.f : 56.f) + 3 * run.wave});
        foes.back().stride = (rng() % 101) / 101.f;
        run.spawned();
    }
    void fire()
    {
        const float damage = run.shoot();
        if (!damage)
            return;
        const Gun &gun = guns[run.selected];
        if (run.selected != 4)
        {
            if (shells.size() >= 256)
                shells.erase(shells.begin());
            auto eject = aim.turn(1.43f + std::sin(float(shells.size()) * .79f) * .41f);
            shells.push_back({player + aim * 37, eject * 175});
        }
        // Preserve the firing point for every pellet. Rapid mouse turns
        // should never drag the tail of a previous round across the screen.
        constexpr float barrel[] = {35, 96, 88, 103, 103};
        const Point start = player + aim * barrel[run.selected] + Point{-aim.y, aim.x} * 6;
        for (int i = 0; i < gun.pellets; ++i)
        {
            float offset = gun.pellets == 1
                               ? std::uniform_real_distribution<float>(-gun.spread, gun.spread)(rng)
                               : gun.spread * (2.f * i / (gun.pellets - 1) - 1);
            const Point ray = aim.turn(offset);
            float distance = run.selected == 1 ? 1450 : 8500;
            Mutant *target = nullptr;
            for (Mutant &enemy : foes)
            {
                if (enemy.hp <= 0)
                    continue;
                Point gap = enemy.pos - player;
                float along = gap.dot(ray);
                if (along < 0 || along >= distance ||
                    std::abs(gap.x * ray.y - gap.y * ray.x) > enemy.radius())
                    continue;
                target = &enemy;
                distance = along;
            }
            const auto end = player + ray * distance;
            traces.push_back({start, player + ray * std::min(distance, 2650.f), .07f});
            if (!target)
                continue;
            if (run.selected == 4)
            {
                for (auto &enemy : foes)
                    if ((enemy.pos - end).length() < 370)
                        enemy.hp -= damage;
            }
            else
                target->hp -= damage;
        }
        for (const auto &e : foes)
            if (e.hp <= 0)
            {
                if (stains.size() >= 512)
                    stains.erase(stains.begin());
                stains.push_back({e.pos, run.selected, e.kind, aim});
                run.killed();
            }
        std::erase_if(foes, [](const auto &e) { return e.hp <= 0; });
        if (run.phase == Phase::Shop)
            acid.clear();
    }
    void advance(float dt, Point move, Point facing, bool firing)
    {
        weather.tick(dt);
        for (auto &stain : stains)
            stain.age = std::min(5.f, stain.age + dt);
        for (auto &shell : shells)
            shell.age = std::min(1.f, shell.age + dt);
        std::erase_if(traces, [dt](Trace &t) { return (t.time -= dt) <= 0; });
        if (run.phase != Phase::Combat)
            return;
        run.tick(dt);
        player = (player + move.unit() * (dt * 560)).bounded(edge - 80);
        if (facing.length() > .001f)
            aim = facing.unit();
        if (run.remaining && run.alive < 240 && (spawnTime -= dt) <= 0)
        {
            spawn();
            spawnTime = std::max(.025f, .38f / run.wave);
        }
        if (firing)
            fire();
        for (auto &e : foes)
        {
            const Point previous = e.pos;
            Point gap = player - e.pos;
            float distance = gap.length();
            e.attack -= dt;
            const bool ranged = e.kind == Kind::Spitter;
            if (ranged && distance < 1150 && e.attack <= 0)
            {
                acid.push_back({e.pos, gap.unit() * 620, 2.6f});
                e.attack = 2;
            }
            if (e.kind == Kind::Leaper && distance < 700 && e.attack <= 0)
            {
                e.direction = gap.unit();
                e.attack = 2.6f;
                e.leap = .86f;
            }
            if (e.leap > 0)
            {
                e.leap -= dt;
                if (e.leap < .46f)
                    e.pos = (e.pos + e.direction * (dt * 1400)).bounded(edge);
            }
            else if (distance > (ranged ? 850.f : e.radius()))
                e.pos = e.pos + gap.unit() * (dt * (e.kind == Kind::Brute ? 165 : 305));
            const float length = e.kind == Kind::Brute ? 215.f : 175.f;
            e.stride = std::fmod(e.stride + (e.pos - previous).length() / length, 1.f);
            if (distance < e.radius() + 36)
                run.hit(e.kind == Kind::Brute ? 28 : 11);
        }
        for (size_t i = 0; i < foes.size(); ++i)
            for (size_t j = 0; j < i; ++j)
            {
                auto &a = foes[i];
                auto &b = foes[j];
                Point gap = a.pos - b.pos;
                float spacing = a.radius() + b.radius();
                if (gap.dot(gap) >= spacing * spacing)
                    continue;
                Point push = gap.unit() * ((spacing - gap.length()) * .5f);
                a.pos = (a.pos + push).bounded(edge);
                b.pos = (b.pos - push).bounded(edge);
            }
        std::erase_if(acid, [&](Bolt &b) {
            b.pos = b.pos + b.velocity * dt;
            if ((player - b.pos).length() < 55)
            {
                run.hit(15);
                return true;
            }
            return (b.time -= dt) <= 0;
        });
    }
};
} // namespace Night
