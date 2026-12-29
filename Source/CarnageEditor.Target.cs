using UnrealBuildTool;

public class CarnageEditorTarget : TargetRules
{
    public CarnageEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
        ExtraModuleNames.Add("Carnage");
    }
}
