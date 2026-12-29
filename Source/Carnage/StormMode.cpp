#include "StormMode.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/Canvas.h"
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
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
enum Material
{
    Slab,
    Iron,
    Paint,
    Grate,
    Suit,
    Helmet,
    Rifle,
    Flesh,
    Muscle,
    Bile,
    Bone,
    Blood,
    Brass,
    Count
};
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
void AStormMode::BeginPlay()
{
    Super::BeginPlay();
    Field = Night::Arena(FPlatformTime::Cycles());
    auto *World = GetWorld();
    View = World->SpawnActor<ACameraActor>(-Angle.Vector() * 4600, Angle);
    auto *Camera = View->GetCameraComponent();
    Camera->SetProjectionMode(ECameraProjectionMode::Orthographic);
    Camera->SetOrthoWidth(Zoom);
    Camera->bConstrainAspectRatio = false;
    auto *PC = World->GetFirstPlayerController();
    if (PC)
    {
        PC->bAutoManageActiveCameraTarget = false;
        PC->SetViewTarget(View);
        PC->bShowMouseCursor = true;
        PC->DefaultMouseCursor = EMouseCursor::Crosshairs;
        PC->SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false));
    }
    auto Sound = [](const TCHAR* Name) {
        const FString Path = FString::Printf(TEXT("/Game/Carnage/Audio/%s.%s"),Name,Name);
        return LoadObject<USoundWave>(nullptr,*Path,nullptr,LOAD_NoWarn);
    };
    for(const TCHAR* Name : {TEXT("shot"),TEXT("pump"),TEXT("thump"),TEXT("hit"),TEXT("snarl")})
        Effects.Add(Sound(Name));
    if(auto* Rain=Sound(TEXT("storm"))) RainLoop=UGameplayStatics::SpawnSound2D(this,Rain,.38f);
    if(auto* Track=Sound(TEXT("pulse"))) Music=UGameplayStatics::SpawnSound2D(this,Track,.32f);
    BuildYard();
    DrawWorld();
}
void AStormMode::BuildYard()
{
    auto *World = GetWorld();
    Moon = World->SpawnActor<ADirectionalLight>(FVector(0, 0, 1800), FRotator(-47, 132, 0));
    auto *Key = Moon->GetLightComponent();
    Key->SetMobility(EComponentMobility::Movable);
    Key->SetLightColor(FLinearColor(.46f, .68f, 1));
    Key->SetIntensity(2.4f);
    Mist = World->SpawnActor<AExponentialHeightFog>();
    Mist->GetComponent()->SetMobility(EComponentMobility::Movable);
    Mist->GetComponent()->SetFogInscatteringColor(FLinearColor(.027f, .045f, .062f));
    Mist->GetComponent()->SetFogMaxOpacity(.48f);
    Gunlight = Lamp(World, FVector(0, 0, 150), FLinearColor(1, .37f, .06f), 0, 520);
    auto *Host = World->SpawnActor<AActor>();
    auto *Root = NewObject<USceneComponent>(Host);
    Host->SetRootComponent(Root);
    Root->RegisterComponent();
    auto *Box = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
    auto *Ball = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    const FLinearColor Colors[] = {{.088f, .112f, .126f}, {.042f, .052f, .06f}, {.82f, .42f, .06f},
                                   {.014f, .018f, .021f}, {.16f, .21f, .14f},   {.64f, .56f, .38f},
                                   {.038f, .04f, .045f},  {.68f, .36f, .29f},   {.37f, .043f, .025f},
                                   {.78f, .94f, .065f},   {.88f, .8f, .59f},    {.29f, .007f, .013f},
                                   {1, .63f, .18f}};
    Poses.SetNum(Count);
    for (int32 I = 0; I < Count; ++I)
    {
        auto *M = NewObject<UInstancedStaticMeshComponent>(Host);
        M->SetupAttachment(Root);
        M->SetMobility(EComponentMobility::Movable);
        M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        M->SetCanEverAffectNavigation(false);
        M->SetStaticMesh((I >= Flesh && I <= Blood) || I == Helmet ? Ball : Box);
        M->SetCastShadow(I != Blood && I != Brass);
        M->RegisterComponent();
        auto *Mat = M->CreateDynamicMaterialInstance(0);
        if (Mat)
            Mat->SetVectorParameterValue(TEXT("Color"), Colors[I]);
        Meshes.Add(M);
    }
    auto Block = [&](int32 Id, FVector Center, FVector Size, float Yaw = 0) {
        Meshes[Id]->AddInstance(FTransform(FRotator(0, Yaw, 0), Center, Size / 100));
    };
    for (int X = -8; X < 8; ++X)
        for (int Y = -8; Y < 8; ++Y)
            Block(Slab, {400. * X + 200, 400. * Y + 200, -12}, {398, 398, 24});
    Block(Grate, {0, 0, -18}, {6500, 6500, 24});
    for (int Side = 0; Side < 4; ++Side)
    {
        const FRotator Rot(0, Side * 90, 0);
        auto Wall = [&](int Id, FVector Center, FVector Size) {
            Block(Id, Rot.RotateVector(Center), Size, Rot.Yaw);
        };
        Wall(Iron, {3170, 0, 180}, {170, 6400, 360});
        Wall(Paint, {2940, 0, 1}, {9, 6000, 1});
        Wall(Grate, {1570, 0, 1}, {63, 6000, 2});
        for (int I = -60; I < 60; ++I)
            Wall(Iron, {1570, I * 50., 3}, {60, 15, 2});
        for (int I = -5; I <= 5; ++I)
        {
            Wall(Grate, {3070, I * 560., 230}, {115, 96, 460});
            Wall(Paint, {3005, I * 560., 250}, {22, 65, 18});
            if (I % 2 == 0)
                Lamp(World, Rot.RotateVector({2870, I * 560., 280}), {1, .32f, .065f}, 6000, 1060);
        }
    }
}

