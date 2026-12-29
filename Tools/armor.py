"""Crop and normalize licensed armor for common use on all eight rigs."""
from pathlib import Path
from math import pi

import bpy
import bmesh
from mathutils import Matrix, Vector

root=Path(__file__).resolve().parents[1]
for name in ['Plate','Mask']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'Art'/'Cast'/(name+'.glb')))
    objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    obj.name=obj.data.name=name
    obj.data.transform(Matrix.Rotation(pi/2,4,'Z')@obj.matrix_world)
    obj.parent=None
    obj.matrix_world=Matrix.Identity(4)
    if name=='Plate':
        # Retain the collar, breastplate and back unit. Remove both sleeves.
        bm=bmesh.new()
        bm.from_mesh(obj.data)
        for side in (-1,1):
            bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                plane_co=(0,.285*side,0),plane_no=(0,side,0),dist=.0001,clear_outer=True)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        bm.to_mesh(obj.data)
        bm.free()
    obj.data.update()
    bpy.context.view_layer.update()
    # A reusable unit volume. Restore the proportions at each socket in Three.js.
    low=Vector(obj.bound_box[0])
    high=Vector(obj.bound_box[6])
    measure=high-low
    print(name,measure,flush=True)
    norm=Matrix.Diagonal([1/k for k in measure]+[1.])
    obj.data.transform(norm@Matrix.Translation(-(high+low)*.5))
    obj.data.calc_loop_triangles()
    reduce=obj.modifiers.new('Field kit','DECIMATE')
    reduce.ratio=min(1.,(3800 if name=='Plate' else 2250)/len(obj.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    bpy.ops.object.material_slot_remove_unused()
    for im in bpy.data.images:
        if max(im.size)>512:
            ratio=512/max(im.size)
            im.scale(*[max(1,round(n*ratio)) for n in im.size])
    bpy.ops.export_scene.gltf(filepath=str(root/'Intermediate'/'Exchange'/(name+'.glb')),
        export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,
        export_animations=False,export_image_format='JPEG',export_jpeg_quality=92)
