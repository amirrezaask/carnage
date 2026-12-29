#include "StormMode.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/Canvas.h"
#include "CanvasItem.h"
#include "CanvasTypes.h"
#include "Engine/Font.h"
#include "Fonts/SlateFontInfo.h"
#include "Components/AudioComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWave.h"
#include "Engine/DirectionalLight.h"
#include "Engine/Engine.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/PointLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Materials/MaterialInterface.h"

namespace
{
enum EPart
{
    Deck,
    Turbine,
    Drain,
    Zone,
    WorkLight,
    DepotCrate,
    Pipe,
    Soldier,
    Runner,
    Brute,
    Spitter,
    Leaper,
    Sidearm,
    PumpGun,
    Carbine,
    Rotary,
    Launcher,
    Pool,
    Ichor,
    FlashMesh,
    Tracer,
    ShellCase,
    Jaw,
    Foreleg,
    Bile,
    Blood,
    Brass,
    StrideStart,
    PartCount = StrideStart + 5 * 12
};
constexpr const TCHAR *Names[] = {
    TEXT("Deck"),    TEXT("Turbine"),  TEXT("Drain"),   TEXT("Zone"),   TEXT("WorkLight"), TEXT("DepotCrate"),
    TEXT("Pipe"),    TEXT("Operator"), TEXT("Runner"),  TEXT("Brute"),  TEXT("Spitter"),   TEXT("Leaper"),
    TEXT("Sidearm"), TEXT("PumpGun"),  TEXT("Carbine"), TEXT("Rotary"), TEXT("Launcher"),  TEXT("Pool"),
    TEXT("Ichor"),   TEXT("Muzzle"),   TEXT("Spark"),   TEXT("Case"),   TEXT("Jaw"),       TEXT("Foreleg")};
static_assert(UE_ARRAY_COUNT(Names) == Bile);
// Stride atlases start with the operator, followed by all four mutant rigs.
constexpr int Stride(int Body, int Frame)
{
    return StrideStart + (Body - Soldier) * 12 + Frame;
}
static_assert(Stride(Soldier, 0) == StrideStart);
static_assert(Stride(Runner, 0) == StrideStart + 12);
static_assert(Stride(Leaper, 11) == PartCount - 1);
const FRotator Angle(-50, 45, 0);
FVector At(Night::Point P, float Z)
{
    return FVector(P.x, P.y, Z);
}
APointLight *Lamp(UWorld *World, FVector P, FLinearColor Color, float Power, float Range)
{
    auto *Light = World->SpawnActor<APointLight>(P, FRotator::ZeroRotator);
    auto *C = CastChecked<UPointLightComponent>(Light->GetLightComponent());
    C->SetMobility(EComponentMobility::Movable);
    C->SetCastShadows(false);
    C->SetLightColor(Color);
    C->SetAttenuationRadius(Range);
    C->SetIntensity(Power);
    return Light;
}
} // namespace

