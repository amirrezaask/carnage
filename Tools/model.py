"""Model game pieces in metres. Blender 4.5, +X forward, Z up."""
import bpy
import math
import sys
from mathutils import Vector
from pathlib import Path
from math import sin, cos, pi

art = Path(__file__).resolve().parents[1] / 'Art'
out = art.parent/'Intermediate'/'Exchange'
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}
def color(name, rgb, rough=.42, metal=0, glow=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    m.diffuse_color=(*rgb,1)
    p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if glow:
        p.inputs['Emission Color'].default_value=m.diffuse_color
        p.inputs['Emission Strength'].default_value=glow
    mats[name]=m
    return m

color('Plate',(.055,.067,.059),.42,.3)
color('Black',(.019,.022,.026),.54)
color('Graphite',(.065,.073,.079),.32,.68)
color('BrightSteel',(.185,.2,.205),.28,.8)
color('Webbing',(.39,.31,.16),.69)
color('Visor',(.015,.083,.087),.13,.37)
color('UnitMark',(.74,.87,.79),.35,0,.32)
color('LED',(.25,.97,.98),.22,0,3)
color('Amber',(1,.35,.027),.26,0,4)
def finish(mat):
    o=bpy.context.object
    o.data.materials.append(mats[mat])
    return o

def box(p,d,mat,bevel=.004,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p)
    o=finish(mat)
    o.dimensions=d
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.y=angle
    if bevel:
        b=o.modifiers.new('Rim','BEVEL')
        b.width=min(bevel,min(d)*.24)
        b.segments=2
        b.harden_normals=True
        bpy.ops.object.modifier_apply(modifier=b.name)
    return o

def egg(p,d,mat,tilt=0,detail=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=detail,ring_count=detail//2+1,radius=.5,location=p)
    o=finish(mat)
    o.scale=d
    o.rotation_euler.y=tilt
    for f in o.data.polygons: f.use_smooth=True
    return o

def link(a,b,r,s,mat,n=10):
    v=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=s,depth=v.length,location=Vector(a)+v*.5)
    o=finish(mat)
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    for f in o.data.polygons: f.use_smooth=len(f.vertices)==4
    return o

def clean():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

def save(name):
    bpy.ops.object.select_all(action='DESELECT')
    parts=[o for o in bpy.context.scene.objects if o.type=='MESH']
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    o=bpy.context.object
    o.name=name
    o.data.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.object.material_slot_remove_unused()
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,
                              export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_cameras=False,export_lights=False,export_animations=False)
    print('EXPORTED',name,len(o.data.polygons),[round(x,3) for x in o.dimensions],flush=True)
    clean()

def prop(source,token,name):
    bpy.ops.import_scene.gltf(filepath=str(art/(source+'.glb')))
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH' and token not in o.name:
            bpy.data.objects.remove(o,do_unlink=True)
    objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
    pts=[o.matrix_world@Vector(pt) for o in objs for pt in o.bound_box]
    base=Vector([(max(v[i] for v in pts)+min(v[i] for v in pts))/2 for i in range(2)]+[min(v.z for v in pts)])
    for o in objs:
        transform=o.matrix_world.copy()
        o.parent=None
        transform.translation-=base
        o.matrix_world=transform
    save(name)
def slab():
    m=color('Deck',(.13,.14,.15))
    nt=m.node_tree
    shader=nt.nodes.get('Principled BSDF')
    for key in ['Diffuse','Rough','nor_gl']:
        tex=nt.nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(art/'Surface'/(key+'.jpg')))
        if key!='Diffuse': tex.image.colorspace_settings.name='Non-Color'
        if key=='nor_gl':
            normal=nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(tex.outputs['Color'],normal.inputs['Color'])
            nt.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
        elif key=='Rough':
            # Compress the range for a wet surface, preserve rough aggregate.
            import numpy as np
            data=np.empty(len(tex.image.pixels),dtype='f')
            tex.image.pixels.foreach_get(data)
            data.reshape(-1,4)[:,:3]=np.clip(data.reshape(-1,4)[:,:3]*.56-.075,.095,.48)
            tex.image.pixels.foreach_set(data)
            tex.image.update()
            tex.image.filepath_raw=str(out.parent/'DeckRough.png')
            tex.image.file_format='PNG'
            tex.image.save()
            nt.links.new(tex.outputs['Color'],shader.inputs['Roughness'])
        else:
            nt.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    o=box((0,0,-.077),(3.982,3.982,.154),'Deck',.009)
    for l in o.data.loops:
        v=o.data.vertices[l.vertex_index].co
        o.data.uv_layers.active.data[l.index].uv=(v.x/4+.5,v.y/4+.5)
    save('Deck')
slab()

def metal():
    m=color('Oxide',(.21,.1,.041),.6,.47)
    nt=m.node_tree
    shader=nt.nodes.get('Principled BSDF')
    for key in ['Diffuse','Rough','nor_gl']:
        tex=nt.nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(art/'Oxide'/(key+'.jpg')))
        if key!='Diffuse':tex.image.colorspace_settings.name='Non-Color'
        if key=='nor_gl':
            normal=nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(tex.outputs['Color'],normal.inputs['Color'])
            nt.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
        else:nt.links.new(tex.outputs['Color'],shader.inputs['Base Color' if key=='Diffuse' else 'Roughness'])
