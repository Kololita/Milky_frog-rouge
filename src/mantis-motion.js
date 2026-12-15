import * as T from 'three';
// Direction of each segment in body space. The two sides mirror about the sagittal plane.
const guard=[[.7,-.66,.35],[.1,.86,.56],[-.26,-.5,.91]];
const poses={
 Volley:[[[.7,.35,-.22],[.37,.88,.52],[-.57,.32,.81]],[[.6,-.5,.77],[.8,.22,.51],[.67,-.22,.71]]],
 Bolt:[[[.72,-.57,.09],[.02,.9,.27],[-.48,.12,.92]],[[.31,-.28,.9],[.04,.12,1],[-.16,.09,.98]]],
 CutLeft:[[[.78,.07,.31],[.4,.85,.44],[-.22,.15,.91]],[[.34,-.2,.95],[-.15,.12,1],[-.54,-.29,.88]]],
 CutRight:[[[1,-.42,.07],[.48,-.62,.41],[.32,-.23,.95]],[[.46,-.76,.51],[-.17,-.56,.84],[-.86,-.14,.67]]],
 Thrust:[[[.68,-.28,-.43],[.58,.1,.87],[.12,.15,1]],[[.42,-.23,.9],[-.15,.06,1],[-.26,-.32,.98]]],
 Pounce:[[[.68,-.26,-.67],[.9,.46,-.08],[.28,.58,.8]],[[.34,.06,.87],[.12,-.12,1],[-.32,-.17,.93]]],
 Lift:[[[.48,-.88,.12],[.54,-.42,.74],[.19,.4,.92]],[[.54,-.3,.81],[-.09,.36,.98],[-.55,.78,.42]]],
 Fold:[[[.66,.58,.04],[.01,.87,.46],[-.25,.16,.93]],[[.56,-.12,.72],[-.02,-.36,.99],[-.28,-.87,.58]]]
};
const smooth=T.MathUtils.smoothstep;
// Low mesh has distal hook vertices assigned to the front shins.
export function bindHooks(scene){
 scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
  const bones=mesh.skeleton.bones;
  for(let i=0;i<position.count;i++){
   if(position.getZ(i)<1||position.getY(i)>1.11)continue;
   const side=position.getX(i)<0?'L':'R';
   if(![0,1,2,3].some(k=>skinWeight.getComponent(i,k)>0&&bones[skinIndex.getComponent(i,k)].name.startsWith('leg_')))continue;
   skinIndex.setXYZW(i,bones.findIndex(b=>b.name==='scythe_'+side+'_2'),0,0,0);
   skinWeight.setXYZW(i,1,0,0,0);
  }
 });
}
export function mantisClips(scene,clips){
 const rig=scene.clone(true);
 const thorax=rig.getObjectByName('thorax'),neck=rig.getObjectByName('neck');
 const targets=[thorax,neck,...['L','R'].flatMap(side=>[0,1,2].map(i=>rig.getObjectByName('scythe_'+side+'_'+i)))];
 const bind=targets.map(b=>b.quaternion.clone());
 const axis=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion();
 const result=clips.filter(c=>!poses[c.name]);
 for(const [name,[wind,hit]] of Object.entries(poses)){
  const times=[],values=targets.map(()=>[]);
  const twist=({CutLeft:1,CutRight:-1,Lift:-1})[name]??0;
  for(let frame=0;frame<=80;frame++){
   const t=frame/80;
   times.push(t);
   const ready=smooth(t,0,.38),drive=smooth(t,.435,.612),release=smooth(t,.688,1);
   const anticipation=({Fold:-.36,Pounce:.39,CutRight:.26,Lift:.28})[name]??-.13;
   const finish=({Fold:.48,Pounce:.22,CutRight:.38,Lift:-.18})[name]??.16;
   const pitch=(anticipation*ready*(1-drive)+finish*drive)*(1-release);
   thorax.quaternion.copy(bind[0]).premultiply(q.setFromEuler(new T.Euler(pitch,twist*(drive*.68-ready*.32)*(1-release),twist*drive*.11*(1-release))));
   neck.quaternion.copy(bind[1]).multiply(q.setFromAxisAngle(axis.set(1,0,0),-pitch*.62));
   for(let j=2;j<targets.length;j++){
    const side=j<5?-1:1,k=(j-2)%3,bone=targets[j];
    bone.quaternion.copy(bind[j]);
    const active=!twist||side===-twist;
    const stroke=smooth(t,.45+k*.029,.595+k*.022);
    const vec=new T.Vector3(...guard[k]);
    if(active)vec.lerp(new T.Vector3(...wind[k]),ready).lerp(new T.Vector3(...hit[k]),stroke);
    vec.x*=side;
    bone.parent.getWorldQuaternion(q);
    vec.normalize().applyQuaternion(q.invert());
    const aimed=q.setFromUnitVectors(axis.copy(up).applyQuaternion(bind[j]),vec).multiply(bind[j]);
    bone.quaternion.slerp(aimed,smooth(t,0,.17)*(1-release));
   }
   targets.forEach((bone,i)=>values[i].push(...bone.quaternion.toArray()));
  }
  result.push(new T.AnimationClip(name,1,targets.map((bone,i)=>new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,values[i]))));
 }
 return result;
}
