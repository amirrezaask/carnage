#include "Arena.h"
#include <cassert>
#include <iostream>
using namespace Night;
int main()
{
    Arena field(7);
    for (int i = 0; i < 600; ++i)
        field.advance(.016f, {1, -1}, {1, 0}, false);
    assert(field.player.x == 2920 && field.player.y == -2920);
    assert(field.run.rounds[0] == 15);
    for (int i = 0; i < 1200; ++i)
        field.advance(.016f, {}, {1, 0}, false);
    assert(field.run.phase == Phase::Dead);
    Arena test(1);
    test.run.remaining = 0;
    test.run.alive = 2;
    test.foes = {{{200, 0}, Kind::Runner, 30}, {{100, 0}, Kind::Runner, 30}};
    test.fire();
    assert(test.foes.size() == 1 && test.foes[0].pos.x == 200);
    assert(test.traces.size() == 1 && test.traces.front().end.x == 100);
    test.advance(.01f, {1, 0}, {0, 1}, false);
    assert(test.traces.front().start.x == 35 && test.traces.front().start.y == 6);
    test.advance(.25f, {}, {1, 0}, true);
    assert(test.run.phase == Phase::Shop && test.stains.size() == 2);
    test.run.cash = 1200;
    assert(test.run.purchase(4));
    test.run.next();
    test.run.remaining = 0;
    test.run.alive = 3;
    test.foes = {
        {{500, 0}, Kind::Runner, 100}, {{500, 250}, Kind::Runner, 100}, {{500, 500}, Kind::Runner, 100}};
    test.fire();
    assert(test.run.kills == 4 && test.foes.size() == 1);
    Arena stress(12);
    stress.run.wave = 25;
    stress.run.remaining = 240;
    while (stress.run.remaining)
        stress.spawn();
    for (int i = 0; i < 400; ++i)
        stress.advance(.016f, {}, {1, 0}, false);
    assert(stress.foes.size() == 240 && stress.run.alive == 240);
    for (auto e : stress.foes)
        assert(std::abs(e.pos.x) <= 3000 && std::abs(e.pos.y) <= 3000);
    std::cout << "Movement, death, targeting, shop, splash and 240-enemy simulation passed\n";
}
