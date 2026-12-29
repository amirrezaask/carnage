#include "Arena.h"
#include <cassert>
#include <iostream>
int main()
{
    using namespace Night;
    Run run;
    assert(!run.purchase(0));
    for (const auto &gun : guns)
    {
        assert(gun.damageAt(0) == gun.damageAt(1));
        for (int level = 1; level < 5; ++level)
            assert(gun.damageAt(level + 1) > gun.damageAt(level));
    }
    assert(run.shoot() == 36 && !run.shoot());
    for (int i = 1; i < 15; ++i)
    {
        run.tick(.25f);
        assert(run.shoot());
    }
    run.tick(.25f);
    assert(!run.shoot() && run.reload > 0);
    run.tick(2);
    assert(run.rounds[0] == 15);
    for (int w = 1; w <= 25; ++w)
    {
        assert(run.remaining == 14 + 10 * (w - 1));
        while (run.remaining)
            run.spawned();
        while (run.alive)
            run.killed();
        assert(run.phase == Phase::Shop && !run.shoot());
        if (w == 1)
        {
            assert(!run.purchase(2));
            assert(run.purchase(1));
            assert(run.cash == 30);
        }
        for (int i = 0; i < 5; ++i)
            while (run.purchase(i))
                assert(run.cash >= 0);
        run.next();
    }
    for (int i : run.level)
        assert(i == 5);
    run.hit(60);
    run.hit(60);
    assert(run.hp == 40);
    run.tick(1);
    run.hit(60);
    run.next();
    assert(run.phase == Phase::Dead);
    Weather sky(42);
    int seen = 0, flashes = 0;
    for (int frame = 0; frame < 60 * 3600; ++frame)
    {
        sky.tick(1.f / 60);
        seen |= 1 << int(sky.sky);
        flashes += sky.flash == 1;
        assert(sky.rain >= 0 && sky.rain <= 1 && sky.fog > 0 && sky.fog < .07f);
    }
    assert(seen == 15 && flashes > 0);
    std::cout << "25 waves, five weapons, one simulated hour, four weather states, " << flashes
              << " lightning events passed\n";
}
