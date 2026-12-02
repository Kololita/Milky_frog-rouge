from pathlib import Path
import math,sys,bpy
from mathutils import Vector,Matrix,Euler
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(Path(__file__).parent))
from enemy_materials import apply_enemy_materials
name='cinderWarden'
source=root/'assets-source/blender'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source/(name+'_low.glb')))
mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH')
world=mesh.matrix_world.copy()
mesh.parent=None
mesh.matrix_world=Matrix.Identity(4)
mesh.data.transform(world)
for obj in list(bpy.context.scene.objects):
 if obj!=mesh:bpy.data.objects.remove(obj,do_unlink=True)
apply_enemy_materials(mesh,name)
for v in mesh.data.vertices:v.co*=1.8/.97856116
for face in mesh.data.polygons:face.use_smooth=True
# Keep the baked patina and normal relief. Set metal colors by part below.
material=mesh.data.materials[0]
shader=material.node_tree.nodes.get('Principled BSDF')
base=shader.inputs['Base Color'].links[0].from_node.image
import numpy as np
pixels=np.empty(len(base.pixels),dtype=np.float32)
base.pixels.foreach_get(pixels)
rgba=pixels.reshape(-1,4)
tone=rgba[:,:3]@[.2126,.7152,.0722]
rgba[:,:3]=np.clip(tone[:,None]*1.42+.075,0,1)
base.pixels.foreach_set(pixels)
base.update()
base.pack()
# The circular riveted door below the eyes faces Blender -Y.
def box(label,location,size):
 bpy.ops.mesh.primitive_cube_add(size=1,location=location)
 obj=bpy.context.object
 obj.name=label
 obj.dimensions=size
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 return obj
bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.157,depth=.41,
 location=(.06,-.28,.777),rotation=(math.pi/2,0,0))
cutter=bpy.context.object
cutter.scale.y=1.08
cut=mesh.modifiers.new('Recessed firebox','BOOLEAN')
cut.object=cutter
bpy.context.view_layer.objects.active=mesh
bpy.ops.object.modifier_apply(modifier=cut.name)
bpy.data.objects.remove(cutter,do_unlink=True)
# Assign the palette in model space so the existing UV islands keep their
# individual baked wear. The circular door and fittings are aged bronze.
palette=mesh.data.color_attributes.new(name='MetalTint',type='FLOAT_COLOR',domain='POINT')
enamel=np.array((.30,.33,.094))
iron_tint=np.array((.19,.175,.15))
bronze=np.array((.72,.48,.19))
copper=np.array((.29,.20,.108))
def edge(a,b,x):
 u=max(0,min(1,(x-a)/(b-a)))
 return u*u*(3-2*u)
for vert in mesh.data.vertices:
 x,y,z=vert.co
 metal=enamel if abs(x)<.34 and z>.47 else iron_tint
 door_radius=math.hypot(x-.06,(z-.777)/1.08)
 door=edge(.13,.17,door_radius)*(1-edge(.206,.228,door_radius))*edge(.23,.29,-y)
 bands=max(1-edge(.015,.047,abs(z-level)) for level in (.50,1.43))
 bands*=1-edge(.305,.368,abs(x))
 eye_distance=min(math.hypot(x-center,z-1.16) for center in (-.14,.17))
 eyes=edge(.035,.05,eye_distance)*(1-edge(.061,.085,eye_distance))*edge(.20,.26,-y)
 chimney=edge(1.60,1.68,z)*(1-edge(.075,.125,abs(x)))
 shoulder=edge(.30,.39,abs(x))*(1-edge(.42,.49,abs(x)))*(1-edge(.085,.16,abs(z-1.16)))
 handle=edge(.52,.57,-x)*(1-edge(.045,.115,abs(z-.77)))
 trim=max(door,bands*.87,eyes,chimney,shoulder*.82,handle*.78)
 shaft=edge(.50,.58,-x)*edge(.72,1.02,z)*(1-edge(1.54,1.64,z))
 metal=metal*(1-shaft)+copper*shaft
 stained=.84+.16*math.sin(z*7+x*12)**2
 palette.data[vert.index].color=(*(metal*(1-trim)+bronze*trim)*stained,1)
