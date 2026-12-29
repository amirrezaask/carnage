"""Small instanced splashes, severed pieces, spent casings and muzzle flash."""
from pathlib import Path
import bpy, math, random, bmesh
from mathutils import Vector
from math import sin,cos,tau
rng=random.Random(236)
folder=Path(__file__).resolve().parents[1]/'Intermediate'/'Exchange'
def material(name,col,rough=.35,emission=0,metal=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*col,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    if emission:
        p.inputs['Emission Color'].default_value=(*col,1)
        p.inputs['Emission Strength'].default_value=emission
    return m
def save(name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
    if len(bpy.context.selected_objects)>1:bpy.ops.object.join()
    o=bpy.context.object
    o.name=name
    o.data.name=name
    bpy.ops.object.transform_apply(location=True,scale=True,rotation=True)
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+'.glb')),export_format='GLB',use_selection=True,
                              export_cameras=False,export_lights=False,export_animations=False)
    bpy.ops.object.delete(use_global=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
for name,col in [('Pool',(.204,.004,.009)),('Ichor',(.684,.628,.016))]:
    vertices=[]
    faces=[]
    for i in range(56):
        a=rng.uniform(-1.3,1.3)
        r=rng.uniform(.36,1.16)
        x,y=(0,0) if not i else (r*cos(a),r*sin(a)*.67)
        rx,ry=(.585,.435) if not i else (rng.uniform(.009,.058),rng.uniform(.006,.031))
        n=76 if i==0 else 6
        start=len(vertices)
        vertices.append((x,y,.001))
        for k in range(n):
            angle=tau*k/n
            f=rng.uniform(.79,1.16)+(.17*sin(5*angle) if not i else 0)
            vertices.append((x+rx*f*cos(angle),y+ry*f*sin(angle),.0002))
            faces.append((start,start+1+k,start+1+(k+1)%n))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    mesh.materials.append(material(name,col,.138,.26 if name=='Ichor' else 0))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name,mesh))
    save(name)
for name,c,glow in [('Muzzle',(1,.41,.057),12),('Spark',(1,.77,.32),8)]:
    mat=material(name,c,.3,glow)
    for i in range(9 if name=='Muzzle' else 1):
        a=i*tau/8
        tip=Vector((.56,0,0)) if i==0 else Vector((.195,.214*cos(a),.214*sin(a)))*rng.uniform(.6,1.4)
        bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=.079 if name=='Muzzle' else .008,radius2=.001,
            depth=tip.length,location=tip/2)
        o=bpy.context.object
        o.rotation_euler=tip.to_track_quat('Z','Y').to_euler()
        o.data.materials.append(mat)
    save(name)
bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=.009,depth=.044)
bpy.context.object.data.materials.append(material('Spent',(.66,.411,.073),.22,0,.81))
save('Case')
# Preserve the original material detail on the runner’s cut jaw and foreleg.
for name,axis,point in [('Jaw',(1,0,0),(.392,0,0)),('Foreleg',(0,1,-.28),(.141,.246,.253))]:
    bpy.ops.import_scene.gltf(filepath=str(folder/'Runner.glb'))
    o=bpy.context.selected_objects[0]
    bpy.context.view_layer.objects.active=o
    bm=bmesh.new()
    bm.from_mesh(o.data)
    result=bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
         plane_co=point,plane_no=axis,dist=.0001,clear_inner=True)
    cut=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid]
    o.data.materials.append(material('Exposed',(.283,.007,.012),.22))
    if cut:
        for f in bmesh.ops.holes_fill(bm,edges=cut,sides=0)['faces']:f.material_index=len(o.data.materials)-1
    bm.to_mesh(o.data)
    bm.free()
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS')
    o.location=(0,0,0)
    dec=o.modifiers.new('Debris','DECIMATE')
    dec.ratio=.22
    bpy.ops.object.modifier_apply(modifier=dec.name)
    save(name)