AStormMode::AStormMode()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.bStartWithTickEnabled = true;
    DefaultPawnClass = nullptr;
    HUDClass = AStormHUD::StaticClass();
}
void AStormMode::ResetRun()
{
    Field = Night::Arena(bReview ? 819 : FPlatformTime::Cycles());
    Field.player = {1800, 1800};
    Field.aim = {.95f, -.3f};
    Highlight = 1;
    bWalking = false;
    FootCycle = 0;
}
void AStormMode::BeginPlay()
{
    Super::BeginPlay();
#if !UE_BUILD_SHIPPING
    bReview = FParse::Param(FCommandLine::Get(), TEXT("CarnageReview"));
#endif
    ResetRun();
    Stage(FParse::Param(FCommandLine::Get(), TEXT("CarnageCrowd")) ? 200 : 42);
    auto *World = GetWorld();
    View = World->SpawnActor<ACameraActor>(At(Field.player, 80) - Angle.Vector() * 4600, Angle);
    auto *Camera = View->GetCameraComponent();
    Camera->SetProjectionMode(ECameraProjectionMode::Orthographic);
    Camera->SetOrthoWidth(Zoom);
    Camera->bConstrainAspectRatio = false;
    Camera->bOverrideAspectRatioAxisConstraint = true;
    Camera->SetAspectRatioAxisConstraint(AspectRatio_MaintainXFOV);
    auto *PC = World->GetFirstPlayerController();
    if (PC)
    {
        PC->bAutoManageActiveCameraTarget = false;
        PC->SetViewTarget(View);
        PC->bShowMouseCursor = true;
        PC->DefaultMouseCursor = EMouseCursor::Crosshairs;
        PC->SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false));
    }
    auto Sound = [](const TCHAR *Name) {
        const FString Path = FString::Printf(TEXT("/Game/Carnage/Audio/%s.%s"), Name, Name);
        return LoadObject<USoundWave>(nullptr, *Path, nullptr, LOAD_NoWarn);
    };
    for (const TCHAR *Name : {TEXT("shot"), TEXT("pump"), TEXT("thump"), TEXT("hit"), TEXT("snarl")})
        Effects.Add(Sound(Name));
    if (auto *Rain = Sound(TEXT("storm")))
        RainLoop = UGameplayStatics::SpawnSound2D(this, Rain, .38f);
    if (auto *Track = Sound(TEXT("pulse")))
        Music = UGameplayStatics::SpawnSound2D(this, Track, .32f);
    BuildYard();
    DrawWorld();
}
void AStormMode::BuildYard()
{
    auto *World = GetWorld();
    Moon = World->SpawnActor<ADirectionalLight>(FVector(0, 0, 1800), FRotator(-47, 132, 0));
    auto *Key = CastChecked<UDirectionalLightComponent>(Moon->GetLightComponent());
    Key->SetMobility(EComponentMobility::Movable);
    Key->SetLightColor(FLinearColor(.46f, .68f, 1));
    Key->SetIntensity(2.4f);
    Key->SetCastShadows(true);
    Key->SetDynamicShadowCascades(2);
    Key->SetDynamicShadowDistanceMovableLight(8600);
    Key->SetShadowBias(.35f);
    Key->SetLightSourceAngle(1.05f);
    auto *Bounce = World->SpawnActor<ADirectionalLight>(FVector(0, 0, 1750), FRotator(-27, 24, 0));
    Bounce->GetLightComponent()->SetMobility(EComponentMobility::Movable);
    Bounce->GetLightComponent()->SetCastShadows(false);
    Bounce->GetLightComponent()->SetLightColor(FLinearColor(.67f, .8f, 1));
    Bounce->GetLightComponent()->SetIntensity(.62f);
    Mist = World->SpawnActor<AExponentialHeightFog>();
    Mist->GetComponent()->SetMobility(EComponentMobility::Movable);
    Mist->GetComponent()->SetFogInscatteringColor(FLinearColor(.027f, .045f, .062f));
    Mist->GetComponent()->SetFogMaxOpacity(.48f);
    Gunlight = Lamp(World, FVector(0, 0, 150), FLinearColor(1, .37f, .06f), 0, 520);
    SuitLight = Lamp(World, At(Field.player, 303), {.67f, .83f, 1}, 2850, 488);
    auto *Host = World->SpawnActor<AActor>();
    auto *Root = NewObject<USceneComponent>(Host);
    Host->SetRootComponent(Root);
    Root->RegisterComponent();
    auto *Box = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
    auto *Ball = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    auto Finish = [](const TCHAR *Name) {
        const auto Path = FString::Printf(TEXT("/Game/Carnage/Models/SurfaceFX/M_%s.M_%s"), Name, Name);
        return LoadObject<UMaterialInterface>(nullptr, *Path);
    };
    auto *Vents = NewObject<UInstancedStaticMeshComponent>(Host);
    Vents->SetupAttachment(Root);
    Vents->SetMobility(EComponentMobility::Movable);
    Vents->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Vents->SetCanEverAffectNavigation(false);
    Vents->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane")));
    Vents->SetMaterial(0, Finish(TEXT("Vent")));
    Vents->SetCastShadow(false);
    Vents->RegisterComponent();
    const auto Billboard =
        FRotationMatrix::MakeFromXZ(Angle.RotateVector({0, 1, 0}), -Angle.Vector()).Rotator();
    Poses.SetNum(PartCount);
    for (int32 I = 0; I < PartCount; ++I)
    {
        auto *M = NewObject<UInstancedStaticMeshComponent>(Host);
        M->SetupAttachment(Root);
        M->SetMobility(EComponentMobility::Movable);
        M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        M->SetCanEverAffectNavigation(false);
        if (I >= StrideStart)
        {
            const int Species = Soldier + (I - StrideStart) / 12;
            const int Frame = (I - StrideStart) % 12;
            const FString Path =
                FString::Printf(TEXT("/Game/Carnage/Models/%sMotion/SM_%s_Stride%02d.SM_%s_Stride%02d"),
                                Names[Species], Names[Species], Frame, Names[Species], Frame);
            auto *Mesh = LoadObject<UStaticMesh>(nullptr, *Path);
            M->SetStaticMesh(Mesh ? Mesh : Meshes[Species]->GetStaticMesh().Get());
        }
        else if (I < Bile)
        {
            const FString Path =
                FString::Printf(TEXT("/Game/Carnage/Models/%s/SM_%s.SM_%s"), Names[I], Names[I], Names[I]);
            auto *Mesh = LoadObject<UStaticMesh>(nullptr, *Path);
            M->SetStaticMesh(Mesh);
        }
        else
            M->SetStaticMesh(I == Brass ? Box : Ball);
        if (I == Zone)
        {
            for (int32 Slot = 0; Slot < M->GetNumMaterials(); ++Slot)
            {
                const bool Stencil = M->GetMaterial(Slot)->GetName().Contains(TEXT("Stencil"));
                M->SetMaterial(Slot, Finish(Stencil ? TEXT("Stencil") : TEXT("Stripe")));
            }
        }
        else if (I == Pool || I == Blood)
            M->SetMaterial(0, Finish(TEXT("Blood")));
        else if (I == Ichor || I == Bile)
            M->SetMaterial(0, Finish(TEXT("Ichor")));
        else if (I == Brass)
            M->SetMaterial(0, Meshes[Tracer]->GetMaterial(0));
        M->SetCastShadow(I != Blood && I != Brass && I != Zone && I != Drain && I != Deck && I != Tracer &&
                         I != FlashMesh && I != Pool && I != Ichor && I != ShellCase);
        M->RegisterComponent();
        // Distance-based streaming underestimates detail in our ortho view.
        if (I < Bile || I >= StrideStart)
            M->SetTextureForceResidentFlag(true);
        Meshes.Add(M);
    }
    auto Place = [&](int Id, FVector Center, float Yaw = 0, float Scale = 1, float Pitch = 0) {
        Meshes[Id]->AddInstance(FTransform(FRotator(Pitch, Yaw, 0), Center, FVector(Scale)));
    };
    for (int X = -8; X < 8; ++X)
        for (int Y = -8; Y < 8; ++Y)
            Place(Deck, {400. * X + 200, 400. * Y + 200, 0}, 90 * ((X * 13 + Y * 7) % 4));
    for (int X = -2; X <= 2; ++X)
        for (int Y = -8; Y < 8; ++Y)
            Place(Drain, {400. * Y + 200, 1200. * X + 50, 0}, 90);
    for (int X = -1; X <= 1; ++X)
        for (int Y = -1; Y <= 1; ++Y)
        {
            Place(Zone, {X * 1800. - 387, Y * 1800. + 317, 1}, 90, .84f);
            Lamp(World, {X * 1800., Y * 1800., 595}, {.49f, .69f, 1}, 8350, 1580);
        }
    for (int Side = 0; Side < 4; ++Side)
    {
        FRotator R(0, Side * 90, 0);
        for (int I = -5; I < 5; ++I)
        {
            double Y = 600. * I + 300;
            // The camera is fixed. Cut the near walls down to rail height so
            // the player never disappears behind a turbine while retreating.
            if (Side >= 2)
            {
                Meshes[Turbine]->AddInstance(
                    FTransform(R, R.RotateVector({3130, Y, 0}), FVector(1, 1, .115)));
                Place(Pipe, R.RotateVector({3050, Y - 300, 58}), R.Yaw + 90, 4.f, -90);
                Lamp(World, R.RotateVector({3010, Y - 275, 84}), {1, .29f, .07f}, 3800, 655);
                continue;
            }
            Place(Turbine, R.RotateVector({3130, Y, 0}), R.Yaw);
            // Run the return pipes behind the fan housings, leaving their
            // blades and warning cages visible from the fixed camera.
            Place(Pipe, R.RotateVector({3290, Y - 300, 598}), R.Yaw + 90, 7.f, -90);
            Place(Pipe, R.RotateVector({3420, Y - 300, 450}), R.Yaw + 90, 7.f, -90);
            Place(Pipe, R.RotateVector({3520, Y - 300, 285}), R.Yaw + 90, 7.f, -90);
            Lamp(World, R.RotateVector({2970, Y - 275, 256}), {1, .32f, .065f}, 12700, 990);
            Vents->AddInstance(FTransform(Billboard, R.RotateVector({2795, Y, 112}), FVector(6.9, 3.2, 1)));
            Vents->AddInstance(
                FTransform(Billboard, R.RotateVector({2890, Y - 163, 191}), FVector(5.8, 3.35, 1)));
            if (I % 2 == 0)
            {
                Place(DepotCrate, R.RotateVector({2990, Y, 0}), R.Yaw, 1.43f);
                Place(WorkLight, R.RotateVector({2990, Y, 44}), R.Yaw + 90, 1.5f);
            }
        }
    }
}

