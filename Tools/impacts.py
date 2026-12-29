"""Bake spent brass, flashes, exposed tissue and severed creature sections."""
from pathlib import Path
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

rng=random.Random(236)
folder=Path(__file__).resolve().parents[1]/'Intermediate'/'Exchange'
bpy.ops.wm.read_factory_settings(use_empty=True)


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
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+'.glb')),export_format='GLB',use_selection=True,
                              export_cameras=False,export_lights=False,export_animations=False)


mat=material('Fire',(1,.41,.057),.3,12)
for i in range(9):
    a=i*math.tau/8
    tip=Vector((.56,0,0)) if i==0 else Vector((.195,.214*math.cos(a),.214*math.sin(a)))*rng.uniform(.6,1.4)
    bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=.079 if not i else .008,radius2=.001,
        depth=tip.length,location=tip/2)
    o=bpy.context.object
    o.rotation_euler=tip.to_track_quat('Z','Y').to_euler()
    o.data.materials.append(mat)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,scale=True,rotation=True)
save('Muzzle')
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=.009,depth=.044)
bpy.context.object.data.materials.append(material('Spent',(.66,.411,.073),.22,0,.81))
save('Case')
bpy.ops.object.delete(use_global=False)

flesh=material('Tissue',(.52,.004,.012),.21,.045)
marrow=material('Marrow',(.72,.49,.33),.47)
parts=[]


def section(source,kind,index,axis,limits):
    """Split the actual posed body on its long axis, retaining UVs on the hide."""
    o=bpy.data.objects.new(f'{kind}_Part{index}',source.data.copy())
    o.data.name=o.name
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=o
    o.select_set(True)
    raw=len(o.data.materials)
    o.data.materials.append(flesh)
    o.data.materials.append(marrow)
    bm=bmesh.new()
    bm.from_mesh(o.data)
    for bound,keep in zip(limits,[1,-1]):
        if bound is None:continue
        point=Vector((0,0,0))
        point[axis]=bound
        normal=Vector((.12,.08,1.)) if axis==2 else Vector((1.,.11,-.04))
        normal*=keep
        result=bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
             plane_co=point,plane_no=normal,dist=.0001,clear_inner=True)
        cut=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid]
        if cut:
            for f in bmesh.ops.holes_fill(bm,edges=cut,sides=0)['faces']:
                f.material_index=raw
            # Break up the cut edge and raise several jagged ridges around it.
            for v in set(v for e in cut if e.is_valid for v in e.verts):
                v.co[axis]+=rng.uniform(-.041,.041)
    bm.to_mesh(o.data)
    bm.free()
    dec=o.modifiers.new('Debris','DECIMATE')
    o.data.calc_loop_triangles()
    dec.ratio=min(1.,790/max(1,len(o.data.loop_triangles)))
    bpy.ops.object.modifier_apply(modifier=dec.name)
    bm=bmesh.new()
    bm.from_mesh(o.data)
    # Highlight raw cross sections with wet lobes and a few exposed bone ends.
    for bound,sign in zip(limits,[-1,1]):
        if bound is None:continue
        span=.29 if axis==2 else .17
        if axis==2:
            core=Vector((-.41 if kind=='Bellower' else -.06,0,bound))
        else:
            heights={'Runner':.59,'Spitter':.48,'Leaper':.67,'Stalker':1.07,'Stinger':.34,'Ravager':.74,
                     'Hound':.63,'Weaver':.56}
            core=Vector((bound,0,heights[kind]))
        for j in range(6):
            pos=core+Vector([rng.uniform(-.8,.8)*span for _ in range(3)])
            pos[axis]=core[axis]-.024*sign
            size=span*rng.uniform(.31,.67)
            if j<4:
                verts=bmesh.ops.create_icosphere(bm,subdivisions=1,radius=size)['verts']
                for v in verts:
                    v.co*=rng.uniform(.7,1.25)
                    v.co[axis]*=1.36
                    v.co+=pos
            else:
                direction=Vector((rng.uniform(-.6,.6),rng.uniform(-.6,.6),rng.uniform(-.6,.6)))
                direction[axis]=sign
                orient=direction.to_track_quat('Z','Y').to_matrix().to_4x4()
                frame=Matrix.Translation(pos+direction*size*.48)@orient
                verts=bmesh.ops.create_cone(bm,segments=5,radius1=.042,radius2=.012,
                    depth=size*2.7,cap_ends=True,cap_tris=False,matrix=frame)['verts']
            for v in verts:
                for f in v.link_faces:
                    f.smooth=True
                    f.material_index=raw+int(j>=4)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bmesh.ops.dissolve_degenerate(bm,dist=.00001,edges=list(bm.edges))
    bm.to_mesh(o.data)
    bm.free()
    o.data.validate()
    o.data.update()
    assert not o.data.validate(),o.name
    bpy.context.view_layer.update()
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS')
    o.location=(0,0,0)
    parts.append(o)