bones={}
def bone(key,head,tail,parent=None):
 bones[key]=(Vector(head),Vector(tail),parent)
bone('Chassis',(0,0,.43),(0,0,1.25))
for side,s in [('R',-1),('L',1)]:
 bone('Shoulder'+side,(s*.31,0,1.15),(s*.47,0,.92),'Chassis')
 bone('Elbow'+side,(s*.47,0,.92),(s*.53,-.09,.72),'Shoulder'+side)
 bone('Hip'+side,(s*.22,0,.46),(s*.23,0,.25),'Chassis')
 bone('Shin'+side,(s*.23,0,.25),(s*.23,-.03,.06),'Hip'+side)
bone('Tongs',(-.52,-.1,.75),(-.59,-.1,1.68),'ElbowR')
data=bpy.data.armatures.new('BoilerSkeleton')
rig=bpy.data.objects.new('BoilerRig',data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for key,(a,b,parent) in bones.items():
 p=data.edit_bones.new(key);p.head=a;p.tail=b
 if parent:p.parent=data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
groups={k:mesh.vertex_groups.new(name=k) for k in bones}
for v in mesh.data.vertices:
 x,y,z=v.co;s='R' if x<0 else 'L'
 if x<-.40 and (z>1.13 or z<.66 or x<-.54):k='Tongs'
 elif abs(x)>.35 and z>.32:k=('Shoulder' if z>.92 else 'Elbow')+s
 elif z<.43:k=('Hip' if z>.25 else 'Shin')+s
 else:k='Chassis'
 groups[k].add([v.index],1,'REPLACE')
mesh.parent=rig
mesh.modifiers.new('BoilerSkeleton','ARMATURE').object=rig
# All inserted parts follow the same rigid chassis transform throughout every clip.
import random
rng=random.Random(891)
def finish(obj,mat):
 obj.data.materials.append(mat)
 group=obj.vertex_groups.new(name='Chassis')
 group.add(list(range(len(obj.data.vertices))),1,'REPLACE')
 obj.parent=rig
 obj.modifiers.new('Firebox mounting','ARMATURE').object=rig
def coal_material(label,color,emission=None):
 mat=bpy.data.materials.new(label);mat.use_nodes=True
 bsdf=mat.node_tree.nodes.get('Principled BSDF')
 bsdf.inputs['Base Color'].default_value=(*color,1)
 if emission:
  bsdf.inputs['Emission Color'].default_value=(*emission,1)
  bsdf.inputs['Emission Strength'].default_value=1.7
 return mat
iron=coal_material('Blackened grate',(.029,.016,.012))
finish(box('Soot lining',(.06,-.09,.777),(.35,.024,.35)),iron)
coals=[coal_material('CoalHeat'+str(i),(.08,.013,.005),c) for i,c in enumerate([(.85,.038,.002),(1,.105,.004),(.58,.018,.001)])]
# Bake a seamless spherical fracture pattern once for all charcoal pieces.
axis=(np.arange(384)+.5)/384
lon,lat=np.meshgrid(axis*math.tau,axis*math.pi)
surface=np.stack([np.cos(lon)*np.sin(lat),np.sin(lon)*np.sin(lat),np.cos(lat)],axis=-1)
surface+=.045*np.sin(surface[:,:,::-1]*23)
seeds=np.random.default_rng(187).normal(size=(32,3))
seeds/=np.linalg.norm(seeds,axis=1)[:,None]
scores=np.sort(surface@seeds.T,axis=2)
cracks=np.exp(-((scores[:,:,-1]-scores[:,:,-2])/.020)**1.3)
noise=np.sin(surface[:,:,0]*59+surface[:,:,2]*31)*np.cos(surface[:,:,1]*48)
hot=cracks*(.78+.20*noise)
texels=np.ones((384,384,4),dtype=np.float32)
texels[:,:,0]=.018+.94*hot
texels[:,:,1]=.001+.14*hot**2
texels[:,:,2]=.002*hot
image=bpy.data.images.new('Charcoal fractures',width=384,height=384,alpha=False)
image.pixels.foreach_set(texels.ravel());image.update();image.pack()
for mat in coals:
 shader=mat.node_tree.nodes.get('Principled BSDF')
 texture=mat.node_tree.nodes.new('ShaderNodeTexImage');texture.image=image
 mat.node_tree.links.new(texture.outputs['Color'],shader.inputs['Emission Color'])
 shader.inputs['Base Color'].default_value=(.021,.012,.009,1)
for row in range(3):
 for col in range(6):
  x=-.061+col*.049+rng.uniform(-.008,.008)
  z=.685+row*.057+rng.uniform(-.009,.009)
  y=-.198+row*.016+rng.uniform(-.012,.012)
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=(x,y,z))
  lump=bpy.context.object;lump.name='Ember'
  lump.scale=(.046,.041,.046);lump.rotation_euler=(rng.random(),rng.random(),rng.random())
  lump.scale.x*=rng.uniform(.83,1.2)
  lump.scale.z*=rng.uniform(.75,1.16)
  finish(lump,coals[(row+col)%3])
