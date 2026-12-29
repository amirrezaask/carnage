"""Normalize licensed GLBs and sample posed geometry for instanced crowds."""
import bpy, json, math, struct, sys
from pathlib import Path
from mathutils import Vector, Matrix
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'Tools'))
from pose import sample_stride
from venom import throat

out=root/'Intermediate'/'Exchange'
out.mkdir(parents=True,exist_ok=True)
sizes={'Operator':1.85,'Runner':1.77,'Brute':2.47,'Leaper':2.12,'Spitter':2.63,
       'Stalker':2.04,'Stinger':2.54,'Ravager':3.51,'Bellower':2.76,
       'Hound':2.17,'Weaver':2.48,'Husk':2.26,'Shade':2.51,
       'Carbine':1.005,'Sidearm':.206,'Rotary':1.13,'PumpGun':1.058,'Launcher':1.27}
angles={'Operator':90,'Brute':90,'Runner':90,'Spitter':90,'Leaper':90,
        'Stalker':90,'Stinger':90,'Ravager':-90,'Bellower':180,
        'Hound':90,'Weaver':90,'Husk':90,'Shade':-90,
        'Sidearm':90,'Rotary':90,'Carbine':-90,'PumpGun':0,'Launcher':0}
count=12

# Bind the two armor pieces to joints on the original rigs. glTF extras store
# these sampled positions in game space, including the per-frame floor offset.
sockets={
    'Hound':('spine mid_35','spine up 2 _25','head_23'),
    'Weaver':('Back2_Armature','Head_Armature','R_Mand_1_Armature'),
    'Husk':('joint1_00','joint3_01','joint32_011'),
    'Shade':('joint2_037','joint3_038','joint4_039'),
    'Runner':('Torso_48','Neck_12','Head_11'),
    'Brute':('chest_013','neck_061','head_062'),
    'Leaper':('Spine_Mid_010','CollerBone_013','Head_016'),
    'Stalker':('spine_013','neck_054','head_055'),
    'Stinger':('main_spine_01','spine_front_02_04','eye.L_05'),
    'Ravager':('joint10_011','joint33_036','joint39_042'),
    'Bellower':('Bip001 Spine1_0104','Bip001 Neck_053','Bip001 Head_05'),
}

def bake(name,sources,transform):
    parts=[]
    deps=bpy.context.evaluated_depsgraph_get()
    for base in sources:
        if base.type!='MESH' or base.name.startswith('Icosphere') or not base.material_slots:continue
        material=base.material_slots[0].material
        if name=='Weaver' and not base.name.startswith('Spider_'):continue
        if name=='Husk' and base.name in ('Object_9','Object_10'):continue
        if not material or material.name in ('fsb_patch','material_0','Null.001','Krinkov'):continue
        if name=='Operator' and base.name=='Object_137':continue
        # A detached helper mesh on the imported scorpion is at camera scale.
        if name=='Stinger' and material.name=='eyes':continue
        obj=base.evaluated_get(deps)
        data=bpy.data.meshes.new_from_object(obj,preserve_all_data_layers=True,depsgraph=deps)
        data.transform(transform@obj.matrix_world)
        parts.append(bpy.data.objects.new('Baked',data))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        bpy.context.scene.collection.objects.link(o)
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    if len(parts)>1:
        bpy.ops.object.join()
    o=bpy.context.object
    bpy.ops.object.material_slot_remove_unused()
    return o

