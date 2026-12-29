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

# Distinct directories avoid collisions between unrelated artists' materials.
for path in sorted((project/'Intermediate'/'Exchange').glob('*.glb')):
    folder = '/Game/Carnage/Models/'+path.stem
    meshes = [a for a in ingest(path, folder) if isinstance(a,ue.StaticMesh)]
    if len(meshes)!=1:
        raise RuntimeError(f"Expected one static mesh from {path}, got {len(meshes)}")
    mesh = meshes[0]
    target = folder+'/SM_'+path.stem
    if mesh.get_name()!='SM_'+path.stem:
        if library.does_asset_exist(target):
            raise RuntimeError(f"Existing asset {target} would be replaced. Reimport the existing asset instead.")
        if not library.rename_loaded_asset(mesh,target):
            raise RuntimeError(f"Failed to rename {mesh}")
    ue.log(f"Imported {target} {mesh.get_bounding_box()}")
    library.save_directory(folder,only_if_is_dirty=True,recursive=True)
