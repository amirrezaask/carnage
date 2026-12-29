"""Run from Unreal Editor's Python commandlet after building CarnageEditor."""
from pathlib import Path
import unreal as ue

project = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
tools = ue.AssetToolsHelpers.get_asset_tools()
library = ue.EditorAssetLibrary

def ingest(file, folder):
    task = ue.AssetImportTask()
    for key, value in dict(filename=str(file), destination_path=folder,
                           automated=True, save=True, replace_existing=True,
                           replace_existing_settings=True).items():
        task.set_editor_property(key, value)
    tools.import_asset_tasks([task])
    assets = task.get_objects()
    if not assets:
        raise RuntimeError(f"Import failed for {file}")
    return assets

for path in sorted((project/'Art'/'Audio').glob('*.wav')):
    wave = next(a for a in ingest(path, '/Game/Carnage/Audio') if isinstance(a, ue.SoundWave))
    wave.set_editor_property('looping',path.stem in ('storm','pulse'))
    library.save_loaded_asset(wave,False)
