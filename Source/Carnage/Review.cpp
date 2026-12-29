#include "StormMode.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/PlatformTime.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

// Opt-in standalone rendering check. Never entered in normal play.
void AStormMode::Review()
{
#if !UE_BUILD_SHIPPING
    ++ReviewFrame;
    auto Snapshot = [](const TCHAR *Name) {
        const auto Path =
            FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("Screenshots"), FString(Name) + TEXT(".png"));
        FScreenshotRequest::RequestScreenshot(Path, false, false);
    };
    if (ReviewFrame == 90)
        Snapshot(TEXT("Start"));
    if (ReviewFrame == 110)
    {
        bReadyScreen = false;
        ResetRun();
        Stage(42);
        Field.run.level[2] = 3;
        Field.run.rounds[2] = 32;
        Field.run.wave = 4;
        Field.run.remaining = 0;
        Field.run.alive = int(Field.foes.size());
        for (auto &E : Field.foes)
            E.hp = 46;
        for (int I = 0; I < 16; ++I)
        {
            const auto Gap = Night::Point{float(413 + I * 28), 0}.turn(I * 1.52f);
            Field.stains.push_back({Field.player + Gap, I % 5, Night::Kind(I % 4), Gap.unit()});
        }
    }
    if (ReviewFrame == 143)
        Snapshot(TEXT("Combat"));
    if (ReviewFrame == 175)
    {
        Field.foes.clear();
        Field.acid.clear();
        Field.run.alive = 0;
        Field.run.phase = Night::Phase::Shop;
        Field.run.cash = 480;
        Highlight = 1;
    }
    if (ReviewFrame == 226)
        Snapshot(TEXT("Armory"));
    if (ReviewFrame == 242)
    {
        Field.run.purchase(1);
        Field.run.next();
        Field.run.hit(100);
    }
    if (ReviewFrame == 265)
        Snapshot(TEXT("Defeat"));
    if (ReviewFrame == 290)
    {
        ResetRun();
        bReadyScreen = true;
        Stage(200);
    }
    if (ReviewFrame == 350)
        ReviewStart = FPlatformTime::Seconds();
    if (ReviewFrame == 530)
    {
        double Elapsed = FPlatformTime::Seconds() - ReviewStart;
        UE_LOG(LogTemp, Display,
               TEXT("Carnage crowd review: %d actors, %.1f frames per second over %.2f seconds"),
               int(Field.foes.size()), 180. / Elapsed, Elapsed);
        Snapshot(TEXT("Crowd"));
    }
    if (ReviewFrame == 560)
        FPlatformMisc::RequestExit(false);
#endif
}
