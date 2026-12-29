"""Normalize licensed GLBs and sample posed geometry for instanced crowds."""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector, Matrix
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'Tools'))
from pose import pose,chains

out=root/'Intermediate'/'Exchange'
out.mkdir(parents=True,exist_ok=True)
sizes={'Operator':1.85,'Runner':1.77,'Brute':2.47,'Leaper':2.12,'Spitter':2.63,
       'Carbine':1.005,'Sidearm':.206,'Rotary':1.13,'PumpGun':1.058,'Launcher':1.27}
angles={'Operator':90,'Brute':90,'Runner':90,'Spitter':90,'Leaper':90,
        'Sidearm':90,'Rotary':90,'Carbine':-90,'PumpGun':0,'Launcher':0}
count=12

def bake(name,sources,transform):
    parts=[]
    deps=bpy.context.evaluated_depsgraph_get()
    for base in sources:
        if base.type!='MESH' or base.name.startswith('Icosphere') or not base.material_slots:continue
        material=base.material_slots[0].material
        if not material or material.name in ('fsb_patch','material_0','Null.001','Krinkov'):continue
        if name=='Operator' and base.name=='Object_137':continue
        obj=base.evaluated_get(deps)
        data=bpy.data.meshes.new_from_object(obj,preserve_all_data_layers=True,depsgraph=deps)
        data.transform(transform@obj.matrix_world)
        parts.append(bpy.data.objects.new('Baked',data))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        bpy.context.scene.collection.objects.link(o)
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    o=bpy.context.object
    bpy.ops.object.material_slot_remove_unused()
    return o

def export(name,objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,
                              export_cameras=False,export_lights=False,export_animations=False,
                              export_image_format='JPEG',export_jpeg_quality=87)

for name,size in sizes.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'Art'/'Cast'/(name+'.glb')))
    scene=bpy.context.scene
    sources=list(scene.objects)
    arm=next((o for o in sources if o.type=='ARMATURE'),None)
    base=Matrix.Rotation(math.radians(angles[name]),4,'Z')
    for image in bpy.data.images:
        if max(image.size)>1024:
            ratio=1024/max(image.size)
            image.scale(*[max(1,round(n*ratio)) for n in image.size])
    moving=[]
    for frame in range(-1,count if arm else 0):
        scene.frame_set(1)
        if arm and name in chains:
            pose(arm,name,2*math.pi*frame/count if frame>=0 else None)
        o=bake(name,sources,base)
        if frame==-1:
            pts=[Vector(p) for p in o.bound_box]
            lo=Vector([min(v[i] for v in pts) for i in range(3)])
            hi=Vector([max(v[i] for v in pts) for i in range(3)])
            mid=(hi+lo)/2
            if arm:mid.z=lo.z
            if name=='Operator':mid.x=mid.y=0
            scale=size/(hi.z-lo.z if name in ('Operator','Brute') else max(hi-lo))
            normalization=Matrix.Scale(scale,4)@Matrix.Translation(-mid)
        o.data.transform(normalization)
        o.data.update()
        if arm:
            # Ground each stance. Preserve the source’s lateral movement.
            floor=min(v.co.z for v in o.data.vertices)
            o.data.transform(Matrix.Translation((0,0,-floor)))
        if name in ['Operator','Leaper','Runner','Spitter']:
            dec=o.modifiers.new('Gameplay','DECIMATE')
            dec.ratio={'Operator':.61,'Leaper':.235,'Runner':.44,'Spitter':.67}[name]
            bpy.ops.object.modifier_apply(modifier=dec.name)
        bpy.context.view_layer.update()
        key=name if frame<0 else f'{name}_Stride{frame:02d}'
        o.name=key
        o.data.name=key
        if frame==-1:export(name,[o])
        else:moving.append(o)
        print('BAKED',key,len(o.data.polygons),[round(x,3) for x in o.dimensions],flush=True)
    if moving:export(name+'Motion',moving)
