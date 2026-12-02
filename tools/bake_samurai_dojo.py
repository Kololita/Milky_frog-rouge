"""Bake the samurai performance pass on the calibrated rig, in armature coordinates."""
from pathlib import Path
import math
import shutil
import bpy
from mathutils import Vector, Quaternion

root = Path.cwd()
source = root / 'assets-source/blender/sarumai.blend'
reference = root / 'assets-source/blender/reference/sarumai-before-dojo.blend'
if not reference.exists():
    shutil.copy2(source, reference)
bpy.ops.wm.open_mainfile(filepath=str(reference))
scene = bpy.context.scene
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
anim = rig.animation_data
# Signed chest turn, forward inclination, maximum lateral shoulder-bank in degrees.
profiles = {
    'CrossLeft': (14, 5, -5), 'CrossRight': (-14, 5, 5),
    'DoubleLeft': (10, 4, -4), 'DoubleRight': (-10, 4, 4),
    'RisingLeft': (12, 4, -6), 'RisingRight': (-12, 4, 6), 'Rising': (9, 5, -4),
    'ShortThrust': (3, 7, 0), 'LongThrust': (5, 11, 0), 'CounterThrust': (4, 9, 0),
    'Overhead': (2, 9, 0), 'BuriedOverhead': (3, 12, 0), 'RoundSweep': (14, 6, 3)
}

def envelope(t, a, b):
    if not a < t < b:
        return 0
    return math.sin(math.pi * (t-a)/(b-a))**2

def source_phase(name, t):
    if name not in profiles:
        return t
    # Keep anticipation, impact and recovery landmarks on the game's clock.
    return t - .035*envelope(t, 0, .45) + .018*envelope(t, .45, .58) - .032*envelope(t, .70, 1)

axes = [Vector(v) for v in [(1,0,0),(0,1,0),(0,0,1)]]
def rotate(bone, angles):
    world = bone.matrix.to_quaternion()
    rotation = Quaternion()
    for axis, angle in zip(axes, angles):
        rotation = rotation @ Quaternion(axis, math.radians(angle))
    bone.rotation_quaternion = bone.rotation_quaternion @ world.inverted() @ rotation @ world

for action in list(bpy.data.actions):
    name = action.name
    anim.action = action
    anim.action_slot = action.slots[0]
    start, end = map(round, action.frame_range)
    poses = []
    worst = 0
    for frame in range(start, end+1):
        t = (frame-start)/(end-start)
        f = start+(end-start)*source_phase(name,t)
        scene.frame_set(int(f), subframe=f-int(f))
        bones = rig.pose.bones
        if name in profiles:
            turn, lean, bank = profiles[name]
            load = envelope(t,0,.55)
            drive = envelope(t,.43,.89)
            rotate(bones['spine'], (lean*drive, bank*drive, turn*(drive-.6*load)))
        elif name == 'Walk':
            left = bones['leg_L_2'].head
            right = bones['leg_R_2'].head
            support = max(-1, min(1, (left.z-right.z)/.065))
            lateral = math.copysign(1, right.x-left.x)*support
            spine = bones['spine']
            # Convert the chest displacement into its parent's posed axes.
            basis = spine.parent.matrix @ spine.parent.bone.matrix_local.inverted() @ spine.bone.matrix_local
            spine.location += basis.to_3x3().inverted() @ Vector((.035*lateral,0,-.012*(1-support*support)))
            rotate(spine, (1.8*math.sin(2*math.pi*t)**2,2*lateral,2.5*math.sin(2*math.pi*t)))
        elif name == 'Idle':
            rotate(bones['chest'], (1.6*envelope(t,0,1),0,0))
        else:
            accents = {'PhaseShift':(-7,0,0),'Backstep':(-7,3,9),'Hurt':(-8,3,4),
                       'Death':(9,-7,4),'Extract':(-9,2,-4)}
            pitch,bank,turn = accents[name]
            weight = envelope(t,0,1)
            rotate(bones['spine'], (pitch*weight,bank*weight,turn*weight))
        for side in 'LR':
            fore = bones['forearm_'+side]
            for digit in range(5):
                prefix = f'finger_{side}_{digit}_'
                ray = bones[prefix+str(1 if digit==0 else 2)].tail-bones[prefix+'0'].head
                worst = max(worst,math.degrees(ray.angle(fore.tail-fore.head)))
        poses.append([(b.location.copy(),b.rotation_quaternion.copy(),b.scale.copy()) for b in bones])
    print('DOJO',name,'frames',len(poses),'finger angle',worst,flush=True)
    assert worst <= 60.1,(name,worst)
    # Rewrite the existing sampled tracks without rebuilding the rig or skin.
    bag = action.layers[0].strips[0].channelbag(action.slots[0])
    index = {b.name:i for i,b in enumerate(rig.pose.bones)}
    props = ['location','rotation_quaternion','scale']
    for curve in bag.fcurves:
        path = curve.data_path
        if not path.startswith('pose.bones["'):
            continue
        bone, prop = path[12:].split('"].')
        if prop not in props:
            continue
        values = [p[index[bone]][props.index(prop)][curve.array_index] for p in poses]
        curve.keyframe_points.clear()
        curve.keyframe_points.add(len(values))
        curve.keyframe_points.foreach_set('co',[v for i,value in enumerate(values,start) for v in (i,value)])
        for key in curve.keyframe_points:
            key.interpolation = 'LINEAR'
        curve.update()
