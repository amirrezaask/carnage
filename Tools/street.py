"""Prepare the distributable city kit in Blender 4.5 from licensed sources.

Run with -P Tools/street.py -- SOURCE. SOURCE/catalog holds the original GLBs
named for the first seven characters of their Sketchfab IDs (Art/README.md).
SOURCE/asphalt_02 holds the 2K Poly Haven maps. Normal builds use the prepared
GLB directly, so they don't need network access or the original downloads.
"""
import math
from pathlib import Path
import sys
import bpy
from mathutils import Matrix, Vector

root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[sys.argv.index('--')+1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
kit=[]


def reduce_maps(images,limit):
    for image in images:
        longest=max(image.size)
        if longest>limit:
            image.scale(*(max(1,round(n*limit/longest)) for n in image.size))


def import_prop(uid,parts,limit):
    """Apply hierarchical transforms once so the renderer can instance each part."""
    images=set(bpy.data.images)
    objects=set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source/'catalog'/(uid+'.glb')))
    reduce_maps(set(bpy.data.images)-images,limit)
    imported=set(scene.objects)-objects
    meshes=sorted((o for o in imported if o.type=='MESH'),key=lambda o:o.name)
    for name,prefix,dimension,turn,ratio in parts:
        rotation=Matrix.Rotation(math.radians(turn),4,'Z')
        selected=[o for o in meshes if o.name.startswith(prefix)]
        if name=='Gunship':
            # The cabin remains opaque at gameplay scale.
            selected=[o for o in selected if not o.name.startswith('cockpit_i')]
        bpy.ops.object.select_all(action='DESELECT')
        for o in selected:
            transform=rotation@o.matrix_world
            o.parent=None
            o.matrix_world=Matrix.Identity(4)
            o.data=o.data.copy()
            o.data.transform(transform)
            o.select_set(True)
            imported.remove(o)
        obj=selected[0]
        bpy.context.view_layer.objects.active=obj
        if len(selected)>1:
            bpy.ops.object.join()
        bpy.ops.object.material_slot_remove_unused()
        points=[v.co for v in obj.data.vertices]
        low=Vector(map(min,zip(*points)))
        high=Vector(map(max,zip(*points)))
        center=(low+high)*.5
        center.z=low.z
        obj.data.transform(Matrix.Scale(dimension/max(high-low),4)@Matrix.Translation(-center))
        obj.name=obj.data.name=name
        if ratio<1:
            mod=obj.modifiers.new('Street distance','DECIMATE')
            mod.ratio=ratio
            bpy.ops.object.modifier_apply(modifier=mod.name)
        for material in obj.data.materials:
            node=material.node_tree.nodes.get('Principled BSDF')
            if not node:continue
            socket=node.inputs['Alpha']
            for link in list(socket.links):
                material.node_tree.links.remove(link)
            socket.default_value=1
        kit.append(obj)
        bpy.context.view_layer.update()
        print('PREPARED',name,tuple(round(n,3) for n in obj.dimensions))
    for obj in imported:
        bpy.data.objects.remove(obj,do_unlink=True)


import_prop('701066d',[('Sedan','default002',4.38,90,1),('Wagon','default001',4.38,90,1)],768)
import_prop('184d70c',[('Tenement','',9.6,0,.68)],384)
import_prop('0ab5415',[('Rubble','',2.2,0,.5)],512)
import_prop('1d74e6c',[('Hydrant','',.94,0,.7)],384)
import_prop('f77c43a',[('Bin','',2.1,0,1)],384)
import_prop('d8a64bf',[('Signal','',.94,90,1)],384)
import_prop('f656119',[('Lantern','',4.1,0,.53)],256)
import_prop('86d336e',[('Gunship','',5.75,90,.52)],384)

# Shared six-metre road patch. Paint and rain use continuous world coordinates.
bpy.ops.mesh.primitive_plane_add(size=6)
asphalt=bpy.context.object
asphalt.name=asphalt.data.name='Asphalt'
mat=bpy.data.materials.new('Mercer')
mat.use_nodes=True
asphalt.data.materials.append(mat)
nodes=mat.node_tree.nodes
links=mat.node_tree.links
shader=nodes.get('Principled BSDF')
for key,input_name,size in [('Diffuse','Base Color',1536),('Rough','Roughness',768),('nor_gl','Normal',1536)]:
    texture=nodes.new('ShaderNodeTexImage')
    texture.image=bpy.data.images.load(str(source/'asphalt_02'/(key+'.jpg')))
    if key!='Diffuse':
        texture.image.colorspace_settings.name='Non-Color'
    reduce_maps([texture.image],size)
    output=texture.outputs['Color']
    if key=='nor_gl':
        normal=nodes.new('ShaderNodeNormalMap')
        links.new(output,normal.inputs['Color'])
        output=normal.outputs['Normal']
    links.new(output,shader.inputs[input_name])
kit.append(asphalt)
bpy.ops.object.select_all(action='DESELECT')
for obj in kit:obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(root/'Art'/'Street.glb'),export_format='GLB',use_selection=True,
                          export_cameras=False,export_lights=False,export_animations=False,
                          export_image_format='JPEG',export_jpeg_quality=86)
