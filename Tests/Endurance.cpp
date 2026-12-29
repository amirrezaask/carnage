#include "Arena.h"
#include <cassert>
#include <iostream>

int main()
{
    using namespace Night;
    int cleared = 0, deepest = 0;
    for (int seed = 0; seed < 8; ++seed)
    {
        Arena arena(seed);
        arena.player = {1800, 1800};
        auto &run = arena.run;
        for (int tick = 0; tick < 60 * 360 && run.wave <= 10; ++tick)
        {
            if (run.phase == Phase::Dead)
                break;
            if (run.phase == Phase::Shop)
            {
                assert(arena.acid.empty() && arena.foes.empty() && !run.remaining);
                if (run.wave == 1)
                    assert(run.purchase(1));
                if (!run.level[2])
                    run.purchase(2);
                if (!run.level[3] && run.cash >= 800)
                    run.purchase(3);
                if (run.level[3])
                    run.purchase(3);
                run.next();
            }
            Point aim{};
            float nearest = 1550;
            for (const auto &e : arena.foes)
            {
                const auto gap = e.pos - arena.player;
                if (gap.length() < nearest)
                {
                    aim = gap;
                    nearest = gap.length();
                }
                assert(e.stride >= 0 && e.stride < 1 && std::isfinite(e.pos.x + e.pos.y));
            }
            auto move = Point{1420, 0}.turn(tick / 60.f * .34f) - arena.player;
            arena.advance(1.f / 60, move, aim, nearest < 1550);
            assert(run.alive == int(arena.foes.size()) && run.remaining >= 0);
            assert(run.cash >= 0 && run.hp >= 0 && run.rounds[run.selected] >= 0);
            assert(arena.stains.size() <= 512 && arena.shells.size() <= 256);
        }
        if (run.wave == 11)
        {
            ++cleared;
            assert(run.kills == 590);
            assert(arena.stains.size() == 512 && arena.shells.size() == 256);
        }
        deepest = std::max(deepest, run.wave);
    }
    assert(deepest == 11);
    std::cout << "Automated combat: " << cleared << "/8 seeds finished ten waves with bounded effects\n";
}
