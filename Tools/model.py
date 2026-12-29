"""Model game pieces in metres. Blender 4.5, +X forward, Z up."""
import bpy
import math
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

color('Twill',(.10,.135,.087),.8)
color('Cordura',(.24,.215,.126),.74)
color('Plate',(.055,.067,.059),.42,.3)
color('Black',(.019,.022,.026),.54)
color('Graphite',(.065,.073,.079),.32,.68)
color('BrightSteel',(.185,.2,.205),.28,.8)
color('Webbing',(.39,.31,.16),.69)
color('Visor',(.015,.083,.087),.13,.37)
color('UnitMark',(.74,.87,.79),.35,0,.32)
color('LED',(.25,.97,.98),.22,0,3)
color('Amber',(1,.35,.027),.26,0,4)
color('Raw',(.285,.034,.023),.32)
color('Fascia',(.54,.155,.095),.28)
color('Pallor',(.55,.38,.31),.39)
color('Tendon',(.56,.415,.295),.51)
color('Chitin',(.084,.022,.018),.28)
color('Ivory',(.71,.55,.348),.32)
color('Sac',(.78,.515,.018),.23,0,.75)
color('Coagulated',(.105,.002,.006),.26)
color('Iris',(1,.048,.009),.2,0,3)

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

def muscle(a,b,w,mat):
    v=Vector(b)-Vector(a)
    o=egg(Vector(a)+v*.5,(w,w*.83,v.length+w*.44),mat)
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()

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
                              export_cameras=False,export_lights=False,export_animations=False)
    print('EXPORTED',name,len(o.data.polygons),[round(x,3) for x in o.dimensions],flush=True)
    clean()

def operator_body():
    egg((0,0,1.19),(.395,.545,.61),'Twill',.16,20)
    box((0,0,1.21),(.375,.51,.5),'Plate',.063,.11)
    box((-.216,0,1.20),(.16,.405,.41),'Cordura',.035,.13)
    for z in [1.09,1.18,1.27]:
        box((-.302,0,z),(.033,.39,.037),'Twill')
    box((-.31,0,1.37),(.03,.24,.051),'UnitMark')
    box((-.235,.18,1.41),(.088,.09,.19),'Black')
    link((-.235,.18,1.48),(-.27,.18,1.76),.008,.004,'Black')
    for s in [-1,1]:
        box((0,s*.175,1.441),(.375,.079,.063),'Webbing',.02,.08)
        egg((.023,s*.289,1.37),(.244,.215,.225),'Twill')
        egg((.014,s*.31,1.41),(.21,.195,.16),'Plate')
        box((.008,s*.322,1.483),(.043,.112,.018),'UnitMark')
        elbow=(.185,s*.313,1.113)
        hand=(.365 if s==1 else .61,.108 if s==1 else .056,1.31)
        muscle((.02,s*.292,1.39),elbow,.177,'Twill')
        egg(elbow,(.154,.159,.162),'Plate')
        muscle(elbow,hand,.137,'Twill')
        egg(hand,(.14,.11,.14),'Black')
        for k in range(3):
            box((.17,s*(.045+k*.077),1.118),(.14,.071,.203),'Cordura',.017,.15)
        box((-.04,s*.289,.949),(.194,.098,.159),'Cordura',.018)
    egg((0,0,.91),(.354,.484,.248),'Twill')
    box((0,0,.997),(.354,.495,.067),'Black',.02)
    link((.02,0,1.36),(.078,0,1.6),.136,.116,'Black')
    egg((.095,0,1.6),(.27,.278,.325),'Black',.17,20)
    egg((.213,0,1.63),(.132,.266,.118),'Visor',.04,18)
    egg((.065,0,1.709),(.388,.349,.269),'Twill',.1,24)
    box((.135,0,1.805),(.154,.044,.038),'UnitMark',.01,.22)
    box((-.099,0,1.729),(.06,.172,.07),'Black')
    box((-.132,0,1.735),(.012,.091,.024),'LED')
    for s in [-1,1]:
        box((.045,s*.155,1.649),(.141,.058,.149),'Plate',.016)
        link((.188,s*.117,1.575),(.255,s*.117,1.54),.048,.044,'Graphite')
    save('Operator')

def boot():
    muscle((0,0,.92),(.12,0,.49),.233,'Twill')
    box((.054,0,.704),(.222,.234,.188),'Cordura',.025,-.18)
    egg((.134,0,.474),(.197,.202,.198),'Plate')
    muscle((.114,0,.464),(-.025,0,.162),.184,'Twill')
    link((-.024,0,.087),(.01,0,.266),.107,.097,'Black')
    box((.041,0,.076),(.34,.181,.14),'Black',.036)
    box((.041,0,.025),(.356,.19,.05),'Plate',.012)
    save('Boot')