void AStormMode::Stage(int Count)
{
    // Attract screen uses the combat meshes, with no simulation or damage.
    FRandomStream Random(713);
    Field.aim = {.38f, -.93f};
    Field.run.selected = 2;
    for (int I = 0; I < Count * 30 && int(Field.foes.size()) < Count; ++I)
    {
        const float A = Random.FRandRange(-PI, PI);
        const float R = Random.FRandRange(Count > 100 ? 350 : 650, 1500);
        const auto Point = Night::Point{R, 0}.turn(A);
        if (FMath::Abs(Point.y + Point.x) > 1450 || FMath::Max(Point.x, Point.y) > 1020)
            continue;
        if (Count < 100 && Point.x < -225 && Point.y < -140)
            continue;
        const auto Position = Field.player + Point;
        const auto Type = Random.FRand() < .64f ? Night::Kind::Runner : Night::Kind(Random.RandRange(1, 3));
        Night::Mutant Unit{Position, Type, 100};
        bool Clear = true;
        for (const auto &Existing : Field.foes)
            if ((Existing.pos - Position).length() < (Count > 100 ? 75 : 124))
            {
                Clear = false;
                break;
            }
        if (!Clear)
            continue;
        Unit.stride = Random.FRand();
        Field.foes.push_back(Unit);
    }
    UE_LOG(LogTemp, Display, TEXT("Carnage stage: %d creatures"), int(Field.foes.size()));
}

void AStormMode::HandleShop(APlayerController *PC)
{
    auto &Run = Field.run;
    bool Buy = PC->WasInputKeyJustPressed(EKeys::Enter);
    bool Next = PC->WasInputKeyJustPressed(EKeys::SpaceBar);
    float X = 0, Y = 0;
    if (PC->WasInputKeyJustPressed(EKeys::LeftMouseButton) && PC->GetMousePosition(X, Y))
    {
        int32 W = 0, H = 0;
        PC->GetViewportSize(W, H);
        const float S = FMath::Max(.01f, FMath::Min(W / 1280.f, H / 720.f));
        const float U = (X - W * .5f) / S + 355;
        const float V = (Y - H * .5f) / S + 123;
        const int Row = FMath::FloorToInt((V - 79) / 62);
        if (U >= -12 && U <= 723 && Row >= 0 && Row < 5)
        {
            Highlight = Row;
            Run.equip(Row);
            Buy = U >= 480;
        }
        Next = U > 390 && U < 740 && V > 410 && V < 467;
    }
    if (Buy)
    {
        const bool Maxed = Run.level[Highlight] >= 5;
        const bool Bought = Run.purchase(Highlight);
        Notice = Bought ? TEXT("Equipped") : Maxed ? TEXT("Fully upgraded") : TEXT("Insufficient funds");
        NoticeTime = 1.4f;
    }
    if (Next)
    {
        Run.next();
        NoticeTime = 0;
    }
}

