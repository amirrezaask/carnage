"""Offline look development with the same meshes as the live game."""
import bpy, math, sys, random
from mathutils import Vector
from pathlib import Path
random.seed(31)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
root=Path(__file__).resolve().parents[1]
parts={}
for path in sorted((root/'Intermediate'/'Exchange').glob('*.glb')):
    if path.stem.endswith('Motion') or path.stem in ('Remains','Plate','Mask'): continue
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects=[o for o in bpy.context.selected_objects if o.type=='MESH']
    assert len(objects)==1
    parts[path.stem]=objects[0].data
    for o in list(scene.objects): bpy.data.objects.remove(o,do_unlink=True)

def place(name,p,yaw=0,pitch=0,scale=1):
    o=bpy.data.objects.new(name,parts[name])
    scene.collection.objects.link(o)
    o.location=p
    o.rotation_euler=(0,pitch,yaw)
    o.scale=(scale,)*3
    return o

def light(pos,rgb,power,size):
    source=bpy.data.lights.new('Light','POINT')
    source.energy=power
    source.color=rgb
    source.shadow_soft_size=size
    o=bpy.data.objects.new('Light',source)
    scene.collection.objects.link(o)
    o.location=pos

for i in range(-5,5):
    for j in range(-5,5):
        place('Deck',(i*4+2,j*4+2,0),random.randrange(4)*math.pi/2)
for i in range(-4,4):
    for x in (-5.35,5.35):place('Drain',(x,4*i+2,0))
for i in range(-3,3):
    for side in [0,1]:
        k=i*6+3
        place('Turbine',(12,k,0) if not side else (k,12,0),side*math.pi/2)
        for z in [3.71,4.35]:
            place('Pipe',(11.23,k-2.95,z) if not side else (k-2.95,11.23,z),-math.pi/2 if not side else 0,math.pi/2,4.7)
        lamp=(10.45,k-2.76,2.52) if not side else (k-2.76,10.45,2.52)
        light(lamp,(1,.379,.096),275,.54)
        if i%2==0:
            place('DepotCrate',(10.1,k,0) if not side else (k,10.1,0),side*1.6,0,1.52)
            place('WorkLight',(10.1,k,.46) if not side else (k,10.1,.46),1.2+side*1.57,0,1.52)
            light((9.51,k,.95) if not side else (k,9.51,.95),(1,.46,.17),156,.25)
place('Zone',(3.17,-3.87,.007),0,0,.84)
place('Operator',(0,0,.012),-1.024)
yaw=-1.024
place('Carbine',(.37*math.cos(yaw)+.06*math.sin(yaw), .37*math.sin(yaw)-.06*math.cos(yaw), 1.462), yaw)
used=[]
for i in range(120):
    a=random.random()*math.tau
    t=random.uniform(6.7,14.4)
    x,y=math.cos(a)*t,math.sin(a)*t
    if max(x,y)>9.86 or abs(x+y)>15.8 or (x<-4 and y<-1):continue
    name=random.choices(['Runner','Brute','Spitter','Leaper','Stalker','Stinger','Ravager','Bellower'],
                        [.37,.11,.08,.08,.12,.08,.09,.07])[0]
    r={'Runner':.66,'Brute':1.04,'Spitter':1,'Leaper':1,
       'Stalker':.82,'Stinger':1.12,'Ravager':1.3,'Bellower':1.16}[name]
    if any((u-x)**2+(v-y)**2<(rr+r)**2 for u,v,rr in used):continue
    used.append((x,y,r))
    place(name,(x,y,.04),a+math.pi+random.uniform(-.17,.17),0,random.uniform(.91,1.09))
light((-.83,-1.62,4.7),(.64,.82,1),975,1.17)
light((-6.6,2.6,3.8),(1,.239,.062),382,1.36)
light((3,4.3,6.7),(.38,.67,1),830,1.8)
light((-.05,-8,3.7),(.38,.57,1),295,.81)
light((7,-6,5.8),(.38,.57,1),568,1.58)
light((-8,-6,5.8),(.38,.57,1),568,1.58)
light((1.22,-.035,1.44),(1,.455,.12),64,.31)

