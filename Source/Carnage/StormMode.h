#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "Arena.h"
#include "StormMode.generated.h"

class UAudioComponent;
class USoundWave;
class ACameraActor;
class ADirectionalLight;
class AExponentialHeightFog;
class APointLight;
class UInstancedStaticMeshComponent;

UCLASS()
class CARNAGE_API AStormMode : public AGameModeBase
{
    GENERATED_BODY()
  public:
    AStormMode();
    virtual void BeginPlay() override;
    virtual void Tick(float Seconds) override;

    Night::Arena Field{42};
    int32 Highlight = 1;
    float Zoom = 3150;
    bool MusicOn = true;
    bool bReadyScreen = true;
    int32 InspectIndex = -1;
    float InspectYaw = 137;
    float InspectZoom = 1;
    bool bSuspended = false;
    bool bLightning = true;
    float NoticeTime = 0;
    FString Notice;

  private:
    UPROPERTY()
    TObjectPtr<ACameraActor> View;
    UPROPERTY()
    TObjectPtr<ADirectionalLight> Moon;
    UPROPERTY()
    TObjectPtr<AExponentialHeightFog> Mist;
    UPROPERTY()
    TObjectPtr<APointLight> Gunlight;
    UPROPERTY()
    TObjectPtr<APointLight> SuitLight;
    UPROPERTY()
    TArray<TObjectPtr<UInstancedStaticMeshComponent>> Meshes;
    TArray<TArray<FTransform>> Poses;
    UPROPERTY()
    TObjectPtr<UAudioComponent> RainLoop;
    UPROPERTY()
    TObjectPtr<UAudioComponent> Music;
    UPROPERTY()
    TArray<TObjectPtr<USoundWave>> Effects;

    bool bWalking = false;
    float FootCycle = 0;
    bool bReview = false;
    int32 ReviewFrame = 0;
    double ReviewStart = 0;
    int32 ReviewMinimum = 240;
    void Review();
    int32 InputFrame = 0;
    int32 InputFailures = 0;
    void CheckInput(APlayerController *PC);
    void ResetRun();
    void Stage(int Count);
    void HandleShop(APlayerController *PC);
    void BuildYard();
    void DrawWorld();
    void Inspect(APlayerController *PC, float Seconds);
    void UploadPoses();
    void DrawImpacts();
};

UCLASS()
class CARNAGE_API AStormHUD : public AHUD
{
    GENERATED_BODY()
  public:
    virtual void DrawHUD() override;
};
