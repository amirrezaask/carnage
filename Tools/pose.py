"""Sample the licensed rigs for synchronized crowd instancing and weapon grip tests."""
from math import pi,cos,sin
from mathutils import Matrix

# Pose-space pivot chains. Each driver acts around its joint in world space.
chains={
    'Operator':('mixamorig:LeftUpLeg_58','mixamorig:RightUpLeg_63','mixamorig:LeftLeg_57','mixamorig:RightLeg_62'),
    'Runner':('Thigh.L_54','Thigh.R_63','Shin.L_53','Shin.R_62','Upper Arm.L_24','Upper Arm.R_38','Forearm.L_23','Forearm.R_37'),
    'Leaper':('Leg_L_067','Leg_R_072','Knee_L_068','Knee_R_073','Arm_L_018','Arm_R_047','Elbow_L_019','Elbow_R_048'),
    'Stalker':('L_leg_02','R_leg_07','L_Knee_00','R_Knee_08','L_arm_028','R_arm_041','L_elbow_029','R_elbow_042'),
    'Bellower':('Bip001 L Thigh_037','Bip001 R Thigh_087','Bip001 L Calf_09','Bip001 R Calf_059',
                'Bip001 L UpperArm_046','Bip001 R UpperArm_096','Bip001 L Forearm_035','Bip001 R Forearm_085')
}

def pose(arm,kind,cycle):
    import bpy
    bones=arm.pose.bones
    world=Matrix.Rotation(pi if kind=='Bellower' else pi/2,4,'Z')@arm.matrix_world
    undo=world.inverted()
    def rotate(key,axis,angle):
        b=bones[key]
        pivot=world@b.head
        transform=Matrix.Translation(pivot)@Matrix.Rotation(angle,4,axis)@Matrix.Translation(-pivot)
        b.matrix=undo@transform@world@b.matrix
        bpy.context.view_layer.update()
    if kind=='Operator':
        # Repose the lowered hands into a ready stance, aiming along positive X.
        rotate('mixamorig:LeftArm_25','Y',-.87)
        rotate('mixamorig:LeftArm_25','Z',-.33)
        rotate('mixamorig:LeftForeArm_24','Y',-.26)
        rotate('mixamorig:RightArm_49','Y',-.32)
        rotate('mixamorig:RightForeArm_48','Y',-.71)
        rotate('mixamorig:RightForeArm_48','Z',.47)
        rotate('mixamorig:Head_1','Y',.08)
    if cycle is None or kind not in chains:return
    names=chains[kind]
    stride={'Operator':.52,'Runner':.66,'Leaper':.53,'Stalker':.54,'Bellower':.40}[kind]
    for i,phase in enumerate([cycle,cycle+pi]):
        lift=max(0,cos(phase))
        turn=sin(phase)*stride
        if kind=='Operator':
            # Feet start staggered in the source idle. Center the stride.
            turn+=.115 if i else -.115
        if kind=='Bellower':
            turn+=.105 if i else -.105
        rotate(names[i],'Y',-turn-.21*lift)
        rotate(names[2+i],'Y',lift*(.47 if kind=='Stalker' else .76))
        if len(names)>4:
            rotate(names[4+i],'Y',turn*(.67 if kind=='Bellower' else .87))
            rotate(names[6+i],'Y',-.31*max(0,-cos(phase))-(.13 if kind in ('Stalker','Bellower') else .19))
    if kind=='Bellower':
        rotate('Bip001 Spine1_0104','Z',.09*sin(cycle))
        rotate('Bip001 Neck_053','Y',.053*cos(2*cycle))

def sample_stride(scene, sources, name, arm, frame, count):
    """Keep authored loops in place, with one full cycle for every stride."""
    t = frame / count
    if (name == "Spitter" and frame >= 0) or name == "Stinger":
        walk = 'rig|walk' if name == 'Spitter' else 'Armature|walk_inplace'
        if frame <= 0:
            # Blender glTF 2.0 imports slotted actions for the skeleton and
            # its animated parents. Select the walk on every animated node.
            for obj in sources:
                data = obj.animation_data
                if data and (track := data.nla_tracks.get(walk)):
                    strip = track.strips[0]
                    data.action = strip.action
                    data.action_slot = strip.action_slot
            if arm.animation_data.action.name != walk:
                raise ValueError("Missing walk cycle for "+name)
        key = (28 if name == "Spitter" else 99) * max(0,t)
    elif name in ('Hound','Weaver','Husk','Shade'):
        start,period={'Hound':(605,16),'Weaver':(1,40),'Husk':(1,99),'Shade':(1,71)}[name]
        key=start+period*max(0,t)
    elif name in ('Ravager','Bellower','Stalker'):
        key = {'Ravager':68,'Bellower':96,'Stalker':48}[name]*max(0,t)
    elif name == "Brute" and frame >= 0:
        # The 416-frame allanimations take includes a closed walking loop.
        key = 48 + 24 * t
    elif name == "Leaper" and frame >= 0:
        key = .4 + 23.6 * t
    elif name == "Runner" and frame >= 0:
        key = 1 + 58 * t
    else:
        key = 1.
    scene.frame_set(int(key), subframe=key-int(key))
    if arm and name in chains:
        pose(arm, name, 2*pi*t if frame >= 0 else None)
