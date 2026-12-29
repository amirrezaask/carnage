"""Sample the licensed rigs for synchronized crowd instancing and weapon grip tests."""
from math import pi,cos,sin
from mathutils import Matrix

# Pose-space pivot chains. Each driver acts around its joint in world space.
chains={
    'Operator':('mixamorig:LeftUpLeg_58','mixamorig:RightUpLeg_63','mixamorig:LeftLeg_57','mixamorig:RightLeg_62'),
    'Runner':('Thigh.L_54','Thigh.R_63','Shin.L_53','Shin.R_62','Upper Arm.L_24','Upper Arm.R_38','Forearm.L_23','Forearm.R_37'),
    'Leaper':('Leg_L_067','Leg_R_072','Knee_L_068','Knee_R_073','Arm_L_018','Arm_R_047','Elbow_L_019','Elbow_R_048')
}

def pose(arm,kind,cycle):
    import bpy
    bones=arm.pose.bones
    world=Matrix.Rotation(pi/2,4,'Z')@arm.matrix_world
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
    stride={'Operator':.52,'Runner':.66,'Leaper':.53}[kind]
    for i,phase in enumerate([cycle,cycle+pi]):
        lift=max(0,cos(phase))
        turn=sin(phase)*stride
        if kind=='Operator':
            # Feet start staggered in the source idle. Center the stride.
            turn+=.115 if i else -.115
        rotate(names[i],'Y',-turn-.21*lift)
        rotate(names[2+i],'Y',lift*.76)
        if len(names)>4:
            rotate(names[4+i],'Y',turn*.87)
            rotate(names[6+i],'Y',-.31*max(0,-cos(phase))-.19)

def sample_stride(scene, sources, name, arm, frame, count):
    """Use the two complete authored locomotion loops at their native phases."""
    t = frame / count
    if name == "Spitter" and frame >= 0:
        if frame == 0:
            # Blender glTF 2.0 imports slotted actions for the skeleton and
            # its animated parents. Select the walk on every animated node.
            for obj in sources:
                data = obj.animation_data
                if data and (track := data.nla_tracks.get("rig|walk")):
                    strip = track.strips[0]
                    data.action = strip.action
                    data.action_slot = strip.action_slot
            if arm.animation_data.action.name != "rig|walk":
                raise ValueError("Missing the predator walk cycle")
        key = 28 * t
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
