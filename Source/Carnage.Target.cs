using UnrealBuildTool;

public class CarnageTarget : TargetRules
{
    public CarnageTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        ExtraModuleNames.Add("Carnage");
    }
}
