"""Bake an evaluated gameplay pose from each licensed GLB. Keep originals and rigs unchanged."""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector, Matrix
root=Path(__file__).resolve().parents[1]
out=root/'Intermediate'/'Exchange'
out.mkdir(parents=True,exist_ok=True)
# CC BY credits in Art/Cast/CREDITS.md. Unreal distance unit is a centimetre after import.
sizes={'Operator':1.85,'Runner':1.77,'Brute':2.47,'Leaper':2.12,'Spitter':2.63,
       'Carbine':1.005,'Sidearm':.206,'Rotary':1.13,'PumpGun':1.058,'Launcher':1.27}
angles={'Operator':90,'Brute':90,'Runner':90,'Spitter':90,'Leaper':90,
        'Sidearm':90,'Rotary':90,'Carbine':-90,'PumpGun':0,'Launcher':0}
for name,size in sizes.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'Art'/'Cast'/(name+'.glb')))
    scene=bpy.context.scene
    scene.frame_set(1)
    deps=bpy.context.evaluated_depsgraph_get()
    parts=[]
    for base in list(scene.objects):
        if base.type!='MESH' or base.name.startswith('Icosphere') or not base.material_slots:continue
        material=base.material_slots[0].material
        if not material or material.name in ('fsb_patch','material_0','Null.001'):continue
        obj=base.evaluated_get(deps)
        data=bpy.data.meshes.new_from_object(obj,preserve_all_data_layers=True,depsgraph=deps)
        data.transform(Matrix.Rotation(math.radians(angles[name]),4,'Z')@obj.matrix_world)
        parts.append(bpy.data.objects.new('Baked',data))
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for o in parts:
        scene.collection.objects.link(o)
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    o=bpy.context.object
    o.name=name
    o.data.name=name
    bpy.ops.object.material_slot_remove_unused()
    pts=[Vector(p) for p in o.bound_box]
    lo=Vector([min(v[i] for v in pts) for i in range(3)])
    hi=Vector([max(v[i] for v in pts) for i in range(3)])
    mid=(hi+lo)/2
    if name in ['Operator','Runner','Brute','Spitter','Leaper']:mid.z=lo.z
    scale=size/(hi.z-lo.z if name in ('Operator','Brute') else max(hi-lo))
    o.data.transform(Matrix.Scale(scale,4)@Matrix.Translation(-mid))
    o.data.update()
    # Reduce source maps for the 3/4 camera. Retain the original UVs and tangent-space material.
    for image in bpy.data.images:
        if max(image.size)>1024:
            ratio=1024/max(image.size)
            image.scale(*[max(1,round(n*ratio)) for n in image.size])
    if name=='Operator':
        dec=o.modifiers.new('Gameplay','DECIMATE')
        dec.ratio=.42
        bpy.ops.object.modifier_apply(modifier=dec.name)
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,
                              export_cameras=False,export_lights=False,export_animations=False,
                              export_image_format='JPEG',export_jpeg_quality=87)
    print('BAKED',name,len(o.data.polygons),[round(x,3) for x in o.dimensions],flush=True)
