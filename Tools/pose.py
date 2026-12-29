"""Sample the licensed rigs for synchronized crowd instancing and weapon grip tests."""
from math import pi,cos,sin
from mathutils import Matrix,Vector

# Pose-space pivot chains. Each driver acts around its joint in world space.
chains={
    'Operator':('mixamorig:LeftUpLeg_58','mixamorig:RightUpLeg_63','mixamorig:LeftLeg_57','mixamorig:RightLeg_62'),
    'Runner':('Thigh.L_54','Thigh.R_63','Shin.L_53','Shin.R_62','Upper Arm.L_24','Upper Arm.R_38','Forearm.L_23','Forearm.R_37'),
    'Spitter':('DEF-thigh.L_0341','DEF-thigh.R_0426','DEF-shin.L_0343','DEF-shin.R_0428','DEF-upper_arm.L_061','DEF-upper_arm.R_0147','DEF-forearm.L_063','DEF-forearm.R_0149'),
    'Brute':('L_leg_02','R_leg_07','L_knee_03','R_knee_08','L_arm_015','R_arm_00','L_elbow_016','R_elbow_039'),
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
    stride={'Spitter':.37,'Operator':.44,'Runner':.66,'Leaper':.53,'Brute':.36}[kind]
    for i,phase in enumerate([cycle,cycle+pi]):
        lift=max(0,cos(phase))
        turn=sin(phase)*stride
        rotate(names[i],'Y',-turn-.21*lift)
        rotate(names[2+i],'Y',lift*.76)
        if len(names)>4:
            rotate(names[4+i],'Y',turn*.87)
            rotate(names[6+i],'Y',-.31*max(0,-cos(phase))-.19)