void AStormMode::Tick(float Seconds)
{
    Super::Tick(Seconds);
    auto *PC = GetWorld()->GetFirstPlayerController();
    if (!PC || !View)
        return;
    auto Press = [PC](FKey Key) { return PC->WasInputKeyJustPressed(Key); };
    auto Held = [PC](FKey Key) { return PC->IsInputKeyDown(Key); };
    auto &Run = Field.run;
    const FKey Numbers[] = {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five};
    for (int I = 0; I < 5; ++I)
        if (Press(Numbers[I]))
        {
            Highlight = I;
            Run.equip(I);
        }
    if (Run.phase == Night::Phase::Shop)
    {
        if (Press(EKeys::Enter))
            Run.purchase(Highlight);
        if (Press(EKeys::SpaceBar))
            Run.next();
    }
    else if (Run.phase == Night::Phase::Dead)
    {
        if (Press(EKeys::Enter))
            Field = Night::Arena(FPlatformTime::Cycles());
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
    if(Press(EKeys::M)) {
        MusicOn=!MusicOn;
        if(Music) Music->SetPaused(!MusicOn);
    }
    const int PreviousKills=Run.kills, PreviousHp=Run.hp, PreviousRounds=Run.rounds[Run.selected];
    float Left = FMath::Min(Seconds, .15f);
    while (Left > 0)
    {
        const float Dt = FMath::Min(Left, 1.f / 60);
        Field.advance(Dt, Move.turn(PI * .25f), Facing, Held(EKeys::LeftMouseButton));
        Left -= Dt;
    }
    auto Play=[this](int Index, float Gain, float Pitch) {
        if(Effects[Index]) UGameplayStatics::PlaySound2D(this,Effects[Index],Gain,Pitch*FMath::FRandRange(.94f,1.06f));
    };
    if(Run.rounds[Run.selected]<PreviousRounds) {
        const int Shots[]={0,1,0,0,2};
        const float Gains[]={.55f,.65f,.38f,.25f,.76f};
        const float Pitch[]={1,1,.84f,.67f,1};
        Play(Shots[Run.selected],Gains[Run.selected],Pitch[Run.selected]);
    }
    if(Run.kills>PreviousKills) Play(3,.45f,1);
    if(Run.hp<PreviousHp) Play(4,.59f,1);
    if(RainLoop) RainLoop->SetVolumeMultiplier(.025f+.55f*Field.weather.rain);
    View->SetActorLocation(At(Field.player, 80) - Angle.Vector() * 4600);
    Moon->GetLightComponent()->SetIntensity(2.6f - Field.weather.rain + Field.weather.flash * 18);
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
    const auto Look = At(Field.aim, 0).Rotation();
    auto Gear = [&](int Id, FVector P, FVector Size) {
        Piece(Id, Player + Look.RotateVector(P), Size, Look);
    };
    Gear(Suit, {0, 0, 108}, {45, 65, 68});
    Gear(Helmet, {4, 0, 159}, {42, 42, 42});
    Gear(Rifle, {20, 0, 159}, {11, 31, 11});
    Gear(Rifle, {-25, 0, 115}, {18, 52, 54});
    for (int Side : {-1, 1})
    {
        Gear(Suit, {Side * 11., Side * 18., 42}, {26, 24, 80});
        Gear(Rifle, {Side * 11. + 7, Side * 18., 10}, {37, 24, 18});
        Gear(Suit, {22, Side * 31., 123}, {56, 18, 21});
    }
    Gear(Rifle, {56, 12, 126}, {Field.run.selected == 0 ? 40. : 97., 16, 20});
    Gear(Brass, {0, -33, 128}, {12, 18, 23});
    for (const auto &E : Field.foes)
    {
        const bool Big = E.kind == Night::Kind::Brute;
        const bool Leap = E.kind == Night::Kind::Leaper;
        const auto R = At(Field.player - E.pos, 0).Rotation();
        float Height = E.leap > 0 && E.leap < .46f ? 130 * FMath::Sin(PI * E.leap / .46f) : 0;
        const auto Base = At(E.pos, Height);
        const double Scale = Big ? 1.8 : 1;
        auto Body = [&](int Id, FVector Offset, FVector Size) {
            Piece(Id, Base + R.RotateVector(Offset * Scale), Size * Scale, R);
        };
        int Skin = Big || Leap ? Muscle : Flesh;
        Body(Skin, {0, 0, Big ? 71. : 52.}, {99, Big ? 90. : 53., Big ? 92. : 55.});
        Body(Skin, {48, 0, 48}, {45, 44, 43});
        Body(E.kind == Night::Kind::Spitter ? Bile : Bone, {61, 0, 40}, {25, 32, 23});
        const float Stride = FMath::Sin(Clock * 13 + E.pos.x * .002f) * 17;
        for (int Side : {-1, 1})
        {
            Body(Skin, {29 + Side * Stride, Side * 34., 31}, {26, Big ? 29. : 17., 61});
            Body(Skin, {-31 - Side * Stride, Side * 24., 27}, {Leap ? 57. : 33., 23, 52});
            Body(Bone, {35 + Side * Stride, Side * 36., 7}, {27, 12, 13});
        }
        if (Leap)
            Body(Bone, {-18, 0, 80}, {82, 14, 18});
        if (E.leap > .46f)
            Piece(Brass, Base + At(E.direction * 310, 6), {620, 4, 3}, At(E.direction, 0).Rotation());
    }
    for (const auto &B : Field.acid)
        Piece(Bile, At(B.pos, 66), {32, 32, 32});
    for (const auto &S : Field.stains)
    {
        const int Dye = S.acid ? Bile : Blood;
        const float Size = S.weapon == 4 ? 200 : S.weapon == 1 ? 150 : 96;
        const FRotator R(0, S.pos.x, 0);
        Piece(Dye, At(S.pos, 3), {Size, Size * .78, 3}, R);
        Piece(Muscle, At(S.pos, 11), {63, 37, 19}, R);
        for (int I = 0; I < 3; ++I)
            Piece(Dye, At(S.pos + Night::Point{Size * .6f, 0}.turn(S.pos.y + I * 2), 3), {29, 17, 3}, R);
    }
    for (const auto &T : Field.traces)
    {
        const FVector A = Player + Look.RotateVector({70, 12, 126}), B = At(T.end, 63);
        Piece(Brass, (A + B) * .5, {(B - A).Size(), 2, 2}, (B - A).Rotation());
    }
    for (int I = Suit; I < Count; ++I)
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
        DrawText(Label, Color, X, Y, GEngine->GetLargeFont(), Scale * S);
    };
    for (int I = 0; I < int(660 * F.weather.rain); ++I)
    {
        float Speed = .95f + .09f * (I % 7);
        float Y = FMath::Frac(Time * Speed + I * .61803f) * H;
        float X = FMath::Frac(I * .38197f + Time * .053f + Y / H * (.04f + F.weather.wind * .1f)) * W;
        DrawLine(X, Y, X + (.8f + F.weather.wind * 3) * S, Y + (9 + I % 11) * S,
                 {.57f, .74f, .85f, .1f + F.weather.flash * .35f}, S);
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
    DrawRect(Ink, 0, 0, W, H);
    const float Left = W * .5f - 355 * S, Top = H * .5f - 238 * S;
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
    TextAt(TEXT("1-5   Select       ENTER   Buy or upgrade       SPACE   Next wave"), Left, Top + 428 * S,
           .8f, White);
}
