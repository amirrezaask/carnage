"""Offline look development with the same meshes as the live game."""
import bpy, math, sys, random
from mathutils import Vector, Euler
from pathlib import Path
random.seed(31)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
root=Path(__file__).resolve().parents[1]
parts={}
for path in sorted((root/'Intermediate'/'Exchange').glob('*.glb')):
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

def group(x,y,yaw,scale=1):
    def item(name,p,pitch=0):
        pos=Euler((0,0,yaw)).to_matrix()@(Vector(p)*scale)+Vector((x,y,0))
        return place(name,pos,yaw,pitch,scale)
    return item

def monster(name,x,y,yaw,phase):
    big=name=='Brute'
    part=group(x,y,yaw,1.31 if big else 1.09)
    part(name,(0,0,0))
    for side in (-1,1):
        limb='Heavy' if big else 'Pale'
        part(limb+'Fore',(.222,side*(.47 if big else .235),.92 if big else .55),side*phase)
        part(limb+'Hind',(-.34,side*(.28 if big else .17),.64 if big else .39),-side*phase)
def light(pos,rgb,power,size):
    source=bpy.data.lights.new('Light','POINT')
    source.energy=power
    source.color=rgb
    source.shadow_soft_size=size
    o=bpy.data.objects.new('Light',source)
    scene.collection.objects.link(o)
    o.location=pos

for i in range(-4,5):
    for j in range(-4,5):place('Deck',(i*4,j*4,0),random.randrange(4)*math.pi/2)
player=group(.1,-.4,.31)
player('Operator',(0,0,0))
player('Carbine',(.365,.092,1.344))
for s in [-1,1]:player('Boot',(s*.103,s*.14,0))
for i,(x,y) in enumerate([(3.2,.2),(-3.2,2),(.18,3.54),(3.4,2.38),(-4,-2.5),(-1.3,-4.43),(4.7,-2.7),(-1.37,5.2),(6,.25),(-5.4,1.25),(3.3,4.7),(-2.1,3.46),(-4.3,4.14),(5.5,2.42),(-5.8,-1.22),(4.4,-5.7),(-.8,6.6)]):
    monster(['Runner','Leaper','Spitter','Brute','Runner'][i%5],x,y,math.atan2(-.4-y,.1-x),random.uniform(-.65,.65))
for y in [-5,-2,1,4,7]:
    place('DepotCrate',(6.25,y,0),.124,0,1.48)
    place('WorkLight',(6.25,y,.47),1.25,0,1.36)
    light((5.88,y,1.18),(1,.29,.05),135,.36)
    for i in range(3):place('Pipe',(6.9,y-1+i,.1),math.pi/2,1.571,1.24)
light((-.6,-.9,3.4),(.65,.87,1),284,1.15)
light((-4.6,2.6,1.8),(1,.184,.053),211,.66)
light((3,4.3,4.7),(.29,.64,1),360,1.8)
light((-.05,-5,2.7),(.38,.57,1),147,.48)
light((1.22,-.035,1.44),(1,.455,.12),123,.31)
world=bpy.data.worlds.new('Night')
scene.world=world
world.color=(.057,.091,.149)
camera=bpy.data.cameras.new('Play')
camera.type='ORTHO'
camera.ortho_scale=13.85
cam=bpy.data.objects.new('Play',camera)
scene.collection.objects.link(cam)
cam.location=(-10,-10,16.9)
cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera=cam
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.cycles.use_denoising=True
scene.cycles.max_bounces=3
scene.render.resolution_x=1440
scene.render.resolution_y=810
scene.render.resolution_percentage=100
scene.render.filepath=str(root/'Intermediate'/'Study.png')
scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.render.render(write_still=True)