void AStormMode::Tick(float Seconds)
{
    Super::Tick(Seconds);
    auto *PC = GetWorld()->GetFirstPlayerController();
    if (!PC || !View)
        return;
    if (bReview)
    {
        // Keep the simulated load identical across rendering configurations.
        Seconds = 1.f / 60;
        Review();
    }
    else if (InputFrame > 0)
    {
        Seconds = 1.f / 60;
        CheckInput(PC);
    }
    auto Press = [PC, this](FKey Key) { return !bReview && PC->WasInputKeyJustPressed(Key); };
    auto Held = [PC, this](FKey Key) { return !bReview && PC->IsInputKeyDown(Key); };
    auto &Run = Field.run;
    if (Press(EKeys::M))
    {
        MusicOn = !MusicOn;
        if (Music)
            Music->SetPaused(!MusicOn);
    }
    if (Press(EKeys::L))
        bLightning = !bLightning;
    if (Press(EKeys::P) && !bReadyScreen && Run.phase == Night::Phase::Combat)
        bSuspended = !bSuspended;
    if (bSuspended)
        return;
    if (bReadyScreen)
    {
        if (Press(EKeys::C))
        {
            InspectIndex = InspectIndex < 0 ? 0 : -1;
            InspectYaw = 137;
            InspectZoom = 1;
            if (InspectIndex < 0)
            {
                View->SetActorLocationAndRotation(At(Field.player, 80) - Angle.Vector() * 4600, Angle);
                View->GetCameraComponent()->SetOrthoWidth(Zoom);
                Gunlight->GetLightComponent()->SetIntensity(0);
                Gunlight->GetLightComponent()->SetLightColor(FLinearColor(1, .37f, .06f));
            }
        }
        if (InspectIndex >= 0)
        {
            Inspect(PC, Seconds);
            return;
        }
        if (Press(EKeys::Enter) || Press(EKeys::LeftMouseButton))
        {
            bReadyScreen = false;
            ResetRun();
        }
        else
        {
            Field.weather.tick(Seconds);
            Mist->GetComponent()->SetFogDensity(Field.weather.fog);
            Moon->GetLightComponent()->SetIntensity(2.3f + (bLightning ? Field.weather.flash * 18 : 0));
            for (auto &E : Field.foes)
                E.stride = FMath::Fmod(E.stride + Seconds * .28f, 1.f);
            DrawWorld();
            return;
        }
    }
    NoticeTime -= Seconds;
    const FKey Numbers[] = {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five};
    for (int I = 0; I < 5; ++I)
        if (Press(Numbers[I]))
        {
            Highlight = I;
            Run.equip(I);
        }
    if (Run.phase == Night::Phase::Shop && !bReview)
        HandleShop(PC);
    else if (Run.phase == Night::Phase::Dead)
    {
        if (Press(EKeys::Enter))
            ResetRun();
    }
    else if (Press(EKeys::R))
        Run.load();

    Zoom = FMath::Clamp(Zoom + 250.f * (Press(EKeys::MouseScrollDown) - Press(EKeys::MouseScrollUp)), 1800.f,
                        6200.f);
    View->GetCameraComponent()->SetOrthoWidth(Zoom);
    const Night::Point Move{float(Held(EKeys::W) - Held(EKeys::S)), float(Held(EKeys::D) - Held(EKeys::A))};
    FVector Origin, Ray;
    Night::Point Facing = Field.aim;
    if (PC->DeprojectMousePositionToWorld(Origin, Ray) && FMath::Abs(Ray.Z) > .001)
    {
        const auto Aim = Origin + Ray * ((80 - Origin.Z) / Ray.Z);
        Facing = {float(Aim.X) - Field.player.x, float(Aim.Y) - Field.player.y};
    }
    if (bReview && !Field.foes.empty())
        Facing = Field.foes.front().pos - Field.player;
    const int PreviousKills = Run.kills, PreviousHp = Run.hp, PreviousRounds = Run.rounds[Run.selected];
    const auto BeforeMove = Field.player;
    float Left = FMath::Min(Seconds, .15f);
    while (Left > 0)
    {
        const float Dt = FMath::Min(Left, 1.f / 60);
        Field.advance(Dt, Move.turn(PI * .25f), Facing, bReview || Held(EKeys::LeftMouseButton));
        Left -= Dt;
    }
    const float Distance = (Field.player - BeforeMove).length();
    bWalking = Distance > .01f;
    if (bWalking)
    {
        const float Travel = (Field.player - BeforeMove).dot(Field.aim) < 0 ? -Distance : Distance;
        FootCycle = FMath::Fmod(1.f + FootCycle + Travel / 253.f, 1.f);
    }
    auto Play = [this](int Index, float Gain, float Pitch) {
        if (Effects[Index])
            UGameplayStatics::PlaySound2D(this, Effects[Index], Gain, Pitch * FMath::FRandRange(.94f, 1.06f));
    };
    if (Run.rounds[Run.selected] < PreviousRounds)
    {
        const int Shots[] = {0, 1, 0, 0, 2};
        const float Gains[] = {.55f, .65f, .38f, .25f, .76f};
        const float Pitch[] = {1, 1, .84f, .67f, 1};
        Play(Shots[Run.selected], Gains[Run.selected], Pitch[Run.selected]);
    }
    if (Run.kills > PreviousKills)
        Play(3, .45f, 1);
    if (Run.hp < PreviousHp)
        Play(4, .59f, 1);
    if (RainLoop)
        RainLoop->SetVolumeMultiplier(.025f + .55f * Field.weather.rain);
    View->SetActorLocation(At(Field.player, 80) - Angle.Vector() * 4600);
    Moon->GetLightComponent()->SetIntensity(3.1f - Field.weather.rain +
                                            (bLightning ? Field.weather.flash * 18 : 0));
    Mist->GetComponent()->SetFogDensity(Field.weather.fog);
    Gunlight->SetActorLocation(At(Field.player + Field.aim * 100, 118));
    Gunlight->GetLightComponent()->SetIntensity(Field.traces.empty() ? 0 : 4800);
    DrawWorld();
}