# Redirect the baked foot paths about each ankle's own stance position.
# Two-link IK keeps the planted foot and the knee bend on the same leg.
walk = bpy.data.actions['Walk']
for clip, heading in [('WalkLeft', 90), ('WalkRight', -90), ('WalkBack', 180)]:
    action = walk.copy()
    action.use_fake_user = True
    action.name = clip
    anim.action = walk
    anim.action_slot = walk.slots[0]
    start, end = map(round, walk.frame_range)
    scene.frame_set(start)
    anchors = {side:rig.pose.bones[f'leg_{side}_2'].head.copy() for side in 'LR'}
    rotation = Quaternion(Vector((0,0,1)),math.radians(heading))
    for frame in range(start,end+1):
        anim.action = walk
        anim.action_slot = walk.slots[0]
        scene.frame_set(frame)
        edits = []
        for side in 'LR':
            leg = [rig.pose.bones[f'leg_{side}_{i}'] for i in range(3)]
            hip,knee,foot = [b.head.copy() for b in leg]
            displacement = rotation@(foot-anchors[side])
            # A shorter lateral stride keeps the outer foot inside leg reach.
            if clip in ('WalkLeft','WalkRight'):
                displacement.x *= .75
            goal = anchors[side]+displacement
            axis = (goal-hip).normalized()
            thigh,shin = (knee-hip).length,(foot-knee).length
            d = min((goal-hip).length,thigh+shin-.00001)
            along = (thigh**2-shin**2+d**2)/(2*d)
            pole = knee-hip
            bend = hip+axis*along+(pole-axis*pole.dot(axis)).normalized()*math.sqrt(max(0,thigh**2-along**2))
            target = hip+axis*d
            for bone,old,new,origin in [(leg[0],knee-hip,bend-hip,hip),(leg[1],foot-knee,target-bend,bend)]:
                matrix = old.rotation_difference(new).to_matrix().to_4x4() @ bone.matrix
                matrix.translation = origin
                edits.append((bone,matrix))
            matrix = leg[2].matrix.copy()
            matrix.translation = target
            edits.append((leg[2],matrix))
        anim.action = action
        anim.action_slot = action.slots[0]
        for bone,matrix in edits:
            bone.matrix = matrix
            bpy.context.view_layer.update()
            for channel in ('location','rotation_quaternion','scale'):
                bone.keyframe_insert(data_path=channel,frame=frame,group=bone.name)
anim.action = bpy.data.actions['Idle']
anim.action_slot = anim.action.slots[0]
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(source))
shutil.copy2(source,root/'assets-source/blender/rigged/sarumai.blend')
