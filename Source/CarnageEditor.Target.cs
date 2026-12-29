using UnrealBuildTool;

public class CarnageEditorTarget : TargetRules
{
    public CarnageEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        ExtraModuleNames.Add("Carnage");
    }
}
