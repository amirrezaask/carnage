using UnrealBuildTool;

public class Carnage : ModuleRules
{
    public Carnage(ReadOnlyTargetRules target) : base(target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore", "SlateCore" });
        RuntimeDependencies.Add("$(ProjectDir)/Art/Cast/CREDITS.md", StagedFileType.NonUFS);
        RuntimeDependencies.Add("$(ProjectDir)/Art/README.md", StagedFileType.NonUFS);
    }
}