void AStormMode::DrawWorld()
{
    for (auto &List : Poses)
        List.Reset();
    const float Clock = GetWorld()->GetTimeSeconds();
    auto Piece = [&](int Id, FVector P, FVector Size, FRotator R = FRotator::ZeroRotator) {
        Poses[Id].Emplace(R, P, Size / 100);
    };
    const auto Player = At(Field.player, 0);
    SuitLight->SetActorLocation(Player + FVector(-38, -57, 310));
    const auto Look = At(Field.aim, 0).Rotation();
    const int Step = FMath::FloorToInt(FootCycle * 12) % 12;
    Piece(bWalking ? Stride(Soldier, Step) : Soldier, Player, FVector(100), Look);
    const int Slot = Field.run.selected;
    const float Grips[] = {23, 42, 37, 44, 37};
    const double Bounce =
        bWalking && Meshes[Stride(Soldier, Step)]->GetStaticMesh()
            ? 185. - Meshes[Stride(Soldier, Step)]->GetStaticMesh()->GetBoundingBox().GetSize().Z
            : 0.;
    const double Kick = Field.traces.empty() ? 0. : 4.;
    const FVector Offset(Grips[Slot] - Kick, 6., 145. - FMath::Clamp(Bounce, 0., 20.));
    Piece(Sidearm + Slot, Player + Look.RotateVector(Offset), FVector(100), FRotator(Kick, Look.Yaw, 0));
    for (const auto &E : Field.foes)
    {
        const auto R = At(Field.player - E.pos, 0).Rotation();
        float Height = E.leap > 0 && E.leap < .46f ? 130 * FMath::Sin(PI * E.leap / .46f) : 0;
        const auto Base = At(E.pos, Height);
        const int Id = Runner + static_cast<int>(E.kind);
        const bool Standing =
            (E.kind == Night::Kind::Spitter && (Field.player - E.pos).length() < 865) || E.leap > .46f;
        const int Motion = Stride(Id, int(E.stride * 12) % 12);
        Piece(Standing ? Id : Motion, Base, FVector(100), R);
        if (E.leap > .46f)
        {
            // Short converging strokes warn of a leap without drawing a
            // false bullet trail through the player in a crowded wave.
            const auto Heading = At(E.direction, 0).Rotation();
            const auto Tip = Base + At(E.direction * 208, 6);
            for (int Side : {-1, 1})
            {
                const FRotator Slash(0, Heading.Yaw + Side * 24, 0);
                Piece(Brass, Tip - Slash.Vector() * 34, {68, 3, 2}, Slash);
            }
        }
    }
    if (Field.run.phase == Night::Phase::Shop)
    {
        auto Location = Player - Angle.Vector() * 1650 + Angle.RotateVector({0, 0, Zoom * .213});
        Piece(Sidearm + Highlight, Location, FVector(Zoom * (Highlight == 0 ? 1.1 : .26)),
              FRotator(0, 135 + FMath::Sin(Clock * .66f) * 28, -35));
        Gunlight->SetActorLocation(Location + FVector(-120, -170, 260));
        Gunlight->GetLightComponent()->SetIntensity(26000);
    }
    for (const auto &B : Field.acid)
        Piece(Bile, At(B.pos, 66), {32, 32, 32});
    DrawImpacts();
    UploadPoses();
}