def finish_skin(path, subject):
    """Retain the source images and set consistent PBR factors across renderers."""
    if (subject not in sockets and subject!='Spitter') or subject=='Runner':
        return
    raw = path.read_bytes()
    length, = struct.unpack_from('<I', raw, 12)
    header = json.loads(raw[20:20+length])
    for material in header['materials']:
        pbr = material.setdefault('pbrMetallicRoughness',{})
        if subject == 'Brute':
            pbr['baseColorFactor'] = [.53, .135, .12, 1]
            pbr['roughnessFactor'] = .85
        elif subject=='Stalker':
            pbr.update(baseColorFactor=[.93,.68,.44,1],metallicFactor=.04,roughnessFactor=.62)
        elif subject=='Stinger':
            pbr.update(baseColorFactor=[1,.72,.56,1],metallicFactor=.28,roughnessFactor=.48)
        elif subject=='Bellower':
            pbr.update(baseColorFactor=[1,.51,.42,1],metallicFactor=.02,roughnessFactor=.57)
        elif subject=='Shade' and material['name'] in ('furCards_shader','feather_shader'):
            material.update(alphaMode='MASK',alphaCutoff=.47,doubleSided=True)
            pbr.update(roughnessFactor=.84,metallicFactor=.06)
        elif subject=='Husk':
            pbr.update(baseColorFactor=[1,.42,.18,1],roughnessFactor=.55,metallicFactor=.21)
        elif subject=='Weaver':
            pbr.update(baseColorFactor=[.69,.55,.49,1],roughnessFactor=.53,metallicFactor=.19)
        elif material['name'] != 'Venom':
            pbr['metallicFactor'] = .12
            pbr['roughnessFactor'] = .96 if subject == 'Leaper' else .80
    meta = json.dumps(header, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    binary = raw[20+length:]
    prefix = struct.pack('<4sIII4s', b'glTF', 2, 20+len(meta)+len(binary), len(meta), b'JSON')
    path.write_bytes(prefix+meta+binary)


def export(name,objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    motion=name.endswith('Motion')
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,
                              export_cameras=False,export_lights=False,export_animations=False,export_extras=True,
                              export_image_format='NONE' if motion else 'AUTO' if name=='Shade' else 'JPEG',export_jpeg_quality=90)
    if not motion:finish_skin(out/(name+'.glb'), name)

for name,size in sizes.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'Art'/'Cast'/(name+'.glb')))
    scene=bpy.context.scene
    sources=list(scene.objects)
    arm=next((o for o in sources if o.type=='ARMATURE'),None)
    base=Matrix.Rotation(math.radians(angles[name]),4,'Z')
    limit={'Hound':768,'Husk':768,'Weaver':768,'Shade':640}.get(name,1024)
    for image in bpy.data.images:
        if max(image.size)>limit:
            ratio=limit/max(image.size)
            image.scale(*[max(1,round(n*ratio)) for n in image.size])
    moving=[]
    for frame in range(-1,count if arm else 0):
        sample_stride(scene,sources,name,arm,frame,count)
        o=bake(name,sources,base)
        if frame==-1:
            pts=[Vector(p) for p in o.bound_box]
            lo=Vector([min(v[i] for v in pts) for i in range(3)])
            hi=Vector([max(v[i] for v in pts) for i in range(3)])
            mid=(hi+lo)/2
            if arm:mid.z=lo.z
            if name=='Operator':mid.x=mid.y=0
            scale=size/(hi.z-lo.z if name in ('Operator','Brute','Bellower') else max(hi-lo))
            normalization=Matrix.Scale(scale,4)@Matrix.Translation(-mid)
        o.data.transform(normalization)
        o.data.update()
        if arm:
            # Ground each stance. Preserve the source’s lateral movement.
            floor=min(v.co.z for v in o.data.vertices)
            ground=Matrix.Translation((0,0,-floor))
            o.data.transform(ground)
            if name in sockets:
                world=ground@normalization@base@arm.matrix_world
                o['mounts']=[round(c,4) for joint in sockets[name] for c in world@arm.pose.bones[joint].head]
        if name=='Weaver':
            # Center the mask between both animated chelicerae.
            left=world@arm.pose.bones['L_Mand_1_Armature'].head
            right=world@arm.pose.bones['R_Mand_1_Armature'].head
            o['mounts']=list(o['mounts'])[:6]+list((left+right)*.5)
        if name=='Husk':
            # The source rig drives the legs. Mount the chest plate higher
            # on its rigid shell and center the visor between the two claws.
            body=world@arm.pose.bones['joint1_00'].head
            neck=world@arm.pose.bones['joint3_01'].head
            face=world@arm.pose.bones['joint29_09'].head
            o['mounts']=list(body+Vector((0,0,.62)))+list(neck+Vector((0,0,.33)))+list(face)
        if name=='Spitter':
            if frame==-1:
                jaw=[v.index for v in o.data.vertices if v.co.x>1.17 and v.co.z>.42]
                assert jaw
                # This rig's animated parent has a second unit conversion.
                # Follow three clusters on the deforming hide instead.
                pins=[[v.index for v in o.data.vertices if (v.co-Vector(at)).length<.19]
                      for at in [(.29,0,.70),(.73,0,.58),(1.13,0,.5)]]
                assert all(pins)
            anchors=[sum((o.data.vertices[i].co for i in pin),Vector())/len(pin) for pin in pins]
            o['mounts']=[round(c,4) for pos in anchors for c in pos]
            anchor=sum((o.data.vertices[i].co for i in jaw),Vector())/len(jaw)
        # Keep the posed static mesh at its original detail level for the
        # model viewer. Only reduce the repeated walking poses.
        ratio={'Operator':.61,'Leaper':.235,'Runner':.44,'Spitter':.67,
               'Stinger':.181,'Ravager':.56,'Bellower':.40,
               'Hound':.51,'Weaver':.156,'Husk':.34,'Shade':.255}
        if frame>=0 and name in ratio:
            dec=o.modifiers.new('Gameplay','DECIMATE')
            dec.ratio=ratio[name]
            bpy.ops.object.modifier_apply(modifier=dec.name)
        if name=='Spitter':
            throat(o,anchor,frame==-1)
        bpy.context.view_layer.update()
        key=name if frame<0 else f'{name}_Stride{frame:02d}'
        o.name=key
        o.data.name=key
        if frame==-1:
            export(name,[o])
            # The dropped body shares its textures with the animated swarm.
            # Keep hundreds of them on the deck without drawing the whole rig.
            if arm and name!='Operator':
                dec=o.modifiers.new('Fallen','DECIMATE')
                o.data.calc_loop_triangles()
                dec.ratio=min(1.,1850/len(o.data.loop_triangles))
                bpy.ops.object.modifier_apply(modifier=dec.name)
                o.name=o.data.name=name+'_Fallen'
                moving.append(o)
        else:moving.append(o)
        print('BAKED',key,len(o.data.polygons),[round(x,3) for x in o.dimensions],flush=True)
    if moving:export(name+'Motion',moving)