for kind,axis,lo,hi in [('Runner',0,-.17,.37),('Brute',2,.95,1.88),
                         ('Spitter',0,.06,.65),('Leaper',0,-.09,.46),
                         ('Stalker',0,-.24,.42),('Stinger',0,-.14,.36),
                         ('Ravager',0,-.10,.85),('Bellower',2,1.26,2.18),
                         ('Hound',0,-.08,.54),('Weaver',0,-.36,.00),
                         ('Husk',2,.51,1.04),('Shade',2,.79,1.47)]:
    bpy.ops.import_scene.gltf(filepath=str(folder/(kind+'.glb')))
    source=bpy.context.selected_objects[0]
    # The game resolves these names back to the live actor materials, so
    # the debris file doesn't ship another copy of every creature texture.
    for slot in source.material_slots:
        slot.material=material('Reuse_'+kind+'_'+slot.material.name,(.23,.04,.05))
    for j,limits in enumerate([(None,lo),(lo,hi),(hi,None)]):
        section(source,kind,j,axis,limits)
    bpy.data.objects.remove(source,do_unlink=True)

# Distinct torn tissue shapes, all using the same two small materials.
def fragment(index):
    name=f'Viscera{index}'
    mesh=bpy.data.meshes.new(name)
    mesh.materials.append(flesh)
    mesh.materials.append(marrow)
    bm=bmesh.new()
    if index<2:
        rings=[]
        phase=index*2.7
        length=.48 if not index else .29
        count=16
        for i in range(count+1):
            t=i/count
            a=t*math.tau*(1.16+index*.6)+phase
            pos=Vector((length*(t-.5),.103*math.sin(a),.058*math.cos(a*1.5)))
            tangent=Vector((length,.91*math.cos(a),-.84*math.sin(a*1.5))).normalized()
            normal=tangent.cross(Vector((0,0,1))).normalized()
            side=tangent.cross(normal)
            r=rng.uniform(.022,.048)
            rings.append([bm.verts.new(pos+r*(normal*math.cos(j*math.tau/6)+side*math.sin(j*math.tau/6))) for j in range(6)])
        for left,right in zip(rings,rings[1:]):
            for i in range(6):
                j=(i+1)%6
                bm.faces.new([left[i],left[j],right[j],right[i]]).smooth=True
    for _ in range([2,4,8,5][index]):
        pos=Vector((rng.uniform(-.135,.121),rng.uniform(-.056,.063),rng.uniform(-.04,.054)))
        for v in bmesh.ops.create_icosphere(bm,subdivisions=1,radius=rng.uniform(.041,.114))['verts']:
            v.co.x*=rng.uniform(.8,1.52)
            v.co.z*=rng.uniform(.71,1.18)
            v.co+=pos
            for f in v.link_faces:f.smooth=True
    if index==3:
        for i in range(3):
            transform=Matrix.Translation((.038*i,.06*i-.05,.024))@Matrix.Rotation(1.25+i*.16,4,'Y')
            vs=bmesh.ops.create_cone(bm,segments=5,radius1=.036,radius2=.007,
                depth=.44-i*.062,cap_ends=True,cap_tris=True,matrix=transform)['verts']
            for v in vs:
                for f in v.link_faces:f.material_index=1
    bm.to_mesh(mesh)
    bm.free()
    organ=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(organ)
    parts.append(organ)


for i in range(4):fragment(i)
bpy.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=parts[-1]
save('Remains')