for offset in [-.09,0,.09]:
 half=(.157**2-offset**2)**.5
 finish(box('Vertical grate',(.06+offset,-.271,.777),(.012,.015,2.16*half)),iron)
 finish(box('Horizontal grate',(.06,-.27,.777+offset*1.08),(2*half,.014,.012)),iron)
clips=['Idle','Walk','Sweep','Slam','Breath','Ignite','Headbutt','Thrust','Retreat','Hurt','Death']
for clip in clips:
 rig.animation_data_create()
 action=bpy.data.actions.new(clip);action.use_fake_user=True;rig.animation_data.action=action
 for frame in range(0,61,2):
  t=frame/60;wave=math.sin(t*math.tau)
  def eased(u):
   u=max(0,min(1,u));return u*u*(3-2*u)
  prep=eased(t/.45)*(1-eased((t-.45)/.25));hit=eased((t-.45)/.25)*(1-eased((t-.7)/.3))
  rotations={}
  tilt=0
  if clip in ('Walk','Retreat'):
   sign=-1 if clip=='Retreat' else 1
   for side,d in [('L',sign),('R',-sign)]:
    rotations['Hip'+side]=(d*wave*.32,0,0);rotations['Shin'+side]=(-max(0,d*wave)*.28,0,0)
  if clip=='Idle':tilt=.016*wave
  if clip=='Sweep':rotations['ShoulderR']=(-.34*prep+.55*hit,-.45*prep,.85*prep-1.45*hit)
  if clip=='Slam':rotations['ShoulderR']=(-1.65*prep+.85*hit,-.18*prep,0);tilt=.27*hit
  if clip=='Thrust':rotations['ShoulderR']=(-.25*prep-.75*hit,0,-.18*hit);rotations['ElbowR']=(.55*prep-.65*hit,0,0);tilt=.22*hit
  if clip=='Headbutt':tilt=-.24*prep+.62*hit
  if clip=='Breath':tilt=-.16*prep+.22*hit
  if clip=='Ignite':
   for side,d in [('L',1),('R',-1)]:rotations['Shoulder'+side]=(-.2*prep,d*(.65*prep+.95*hit),0)
  if clip=='Hurt':tilt=-.23*math.sin(t*math.pi)
  if clip=='Death':tilt=1.45*eased(t)
  rotations['Chassis']=(tilt,0,.32*prep-.48*hit if clip=='Sweep' else 0)
  for p in rig.pose.bones:
   basis=p.bone.matrix_local.to_quaternion()
   p.rotation_quaternion=basis.inverted()@Euler(rotations.get(p.name,(0,0,0))).to_quaternion()@basis
   p.keyframe_insert('rotation_quaternion',frame=frame)
 rig.animation_data.action=None
rig.animation_data.action=bpy.data.actions['Idle'];bpy.context.scene.frame_set(0)
bpy.context.scene.render.fps=60
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(source/'rigged/cinderWarden.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'public/models/enemies/cinderWarden.glb'),export_animation_mode='ACTIONS',export_morph=False,export_vertex_color='ACTIVE')