metal()
color('Warning',(.62,.324,.033),.51,.24)
color('Cage',(.14,.125,.095),.39,.6)
color('Ceramic',(1,.64,.31),.35,0,9)
color('Stencil',(.515,.516,.46),.67)
def pipe(a,b,r,mat='Oxide',sides=20):
    return link(a,b,r,r,mat,sides)
def ring(p,r,w,mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=48,minor_segments=8,
      location=p,rotation=(0,pi/2,0))
    finish(mat)
def turbine():
    # 6m bay. Faces the open yard along -X.
    box((.49,0,2.77),(1.05,6,5.54),'Graphite',.035)
    box((-.08,0,2.16),(.27,5.52,4.24),'Oxide',.055)
    pipe((-.29,0,2.17),(-.19,0,2.17),1.85,'Black',64)
    for r,w,mat in [(1.87,.179,'Oxide'),(1.685,.044,'Cage'),(1.49,.017,'Cage'),(.47,.042,'Oxide')]:
        ring((-.405,0,2.17),r,w,mat)
    for i in range(24):
        a=i*pi/12
        y,z=1.86*cos(a),2.17+1.86*sin(a)
        pipe((-.617,y,z),(-.532,y,z),.054,'BrightSteel',6)
        if i%2==0:
            blade=box((-.339,.97*cos(a),2.17+.97*sin(a)),(.062,1.31,.288),'Graphite',.021)
            blade.rotation_euler=(a+.18,.135,.021)
    for i in range(-10,11):
        y=i*.148
        d=math.sqrt(1.63**2-y*y)
        pipe((-.48,y,2.17-d),(-.48,y,2.17+d),.012,'Black',6)
    pipe((-.697,0,2.17),(-.32,0,2.17),.391,'Oxide',32)
    pipe((-.737,0,2.17),(-.699,0,2.17),.23,'Graphite',24)
    for s in [-1,1]:
        box((-.24,s*2.83,2.77),(.51,.32,5.54),'Cage',.02)
        for j in range(3):
            y=(2.093+.203*j)*s
            pipe((-.46,y,.06),(-.46,y,4.44),.089,'Oxide' if j!=1 else 'BrightSteel')
            for z in [.49,2.48,3.8]:pipe((-.46,y,z),(-.46,y,z+.09),.121,'Graphite')
        for z in [.16,1.2,3.91]:
            box((-.532,s*2.84,z),(.15,.359,.23),'Graphite')
        box((-.609,s*2.83,2.58),(.201,.239,.65),'Black',.032)
        box((-.724,s*2.83,2.58),(.041,.177,.551),'Ceramic',.01)
        for z in [2.41,2.58,2.75]:
            box((-.748,s*2.83,z),(.013,.201,.015),'Cage')
    for j in range(3):
        z=4.57+.422*j
        pipe((-.37,-3,z),(-.37,3,z),.174,'Oxide' if j!=1 else 'Graphite')
        for y in [-2.64,-.31,1.68]:pipe((-.37,y,z),(-.37,y+.139,z),.219,'Cage')
    box((-.79,0,.137),(1.24,6,.274),'Graphite',.04)
    for j in range(7):
        y=-3+j
        pipe((-1.37,y,.26),(-1.37,y,1.182),.032,'Warning',10)
    for z in [.69,1.18]:pipe((-1.37,-3,z),(-1.37,3,z),.032,'Warning',10)
    save('Turbine')
def drain():
    box((0,0,.007),(.52,4,.013),'Black',0)
    for s in [-1,1]:
        box((.253*s,0,.018),(.052,4,.026),'Oxide')
        box((.194*s,0,.016),(.025,4,.025),'BrightSteel')
    for i in range(36):
        box((0,-1.944+i/9,.021),(.403,.04,.021),'Cage')
    for i in range(4):
        for side in (-1,1): pipe((.254*side,-1.92+i,.028),(.254*side,-1.92+i,.039),.022,'Graphite',6)
    save('Drain')
drain()
def markings():
    for s in [-1,1]:
        box((0,s*1.635,.003),(5.4,.067,.004),'Warning',0)
        box((2.69*s,0,.003),(.067,3.27,.004),'Warning',0)
    for i in range(9):
        b=box((-2.39+i*.577,-1.81,.004),(.302,.236,.004),'Warning',0)
        b.rotation_euler.z=-.49
    bpy.ops.object.text_add(location=(0,0,.005))
    t=finish('Stencil')
    t.data.body='06'
    t.data.size=3.4
    t.data.align_x='CENTER'
    t.data.align_y='CENTER'
    t.data.offset=.029
    bpy.ops.object.convert(target='MESH')
    save('Zone')

# The original yard remains available for the Blender look-development study.
if sys.argv[-1]=='preview':
    prop('flood_lights','floor_double_a','WorkLight')
    prop('old_military_crate','_a','DepotCrate')
    prop('modular_industrial_pipes_01','pipe01','Pipe')
    turbine()
    markings()