def weather():
    mat=bpy.data.materials.new('Steam')
    mat.use_nodes=True
    nt=mat.node_tree
    nt.nodes.clear()
    def node(k): return nt.nodes.new('ShaderNode'+k)
    def wire(a,k,b,l):nt.links.new(a.outputs[k],b.inputs[l])
    out=node('OutputMaterial')
    vol=node('VolumeScatter')
    vol.inputs['Color'].default_value=(.53,.61,.72,1)
    tex=node('TexCoord')
    noise=node('TexNoise')
    noise.inputs['Scale'].default_value=4.2
    noise.inputs['Detail'].default_value=4.1
    noise.inputs['Distortion'].default_value=.73
    wire(tex,'Generated',noise,'Vector')
    dist=node('VectorMath')
    dist.operation='DISTANCE'
    dist.inputs[1].default_value=(.5,.5,.5)
    wire(tex,'Generated',dist,0)
    sub=node('Math')
    sub.operation='SUBTRACT'
    wire(noise,'Fac',sub,0)
    wire(dist,'Value',sub,1)
    ramp=node('MapRange')
    ramp.inputs['From Min'].default_value=.121
    ramp.inputs['From Max'].default_value=.554
    ramp.inputs['To Max'].default_value=.79
    wire(sub,0,ramp,'Value')
    wire(ramp,'Result',vol,'Density')
    wire(vol,0,out,'Volume')
    bpy.ops.mesh.primitive_cube_add(size=1,location=(9.79,4.8,1.34))
    cloud=bpy.context.object
    cloud.scale=(4.34,11.43,4.12)
    cloud.data.materials.append(mat)
    for x,y,z in [(9,-3,1.1),(2,9.89,1.51),(-6,9.89,.79),(-8,-6,.12)]:
        clone=cloud.copy()
        clone.location=(x,y,z)
        if y>8:clone.rotation_euler.z=math.pi/2
        scene.collection.objects.link(clone)
    rain=bpy.data.curves.new('Rain','CURVE')
    rain.dimensions='3D'
    rain.bevel_depth=.0021
    rain.bevel_resolution=0
    rain_obj=bpy.data.objects.new('Downpour',rain)
    scene.collection.objects.link(rain_obj)
    water=bpy.data.materials.new('Rain')
    water.use_nodes=True
    shader=water.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(.37,.52,.65,1)
    shader.inputs['Emission Color'].default_value=(.16,.22,.29,1)
    shader.inputs['Emission Strength'].default_value=.53
    rain.materials.append(water)
    for i in range(4000):
        x,y,z=random.uniform(-15,12),random.uniform(-15,12),random.uniform(.4,7)
        length=random.uniform(.12,.46)
        s=rain.splines.new('POLY')
        s.points.add(1)
        s.points[0].co=(x,y,z,1)
        s.points[1].co=(x-.06,y-.01,z-length,1)
        s.points[0].radius=.17
weather()
world=bpy.data.worlds.new('Night')
scene.world=world
world.color=(.119,.135,.175)
camera=bpy.data.cameras.new('Play')
camera.type='ORTHO'
camera.ortho_scale=30.5
cam=bpy.data.objects.new('Play',camera)
scene.collection.objects.link(cam)
cam.location=(-23,-23,34.4)
cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera=cam
scene.render.engine='CYCLES'
scene.cycles.samples=22
scene.cycles.use_denoising=True
scene.cycles.max_bounces=3
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.render.filepath=str(root/'Intermediate'/'Study.png')
scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/"Intermediate"/"StormYard.blend"),compress=True)
if "--save-only" in sys.argv: sys.exit(0)
bpy.ops.render.render(write_still=True)
