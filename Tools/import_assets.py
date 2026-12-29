"""Run from Unreal Editor's Python commandlet after building CarnageEditor."""
from pathlib import Path
import unreal as ue
import sys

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

# Unreal 5.9 stores Nanite and instancing support on each material instance.
# The shared glTF parents belong to the engine. Only override local instances.
edit = ue.MaterialEditingLibrary
usage = (ue.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES, ue.MaterialUsage.MATUSAGE_NANITE)
surfaces = 0
for asset in library.list_assets("/Game/Carnage/Models", recursive=True, include_folder=False):
    if "/Materials/" not in asset:
        continue
    mat = library.load_asset(asset)
    if not isinstance(mat, ue.MaterialInstanceConstant):
        continue
    if mat.get_name() == "eyes":
        # The imported visor uses a scene-depth transmission shader, which
        # cannot run on an opaque Nanite surface. Preserve its base texture.
        parent = library.load_asset("/InterchangeAssets/gltf/MaterialInstances/MI_Default_Opaque")
        edit.set_material_instance_parent(mat, parent)
    if mat.get_name() in ("Small_Parts", "Slide_Magazine", "eyes", "flood_lights_glass"):
        settings = mat.get_editor_property("base_property_overrides")
        settings.set_editor_property("override_blend_mode", True)
        settings.set_editor_property("blend_mode", ue.BlendMode.BLEND_OPAQUE)
        mat.set_editor_property("base_property_overrides", settings)
    if "/Brute" in asset and mat.get_name() == "material":
        edit.set_material_instance_vector_parameter_value(mat, "BaseColorFactor",
                                                          ue.LinearColor(.53, .135, .12, 1))
        edit.set_material_instance_scalar_parameter_value(mat, "RoughnessFactor", .62)
    if "/Spitter" in asset:
        edit.set_material_instance_scalar_parameter_value(mat, "MetallicFactor", .14)
    for flag in usage:
        edit.set_material_usage_override(mat, flag, True, True)
    edit.update_material_instance(mat)
    if not all(edit.has_material_usage(mat, flag) for flag in usage):
        raise RuntimeError(f"Cannot use {asset} on an instanced mesh")
    library.save_loaded_asset(mat,False)
    surfaces += 1
if surfaces < 30:
    raise RuntimeError(f"Expected at least 30 different surfaces, got {surfaces}")
ue.log(f"Carnage configured {surfaces} instanced material interfaces")

sys.path.insert(0,str(project / "Tools"))
import surfaces
surfaces.generate()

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