void AStormMode::Inspect(APlayerController *PC, float Seconds)
{
    auto Press = [PC](FKey Key) { return PC->WasInputKeyJustPressed(Key); };
    const int Delta = Press(EKeys::Right) - Press(EKeys::Left);
    if (Delta)
    {
        InspectIndex = (InspectIndex + Delta + 10) % 10;
        InspectYaw = 137;
        InspectZoom = 1;
    }
    const int Turn = PC->IsInputKeyDown(EKeys::D) - PC->IsInputKeyDown(EKeys::A);
    InspectYaw += Turn * Seconds * 105;
    InspectZoom = FMath::Clamp(
        InspectZoom + .1f * (Press(EKeys::MouseScrollDown) - Press(EKeys::MouseScrollUp)), .43f, 1.4f);
    const int Id = Soldier + InspectIndex;
    auto *Mesh = Meshes[Id]->GetStaticMesh().Get();
    if (!Mesh)
        return;

    // Present all ten pieces in the yard. Frame their real bounds so even the
    // sidearm fills the view, without changing the combat camera or asset.
    const FBox Bounds = Mesh->GetBoundingBox();
    const FVector Size = Bounds.GetSize();
    const bool Weapon = Id >= Sidearm;
    const double Scale = Weapon ? 210. / Size.GetMax() : 1.;
    const FRotator Rotation(0, InspectYaw + (Weapon ? 0 : 35), 0);
    const FRotator Orbit(Weapon ? -13 : -21, 45, 0);
    const float Width = InspectZoom * FMath::Max(Size.GetMax() * 1.75, Size.Z * 2.46) * Scale;
    const FVector Subject = At(Field.player, Weapon ? 140 : Size.Z * .5);
    const FVector Origin = Subject - Rotation.RotateVector(Bounds.GetCenter() * Scale);
    const FVector Focus = Subject - Orbit.RotateVector({0, Width * .098, 0});
    View->SetActorLocationAndRotation(Focus - Orbit.Vector() * 2800, Orbit);
    View->GetCameraComponent()->SetOrthoWidth(Width);
    Mist->GetComponent()->SetFogDensity(.011f);
    Moon->GetLightComponent()->SetIntensity(3.f);
    Gunlight->SetActorLocation(Subject + FVector(-50, -218, 172));
    Gunlight->GetLightComponent()->SetLightColor(FLinearColor(1, .87f, .75f));
    Gunlight->GetLightComponent()->SetIntensity(12800);
    for (auto &List : Poses)
        List.Reset();
    Poses[Id].Emplace(Rotation, Origin, FVector(Scale));
    if (Id == Soldier)
        Poses[Carbine].Emplace(Rotation, Origin + Rotation.RotateVector({37, 6, 145}), FVector(1));
    UploadPoses();
}

void AStormMode::UploadPoses()
{
    for (int I = Soldier; I < PartCount; ++I)
    {
        auto *M = Meshes[I].Get();
        auto &List = Poses[I];
        if (M->GetInstanceCount() != List.Num())
        {
            M->ClearInstances();
            if (!List.IsEmpty())
                M->AddInstances(List, false, false, false);
        }
        else if (!List.IsEmpty())
            M->BatchUpdateInstancesTransforms(0, List, false, true, true);
    }
}

void AStormMode::DrawImpacts()
{
    auto Piece = [this](int Id, FVector Center, FRotator R, double Scale) {
        Poses[Id].Emplace(R, Center, FVector(Scale));
    };
    for (const auto &C : Field.shells)
    {
        float T = FMath::Min(C.age, .73f);
        float H = FMath::Max(1.f, 141 + 155 * T - 490 * T * T);
        Piece(ShellCase, At(C.start + C.velocity * T, H), FRotator(90, T * 2200, 0), 1.25);
    }
    int32 Index = 0;
    for (const auto &S : Field.stains)
    {
        const int32 Recent = int32(Field.stains.size()) - Index++;
        const bool Acid = S.kind == Night::Kind::Spitter;
        const bool Explosive = S.weapon == 4;
        const bool Scatter = Explosive || S.weapon == 1 || S.weapon == 3;
        const float Radius = Explosive ? 1.99f : Scatter ? 1.48f : 1.04f;
        const float Yaw = At(S.direction, 0).Rotation().Yaw;
        const float T = FMath::Min(S.age, .67f);
        const float Bloom = FMath::Min(1.f, .23f + S.age * 2.6f);
        Piece(Acid ? Ichor : Pool, At(S.pos, 1.3f + .032f * (Index % 11)),
              FRotator(0, Yaw + FMath::Sin(S.pos.x) * 38, 0), Radius * Bloom);
        if (Recent > 55)
            continue;
        if (!Scatter)
        {
            // Retain a bounded set of fallen silhouettes on top of older stains.
            const float Fall = FMath::Min(1.f, S.age * 4.7f);
            const float Rise = S.kind == Night::Kind::Brute ? 43 : 24;
            Poses[Runner + int(S.kind)].Emplace(FRotator(0, Yaw + 180, 87 * Fall),
                                                At(S.pos + S.direction * (50 * Fall), Rise * Fall),
                                                FVector(1, .51, 1 - .37 * Fall));
        }
        else
        {
            for (int32 I = 0; I < (Explosive ? 5 : 2); ++I)
            {
                const auto D = S.direction.turn(Explosive ? I * 1.25f : .54f - I * 1.1f);
                const float Height = FMath::Max(12.f, 53 + 180 * T - 490 * T * T);
                Piece(I % 2 ? Foreleg : Jaw, At(S.pos + D * (T * (115 + 31 * I)), Height),
                      FRotator(T * 810, Yaw + I * 73, T * 369), .83);
            }
        }
        if (S.age < .42f)
        {
            for (int I = 0; I < 9; ++I)
            {
                const auto D = S.direction.turn((I - 4) * .43f);
                float H = FMath::Max(4.f, 54 + (I * 21) * T - 600 * T * T);
                Piece(Acid ? Bile : Blood, At(S.pos + D * (T * (218 + 28 * I)), H), FRotator::ZeroRotator,
                      .053 + .006 * I);
            }
            if (Explosive)
                Piece(FlashMesh, At(S.pos, 45), FRotator(65, Yaw, T * 700), FMath::Max(.01f, 4.2f - T * 20));
        }
    }
    const auto Look = At(Field.aim, 0).Rotation();
    if (!Field.traces.empty() && Field.traces.back().time > .036f)
        Piece(FlashMesh, At(Field.traces.back().start, 143), Look, Field.run.selected == 1 ? 1.6 : .83);
    for (const auto &Tr : Field.traces)
    {
        const auto A = At(Tr.start, 143);
        const FVector Delta = At(Tr.end, 65) - A;
        const FVector Span = Delta.GetSafeNormal() * FMath::Min(Delta.Size(), 192.);
        const auto Start = A + (Delta - Span) * (1. - Tr.time / .07);
        Poses[Tracer].Emplace(Delta.Rotation(), Start, FVector(Span.Size() / 56, 1, 1));
    }
}

