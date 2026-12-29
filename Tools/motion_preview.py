"""Render one loop of the actual baked poses for visual inspection."""
import bpy,math
from pathlib import Path
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
root=Path(__file__).resolve().parents[1]
folder=root/'Intermediate'/'Exchange'
def load(name):
    bpy.ops.import_scene.gltf(filepath=str(folder/(name+'.glb')))
    return sorted(bpy.context.selected_objects,key=lambda obj:obj.name)
deck=load('Deck')[0]
for i in [-2,-1,0,1,2]:
    for j in [-1,0,1]:
        o=deck.copy()
        o.location=(i*4,j*4,0)
        sc.collection.objects.link(o)
bpy.data.objects.remove(deck,do_unlink=True)
gun=load('Carbine')[0]
poses=[]
for i,k in enumerate(['Operator','Runner','Brute','Spitter','Leaper']):
    frames=load(k+'Motion')
    assert len(frames)==12
    poses.append(frames)
    for o in frames:
        o.location=([-5.25,-3.15,-.56,2.1,4.87][i],0,0)
        o.rotation_euler.z=-.66
        o.hide_render=True
gun.rotation_euler.z=-.66
for p,rgb,power in [((-6,-3,4),(1,.72,.47),670),((6,-5,4),(.48,.72,1),700),((0,3,4),(.65,.82,1),920),((4,2,2),(1,.28,.05),360)]:
    src=bpy.data.lights.new('Light','AREA')
    src.energy=power
    src.color=rgb
    src.shape='DISK'
    src.size=4
    o=bpy.data.objects.new('Light',src)
    sc.collection.objects.link(o)
    o.location=p
    o.rotation_euler=(Vector((p[0],0,1))-o.location).to_track_quat('-Z','Y').to_euler()
world=bpy.data.worlds.new('Studio')
world.color=(.125,.169,.217)
sc.world=world
cam=bpy.data.cameras.new('Studio')
cam.type='ORTHO'
cam.ortho_scale=13.1
c=bpy.data.objects.new('Studio',cam)
sc.collection.objects.link(c)
c.location=(0,-18,9)
c.rotation_euler=(Vector((0,0,.96))-c.location).to_track_quat('-Z','Y').to_euler()
sc.camera=c
sc.render.engine='CYCLES'
sc.cycles.samples=6
sc.cycles.use_denoising=True
sc.cycles.max_bounces=2
sc.render.resolution_x=1440
sc.render.resolution_y=480
sc.render.resolution_percentage=100
sc.render.use_persistent_data=True
sc.view_settings.look='AgX - Medium High Contrast'
for j in range(24):
    for i,group in enumerate(poses):
        k=(j if i in (0,1,4) else j//2)%12
        for n,o in enumerate(group):o.hide_render=(n!=k)
        if i==0:
            operator=group[k]
            gun.location=operator.location+operator.rotation_euler.to_matrix()@Vector((.37,-.065,operator.dimensions.z-.41))
    sc.render.filepath=str(root/'Intermediate'/'Proof'/f'frame{j:02d}.png')
    bpy.ops.render.render(write_still=True)
