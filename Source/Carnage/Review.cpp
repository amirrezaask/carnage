#include "StormMode.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/PlatformTime.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"
#include "InputKeyEventArgs.h"
#include "InputCoreTypes.h"
#if WITH_EDITOR
#include "ShaderCompiler.h"
#endif

// Opt-in standalone rendering check. Never entered in normal play.
void AStormMode::Review()
{
#if !UE_BUILD_SHIPPING
#if WITH_EDITOR
    // First-run material compilation can otherwise leave gray placeholders
    // in the captures and contaminate the timing window.
    if ((ReviewFrame == 8 || ReviewFrame == 120) && GShaderCompilingManager)
        GShaderCompilingManager->FinishAllCompilation();
#endif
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
        Field.run.protection = 0;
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
    {
        bReadyScreen = false;
        ResetRun();
        Stage(240);
        Field.run.wave = 25;
        Field.run.alive = int(Field.foes.size());
        Field.run.remaining = 254 - Field.run.alive;
        Field.run.level[3] = 3;
        Field.run.rounds[3] = Night::guns[3].capacity;
        Field.run.selected = 3;
    }
    if (ReviewFrame == 590)
        ReviewStart = FPlatformTime::Seconds();
    if (ReviewFrame >= 590 && ReviewFrame <= 770 && ReviewFrame % 20 == 10)
    {
        auto *PC = GetWorld()->GetFirstPlayerController();
        int32 W = 0, H = 0, Inside = 0;
        PC->GetViewportSize(W, H);
        for (const auto &E : Field.foes)
        {
            FVector2D Pixel;
            if (PC->ProjectWorldLocationToScreen(FVector(E.pos.x, E.pos.y, 70), Pixel) && Pixel.X >= 0 &&
                Pixel.X < W && Pixel.Y >= 0 && Pixel.Y < H)
                ++Inside;
        }
        ReviewMinimum = FMath::Min(ReviewMinimum, Inside);
        if (ReviewFrame == 770)
        {
            const double Elapsed = FPlatformTime::Seconds() - ReviewStart;
            UE_LOG(LogTemp, Display,
                   TEXT("Carnage combat review: %dx%d, min %d onscreen centers, %d kills, hp %d, %.1f FPS "
                        "over %.2fs"),
                   W, H, ReviewMinimum, Field.run.kills, Field.run.hp, 180. / Elapsed, Elapsed);
        }
    }
    if (ReviewFrame == 569)
        Snapshot(TEXT("Swarm"));
    if (ReviewFrame >= 775 && ReviewFrame < 1175)
    {
        bReadyScreen = true;
        InspectIndex = (ReviewFrame - 775) / 40;
        if ((ReviewFrame - 775) % 40 == 36)
            Snapshot(*FString::Printf(TEXT("Inspect%02d"), InspectIndex));
    }
    if (ReviewFrame == 1175)
    {
        bReview = false;
        InputFrame = 1;
    }
#endif
}

// Feed synthetic events to Unreal's local player. The game then reads them
// through the same key-state queries used during interactive play.
void AStormMode::CheckInput(APlayerController *PC)
{
#if !UE_BUILD_SHIPPING
    const int Frame = InputFrame++;
    auto Stroke = [Frame, PC](int Start, FKey Key, int Duration = 2) {
        if (Frame == Start || Frame == Start + Duration)
        {
            const bool Down = Frame == Start;
            PC->InputKey(
                FInputKeyEventArgs::CreateSimulated(Key, Down ? IE_Pressed : IE_Released, Down ? 1.f : 0.f));
        }
    };
    auto Verify = [this, Frame](int When, bool Pass, const TCHAR *Operation) {
        if (Frame == When && !Pass)
        {
            UE_LOG(LogTemp, Error, TEXT("Carnage input check failed at %d: %s"), Frame, Operation);
            ++InputFailures;
        }
    };
    Stroke(2, EKeys::Left);
    Verify(6, InspectIndex == 8, TEXT("browse models"));
    Stroke(7, EKeys::C);
    Verify(11, InspectIndex == -1 && bReadyScreen, TEXT("return from inspector"));
    Stroke(12, EKeys::L);
    Stroke(12, EKeys::M);
    Verify(16, !bLightning && !MusicOn, TEXT("options"));
    Stroke(17, EKeys::Enter);
    Verify(21, !bReadyScreen && Field.run.wave == 1 && Field.run.rounds[0] == 15, TEXT("start"));
    Stroke(22, EKeys::W, 9);
    Stroke(22, EKeys::MouseScrollUp);
    if (Frame == 33)
        UE_LOG(LogTemp, Display, TEXT("Carnage movement at (%.1f, %.1f), zoom %.1f"), Field.player.x,
               Field.player.y, Zoom);
    Verify(33, Field.player.x > 1830 && Field.player.y > 1830, TEXT("move up"));
    Verify(33, Zoom < 3150, TEXT("zoom in"));
    Verify(33, Field.run.rounds[0] == 15, TEXT("manual fire only"));
    Stroke(34, EKeys::LeftMouseButton, 6);
    Verify(42, Field.run.rounds[0] == 14, TEXT("mouse fire"));
    Stroke(43, EKeys::R);
    Verify(47, Field.run.reload > 0, TEXT("reload"));
    Stroke(48, EKeys::P);
    Verify(52, bSuspended, TEXT("pause"));
    Stroke(53, EKeys::P);
    Verify(57, !bSuspended, TEXT("resume"));
    if (Frame == 58)
    {
        Field.foes.clear();
        Field.run.alive = Field.run.remaining = 0;
        Field.run.phase = Night::Phase::Shop;
        Field.run.cash = 400;
    }
    Stroke(60, EKeys::Two);
    Stroke(65, EKeys::Enter);
    Verify(69, Field.run.level[1] == 1 && Field.run.cash == 220, TEXT("buy shotgun"));
    Stroke(70, EKeys::Enter);
    Verify(74, Field.run.level[1] == 2 && Field.run.cash == 95, TEXT("upgrade"));
    Stroke(75, EKeys::SpaceBar);
    Verify(79, Field.run.wave == 2 && Field.run.selected == 1, TEXT("next wave"));
    if (Frame == 80)
    {
        Field.run.protection = 0;
        Field.run.hit(100);
    }
    Verify(81, Field.run.phase == Night::Phase::Dead, TEXT("defeat"));
    Stroke(82, EKeys::Enter);
    Verify(86, Field.run.wave == 1 && Field.run.hp == 100 && Field.run.cash == 0, TEXT("restart"));
    if (Frame == 90)
    {
        UE_LOG(LogTemp, Display, TEXT("Carnage player input review: %d failures"), InputFailures);
        FPlatformMisc::RequestExit(false);
    }
#endif
}
