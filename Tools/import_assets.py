"""Run from Unreal Editor's Python commandlet after building CarnageEditor."""
from pathlib import Path
import unreal as ue

project = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
tools = ue.AssetToolsHelpers.get_asset_tools()
library = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
receipt = project / 'Saved' / 'ImportedAssets.txt'
receipt.unlink(missing_ok=True)
required = []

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
    required.append("/Game/Carnage/Audio/"+path.stem)

# Distinct directories avoid collisions between unrelated artists' materials.
for path in sorted((project/'Intermediate'/'Exchange').glob('*.glb')):
    folder = '/Game/Carnage/Models/'+path.stem
    motion = path.stem.endswith('Motion')
    prefix = path.stem.removesuffix('Motion')
    targets = [f'{prefix}_Stride{i:02}' for i in range(12)] if motion else [prefix]
    expected = [folder+'/SM_'+n for n in targets]
    required.extend(expected)
    if all(library.does_asset_exist(p) for p in expected):
        continue
    meshes = [a for a in ingest(path, folder) if isinstance(a,ue.StaticMesh)]
    if len(meshes)!=len(targets):
        raise RuntimeError(f"Expected {len(targets)} meshes from {path}, got {len(meshes)}")
    for name,target in zip(targets,expected):
        mesh = next(m for m in meshes if name in m.get_name()) if motion else meshes[0]
        if mesh.get_name()!='SM_'+name:
            if not library.rename_loaded_asset(mesh,target):
                raise RuntimeError(f"Failed to rename {mesh}")
        ue.log(f"Imported {target} {mesh.get_bounding_box()}")
    library.save_directory(folder,only_if_is_dirty=True,recursive=True)

for name in required:
    if not library.does_asset_exist(name):
        raise RuntimeError(f"Missing game asset {name}")
files = sorted(p.relative_to(project).as_posix()
               for folder in ("Models", "Audio")
               for p in (project / "Content" / "Carnage" / folder).rglob("*.uasset"))
if len(required) != 91 or len(files) < len(required):
    raise RuntimeError(f"Expected 84 meshes and 7 sounds, found {len(required)} requests and {len(files)} packages")
receipt.write_text("\n".join(files)+"\n")
ue.log(f"Carnage import verified {len(required)} runtime objects in {len(files)} packages")
