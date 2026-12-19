import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {createProfessionAppearance} from './profession-appearance.js';
import {createFaceEditor,faceValues} from './character-face.js';

export function createCompanion(scene,asset,bounds){
 const model=clone(asset.model),root=new THREE.Group(),pivot=new THREE.Group();
 const materials=new Map();
 model.traverse(m=>{
  if(!m.isMesh||!m.material)return;
  if(!materials.has(m.material))materials.set(m.material,m.material.clone());
  m.material=materials.get(m.material);
 });
 const appearance=createProfessionAppearance(model,bounds),face=createFaceEditor(model);
 const mixer=new THREE.AnimationMixer(model),actions={};
 for(const [id,action] of Object.entries(asset.actions))actions[id]=mixer.clipAction(action.getClip());
 root.name='duo-partner';scene.add(root);root.visible=false;root.add(pivot);pivot.add(model);
 const ring=new THREE.Mesh(new THREE.RingGeometry(.48,.515,40),new THREE.MeshBasicMaterial({color:0x73fadd,side:THREE.DoubleSide,transparent:true,opacity:.8}));
 ring.rotation.x=-Math.PI/2;ring.position.y=.032;root.add(ring);
 const orb=new THREE.Mesh(new THREE.DodecahedronGeometry(.92,1),new THREE.MeshStandardMaterial({color:0x85614b,flatShading:true}));
 orb.position.y=.9;root.add(orb);
 const effects=new THREE.Group();scene.add(effects);
 const rain=new THREE.Mesh(new THREE.RingGeometry(.986,1,72),new THREE.MeshBasicMaterial({color:0x6ebeff,side:THREE.DoubleSide,transparent:true,opacity:.75}));
 rain.rotation.x=-Math.PI/2;effects.add(rain);
 const trail=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x9cfaff}));
 const path=new THREE.BufferAttribute(new Float32Array(3*16),3);
 trail.geometry.setAttribute('position',path);trail.frustumCulled=false;effects.add(trail);
 const waves=[],waveGeometry=new THREE.SphereGeometry(.28,12,8);
 const light=new THREE.MeshBasicMaterial({color:0xffe991,transparent:true,opacity:.78});
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.95,16,8),new THREE.MeshBasicMaterial({transparent:true,opacity:.15,depthWrite:false}));
 halo.position.y=.98;root.add(halo);
 function feedback(p,enemies){
  effects.visible=true;
  rain.visible=!!p.rain;
  if(p.rain){rain.scale.setScalar(p.rain.radius);rain.position.set(p.rain.x,.038,p.rain.z);}
  halo.visible=!!(p.guard||p.wind||p.skill);
  halo.material.color.set(p.guard?0xffc04d:p.wind?0xe2ffff:0x68dbca);
  let count=0;
  path.setXYZ(count++,p.x,.95,p.z);
  for(const id of p.root!=null?[p.root]:p.chain??[]){
   const e=enemies[id];if(!e||count===path.count)break;
   path.setXYZ(count++,e.x,.8+e.height,e.z);
  }
  trail.visible=count>1;
  if(trail.visible){
   trail.material.color.set(p.root!=null?0x8efa96:0x86dfff);
   path.needsUpdate=true;trail.geometry.setDrawRange(0,count);
  }
  while(waves.length<p.orbs.length){
   const m=new THREE.Mesh(waveGeometry,light);waves.push(m);effects.add(m);
  }
  waves.forEach((m,i)=>{m.visible=!!p.orbs[i];if(m.visible)m.position.set(...p.orbs[i]);});
 }
 let last,identity,lastProfile,lastClip;
 return {hide(){root.visible=effects.visible=false;},draw(p,profile,dt,enemies,parent=scene){
  if(!p||!profile||(!p.id&&!p.hp)){this.hide();return;}
  if(root.parent!==parent){parent.add(root);root.visible=false;}
  if(p.id){effects.visible=halo.visible=false;}
  else feedback(p,enemies);
  root.position.y=p.lift??0;
  const key=profile===lastProfile?identity:JSON.stringify([profile.role,profile.look]);
  lastProfile=profile;
  if(key!==identity){
   face(faceValues(profile.look?.face));appearance.wear(profile.look?.clothes);appearance.set(profile.role);identity=key;lastClip=undefined;
  }
  const t=root.visible&&Math.hypot(p.x-root.position.x,p.z-root.position.z)<3?1-Math.exp(-30*dt):1;
  root.visible=true;root.position.x+=(p.x-root.position.x)*t;root.position.z+=(p.z-root.position.z)*t;
  const angle=p.heading-root.rotation.y;root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*t;
  pivot.position.y=p.y;pivot.rotation.y=p.yaw;
  pivot.visible=!p.rolling;orb.visible=!!p.rolling;
  if(orb.visible)orb.rotation.x+=dt*4;
  const action=Object.hasOwn(actions,p.action)?actions[p.action]:actions.Idle;
  if(action===last&&lastClip===(p.clip??0))return;
  if(action!==last){last?.stop();action.reset().play();action.paused=true;last=action;}
  action.time=lastClip=p.clip??0;mixer.update(0);
 }};
}