def weapon(i):
    # Grip at origin, muzzle on +X.
    barrel=[.21,.69,.535,.744,.64][i]
    box((0,0,-.076),(.082,.059,.174),'Black',.01,.19)
    box((.067,0,.035),(.24,.076,.093),'Graphite',.01)
    box((.065,0,.092),(.243,.073,.025),'BrightSteel')
    if i==0:
        link((.161,0,.045),(.219,0,.045),.024,.024,'Black')
        box((.159,0,.114),(.029,.013,.024),'Amber')
    else:
        box((-.173,0,.04),(.24,.066,.079),'Graphite',.012)
        box((-.288,0,.002),(.064,.087,.164),'Black',.013)
        if i==3:
            for j in range(6):
                a=pi*j/3
                link((.088,0,.03),(.18,.092*cos(a),.03+.092*sin(a)),.044,.034,'Black')
                link((.18,.092*cos(a),.03+.092*sin(a)),(barrel,.092*cos(a),.03+.092*sin(a)),.027,.027,'BrightSteel')
            for pos in [.18,.31,.635]:
                link((pos,0,.03),(pos+.059,0,.03),.134,.134,'Graphite',20)
            link((.061,-.14,-.066),(.061,.14,-.066),.138,.138,'Plate',20)
        elif i==4:
            link((-.41,0,.1),(.64,0,.1),.093,.103,'Twill',20)
            for x in [-.42,-.22,.31,.56]:
                link((x,0,.1),(x+.061,0,.1),.115,.115,'Black',20)
            link((.63,0,.1),(.823,0,.1),.095,.008,'Cordura',16)
            link((.48,0,.1),(.51,0,.1),.111,.111,'Amber')
        else:
            link((.16,0,.06),(barrel,0,.06),.033,.021,'BrightSteel')
            box((.282,0,.02),(.26,.093,.092),'Cordura' if i==1 else 'Black',.009)
            for k in range(8):
                box((.175+.031*k,0,.036),(.012,.104,.116),'Graphite')
            if i==1:
                link((.15,0,-.012),(.574,0,-.012),.027,.027,'Black')
            else:
                box((.13,0,-.096),(.095,.059,.208),'Plate',.011,-.18)
                box((.038,0,.126),(.112,.06,.052),'Black')
                link((-.053,0,.161),(.127,0,.161),.039,.039,'Graphite')
                link((.127,0,.161),(.133,0,.161),.033,.033,'Visor')
    save(['Sidearm','PumpGun','Carbine','Rotary','Launcher'][i])

operator_body()
boot()
for index in range(5): weapon(index)

def mutant(kind):
    big=kind=='Brute'
    sick=kind=='Spitter'
    jumper=kind=='Leaper'
    skin='Raw' if big or jumper else 'Pallor'
    z=.83 if big else .54 if not sick else .65
    w=.91 if big else .485
    egg((-.065,0,z),(.925,w,.495 if not big else .845),skin,-.29,16)
    egg((-.359,0,z-.13),(.392,w*.79,.39),skin)
    egg((.204,0,z+.079),(.561,w*1.17,w*.94),skin,.19,16)
    for s in [-1,1]:
        muscle((-.382,s*w*.323,z-.106),(.231,s*w*.33,z+.167),w*.4,'Fascia')
        for k in range(5):
            x=-.25+.079*k
            link((x,s*.079,z+w*.43+x*.38),(x+.135,s*w*.537,z-.023+x*.3),.038,.017,'Tendon')
        egg((.207,s*w*.474,z+.041),(.399,w*.515,w*.635),skin,.24)
        if big:
            muscle((.17,s*.186,1.128),(.031,s*.634,1.047),.395,'Raw')
            for n in range(3):
                x=.03+.095*n
                link((x,s*.537,1.163),(x-.134,s*.643,1.445-n*.075),.077,.002,'Chitin')
    for k in range(8):
        x=-.411+.095*k
        h=z+w*.494+x*.32
        egg((x,0,h),(.132,.126,.112),'Chitin' if big else 'Tendon')
        if jumper or big: link((x,0,h),(x-.21,0,h+.297),.061,.001,'Ivory')
    if sick:
        for i in range(3):
            egg((-.222+.155*i,0,z+.255),(.378,.582,.48),'Sac')
            for s in [-1,1]:
                link((-.219+.155*i,0,z+.506),(-.131+.155*i,s*.312,z+.291),.029,.023,'Raw')
    egg((.441,0,z-.011),(.428,.345,.33),'Chitin' if jumper else skin,.3)
    egg((.565,0,z-.104),(.243,.28,.218),'Coagulated')
    egg((.508,0,z-.19),(.335,.243,.108),skin,.41)
    for s in [-1,1]:
        for k in range(3):
            egg((.563-k*.061,s*(.092+.021*k),z+.048),(.047,.044,.044),'Iris',0,8)
            link((.64-k*.062,s*.106,z-.039),(.68-k*.066,s*.112,z-.133),.026,.001,'Ivory',6)
        link((.448,s*.136,z-.161),(.729,s*.18,z-.062),.043,.003,'Ivory')
    if sick: egg((.466,0,z-.26),(.332,.376,.326),'Sac')
    save(kind)

def limb(name,front,big):
    # Origin is the attachment point, runtime swings about lateral axis.
    d=1.64 if big else 1
    skin='Raw' if big else 'Pallor'
    knee=Vector((-.131 if front else .159,.058,-.227))*d
    ankle=Vector((.142 if front else -.157,.091,-.487 if front else -.335))*d
    muscle((0,0,0),knee,.216*d,skin)
    egg(knee,(.167*d,.172*d,.159*d),'Chitin')
    muscle(knee,ankle,(.204 if big else .136)*d,'Fascia')
    link(knee+Vector((.053,0,0)),ankle,.048*d,.028*d,'Tendon')
    egg(ankle,(.163*d,.152*d,.11*d),skin)
    for i in range(-1,2):
        link(ankle+Vector((.019,i*.035,0))*d,ankle+Vector((.196,i*.083,-.052))*d,.037*d,.001,'Ivory',7)
    save(name)
for kind in ['Runner','Brute','Spitter','Leaper']: mutant(kind)
for big in [False,True]:
    for front in [False,True]:
        limb(('Heavy' if big else 'Pale')+('Fore' if front else 'Hind'),front,big)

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
prop('flood_lights','floor_double_a','WorkLight')
prop('old_military_crate','_a','DepotCrate')
prop('modular_industrial_pipes_01','pipe01','Pipe')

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
