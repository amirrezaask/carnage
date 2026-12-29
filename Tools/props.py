"""Run in Blender background with factory settings. Produce self-contained GLBs."""
import bpy
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

art = Path(__file__).resolve().parents[1] / "Art"
art.mkdir(exist_ok=True)

def get(url):
    return subprocess.check_output(["curl", "-fsSL", "--max-time", "90", "--retry", "2",
                                    "-A", "Carnage/0.1 (local Blender project)", url])

for name in ['flood_lights', 'old_military_crate', 'modular_industrial_pipes_01']:
    with TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        item = json.loads(get("https://api.polyhaven.com/files/"+name))["gltf"]["1k"]["gltf"]
        for path, meta in [(name+".gltf", item), *item["include"].items()]:
            dest = (root/path).resolve()
            assert root in dest.parents and meta["url"].startswith("https://dl.polyhaven.org/")
            data = get(meta["url"])
            assert hashlib.md5(data).hexdigest() == meta["md5"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(root/(name+".gltf")))
        assert len(bpy.data.meshes)
        print(name, [(o.name,tuple(round(x,2) for x in o.dimensions)) for o in bpy.data.objects if o.type=='MESH'][:10])
        bpy.ops.export_scene.gltf(filepath=str(art/(name+".glb")),export_format='GLB',export_tangents=True)