void AStormHUD::DrawHUD()
{
    Super::DrawHUD();
    const auto *Mode = GetWorld()->GetAuthGameMode<AStormMode>();
    if (!Mode || !Canvas)
        return;
    const auto &F = Mode->Field;
    const auto &Run = F.run;
    const float W = Canvas->SizeX, H = Canvas->SizeY, S = FMath::Min(W / 1280, H / 720);
    const float Time = GetWorld()->GetTimeSeconds();
    const FLinearColor White(.92f, .94f, .95f), Amber(1, .53f, .12f), Red(.9f, .06f, .04f);
    const FLinearColor Ink(.003f, .006f, .009f, .88f);
    auto TextAt = [&](FString Label, float X, float Y, float Scale, FLinearColor Color) {
        const FSlateFontInfo Font(GEngine->GetLargeFont(), FMath::Max(8.f, 15.f * Scale * S),
                                  Scale > .8f ? TEXT("Bold") : TEXT("Regular"));
        FCanvasTextItem Item(FVector2D(FMath::RoundToFloat(X), FMath::RoundToFloat(Y)),
                             FText::FromString(Label), Font, Color);
        Item.EnableShadow(FLinearColor(0, 0, 0, .56f), FVector2D(1, 1));
        Canvas->DrawItem(Item);
    };
    if (Mode->InspectIndex >= 0)
    {
        constexpr const TCHAR *Titles[] = {
            TEXT("OPERATOR"), TEXT("RUNNER"),  TEXT("BRUTE"), TEXT("SPITTER"), TEXT("LEAPER"),
            TEXT("SIDEARM"),  TEXT("SHOTGUN"), TEXT("RIFLE"), TEXT("MINIGUN"), TEXT("LAUNCHER")};
        constexpr const TCHAR *Artists[] = {
            TEXT("SpatialNeglect"),   TEXT("DM-913"),         TEXT("DJMaesen"),
            TEXT("Timsblends"),       TEXT("legitbanana"),    TEXT("Urpo"),
            TEXT("Johan Pindeville"), TEXT("SpatialNeglect"), TEXT("Alexander_Borisevich"),
            TEXT("Tactical_Beard")};
        const int I = Mode->InspectIndex;
        const float X = 43 * S;
        DrawRect(Ink, 0, H - 192 * S, 417 * S, 192 * S);
        DrawRect(Amber, X, H - 158 * S, 31 * S, 4 * S);
        TextAt(FString::Printf(TEXT("FIELD FILE    /    %02d    OF    10"), I + 1), X + 45 * S, H - 167 * S,
               .7f, Amber);
        TextAt(Titles[I], X, H - 136 * S, 1.56f, White);
        TextAt(FString::Printf(TEXT("%s    /    CC BY 4.0"), Artists[I]), X, H - 81 * S, .64f, White);
        TextAt(TEXT("LEFT / RIGHT    Browse        C    Return"), X, H - 44 * S, .69f, Amber);
        TextAt(TEXT("A / D    Rotate       Wheel    Zoom"), X, 27 * S, .76f, White);
        return;
    }
    // Every streak has the same wind angle. Rotate the batch once and
    // transform the anchor points back to keep their screen positions.
    FRandomStream Rain(2176);
    const FRotationMatrix Wind(FRotator(0, -9 - F.weather.wind * 12, 0));
    const FMatrix Local = Wind.GetTransposed();
    Canvas->Canvas->PushRelativeTransform(Wind);
    for (int I = 0; I < int(880 * F.weather.rain); ++I)
    {
        const float Layer = Rain.FRand();
        const float Fall = Time * (.65f + .64f * Layer);
        const float Y = FMath::Frac(Rain.FRand() + Fall) * H;
        const float X =
            FMath::Frac(Rain.FRand() + Time * .066f + Y / H * (.035f + F.weather.wind * .13f) + .1f) * W;
        const float Alpha = .082f + Layer * Layer * .235f + (Mode->bLightning ? F.weather.flash * .12f : 0);
        const FVector Anchor = Local.TransformVector({X, Y, 0});
        FCanvasTileItem Drop(FVector2D(Anchor.X, Anchor.Y),
                             FVector2D(S * (.54 + .47 * Layer), S * (7 + 12 * Layer)),
                             FLinearColor(.51f, .65f, .78f, Alpha));
        Drop.BlendMode = SE_BLEND_Translucent;
        Canvas->DrawItem(Drop);
    }
    Canvas->Canvas->PopTransform();
    if (Mode->bReadyScreen || Mode->bSuspended)
    {
        const float X = 48 * S;
        const float Y = H - 218 * S;
        DrawRect({.004f, .007f, .009f, .75f}, 0, Y - 18 * S, 553 * S, 236 * S);
        if (Mode->bReadyScreen)
            TextAt(TEXT("C    Inspect models"), X + 254 * S, Y + 103 * S, .77f, White);
        DrawRect(Amber, X, Y + 8 * S, 31 * S, 4 * S);
        TextAt(TEXT("06    /    TURBINE YARD"), X + 45 * S, Y, .72f, Amber);
        TextAt(Mode->bReadyScreen ? TEXT("CARNAGE") : TEXT("PAUSED"), X, Y + 27 * S, 2.38f, White);
        TextAt(Mode->bReadyScreen ? TEXT("ENTER    Start wave 01") : TEXT("P    Resume"), X, Y + 99 * S, .95f,
               Amber);
        TextAt(TEXT("WASD   Move     Mouse   Aim / fire     R   Reload"), X, Y + 142 * S, .67f, White);
        TextAt(FString::Printf(TEXT("M   Music %s      L   Lightning %s      P   Pause"),
                               Mode->MusicOn ? TEXT("on") : TEXT("off"),
                               Mode->bLightning ? TEXT("on") : TEXT("off")),
               X, Y + 171 * S, .67f, White);
        return;
    }
    if (Run.phase == Night::Phase::Combat)
    {
        DrawRect(Ink, W * .5f - 98 * S, 21 * S, 196 * S, 34 * S);
        TextAt(FString::Printf(TEXT("WAVE  %02d    /    %03d"), Run.wave, Run.remaining + Run.alive),
               W * .5f - 77 * S, 26 * S, .81f, White);
        DrawRect(Ink, 28 * S, H - 71 * S, 258 * S, 44 * S);
        DrawRect(Red, 43 * S, H - 54 * S, 1.7f * S * Run.hp, 9 * S);
        TextAt(FString::FromInt(Run.hp), 225 * S, H - 62 * S, .9f, White);
        DrawRect(Ink, W - 330 * S, H - 71 * S, 302 * S, 44 * S);
        TextAt(UTF8_TO_TCHAR(Night::guns[Run.selected].name), W - 312 * S, H - 61 * S, .86f, White);
        TextAt(Run.reload > 0 ? FString(TEXT("LOAD")) : FString::FromInt(Run.rounds[Run.selected]),
               W - 110 * S, H - 63 * S, 1, Amber);
        if (Run.protection > .27f)
            DrawRect({1, 0, 0, .09f}, 0, 0, W, H);
        return;
    }
    DrawRect(Ink, 0, H * .29f, W, H * .71f);
    const float Left = W * .5f - 355 * S, Top = H * .5f - 123 * S;
    if (Run.phase == Night::Phase::Dead)
    {
        TextAt(TEXT("SIGNAL LOST"), Left, Top + 120 * S, 2.1f, Red);
        TextAt(FString::Printf(TEXT("Wave %02d   /   %d kills"), Run.wave, Run.kills), Left, Top + 215 * S, 1,
               White);
        TextAt(TEXT("ENTER   Restart"), Left, Top + 283 * S, .86f, Amber);
        return;
    }
    TextAt(TEXT("ARMORY"), Left, Top, 1.7f, White);
    TextAt(FString::Printf(TEXT("$%d"), Run.cash), Left + 560 * S, Top, 1.45f, Amber);
    const int Slot = Mode->Highlight;
    const auto &Gun = Night::guns[Slot];
    const int Level = Run.level[Slot];
    const float Damage = Gun.damageAt(Level);
    FString Details = FString::Printf(TEXT("%.1f damage"), Damage);
    if (Level > 0 && Level < 5)
        Details += FString::Printf(TEXT("  to  %.1f"), Gun.damageAt(Level + 1));
    if (Gun.pellets > 1)
        Details += FString::Printf(TEXT("  ×  %d pellets"), Gun.pellets);
    Details += FString::Printf(TEXT("      /      %d rounds"), Gun.capacity);
    TextAt(Details, Left, Top + 52 * S, .68f, Amber);
    for (int I = 0; I < 5; ++I)
    {
        const float Y = Top + (90 + I * 62) * S;
        if (I == Mode->Highlight)
            DrawRect({.17f, .105f, .047f, .93f}, Left - 12 * S, Y - 11 * S, 735 * S, 49 * S);
        TextAt(FString::Printf(TEXT("%d    %s"), I + 1, UTF8_TO_TCHAR(Night::guns[I].name)), Left, Y, .95f,
               White);
        TextAt(Run.level[I] ? FString::Printf(TEXT("LV %d"), Run.level[I]) : FString(TEXT("NEW")),
               Left + 355 * S, Y, .85f, White);
        TextAt(Run.level[I] >= 5
                   ? FString(TEXT("MAX"))
                   : FString::Printf(TEXT("%s  $%d"), Run.level[I] ? TEXT("Upgrade") : TEXT("Buy"),
                                     Run.price(I)),
               Left + 492 * S, Y, .85f, Run.cash >= Run.price(I) ? Amber : White);
    }
    if (Mode->NoticeTime > 0)
        TextAt(Mode->Notice, Left + 278 * S, Top + 10 * S, .75f, Amber);
    TextAt(TEXT("1-5   Select       ENTER   Buy or upgrade       SPACE   Next wave"), Left, Top + 428 * S,
           .8f, White);
}
