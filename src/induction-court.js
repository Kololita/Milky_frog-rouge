import {createInductionRim} from './induction-rim.js';
import {mirrorField} from './mirror-field-view.js';
import * as T from 'three';
import {groundDischarge,mantisStrike} from './induction-discharge.js';
import {modelParts,surface} from './celestial-model.js';

import {plates,plateRadius,recharge,pulseSpec} from './induction.js';
export function inductionCourt(scene){
 const root=new T.Group();
 root.visible=false;scene.add(root);
 const rim=createInductionRim(root);
 const drain=groundDischarge(root),strike=mantisStrike(root);
 const steel=brushedSteel(),brass=surface(0xd8ac64,.66,.26,{emissive:0x372310});
 const housing=surface(0x495164,.68,.31,{emissive:0x0b0d15});
 const light=new T.MeshBasicMaterial({color:0x83fbff,transparent:true,opacity:.82});
 const shell=new T.Group();shell.userData.cameraOcclusion=false;shell.scale.set(1.4,1,1.4);root.add(shell);
 const field=mirrorField(root),pulses=createGroundPulses(root);
 // One shared dynamic line buffer for the discharge between the perimeter coils.
 const geometry=new T.BufferGeometry(),arcs=new T.BufferAttribute(new Float32Array(16*24*6),3).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',arcs);
 const corona=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xe2b6ff,transparent:true,opacity:.18,depthWrite:false}));
 corona.name='雷阙 · 沿柱电弧';corona.frustumCulled=false;shell.add(corona);
 let lastFrame=-1,previous=0,charge=0;
 function spark(time,charging){
  const dt=time-previous;
  if(dt<0)charge=0;
  else charge+=(Number(charging)-charge)*(1-Math.exp(-dt*4));
  previous=time;
  rim.update(time,charge);
  // Keep the arc continuous and ease into windups instead of a full-ring flash.
  corona.material.opacity=.22+.055*Math.sin(time*1.7)+.22*charge;
  const frame=Math.floor(time*18);
  if(lastFrame===frame)return;
  lastFrame=frame;
  let k=0;
  for(let i=0;i<16;i++){
   const a=i*2*Math.PI/16;
   let x=12.7*Math.sin(a),z=12.7*Math.cos(a),y=4.79;
   for(let j=1;j<=24;j++){
    arcs.setXYZ(k++,x,y,z);
    const f=j/24,arc=Math.sin(f*Math.PI);
    const phase=i*71+j*37;
    const noise=arc*(.17*Math.sin(phase*phase+time*3)+.22*Math.cos(phase*7.43+j*j)+.14*Math.sin(j*.91+time));
    x=(12.7+noise*.19)*Math.sin(a+f*Math.PI/8);
    z=(12.7+noise*.19)*Math.cos(a+f*Math.PI/8);
    y=4.79-arc*(1.22+.31*Math.cos(2*i+time))+noise*.63;
    arcs.setXYZ(k++,x,y,z);
   }
  }
  arcs.needsUpdate=true;
 }
 const staticPlates=modelParts();
 const pulseGeometry=new T.RingGeometry(.986,1.014,48);
 const seals=plates.map(({x,z})=>{
  const b=modelParts(),group=new T.Group(),m=light.clone();
  group.userData.cameraOcclusion=false;
  root.add(group);group.position.set(x,.061,z);
  metalPlate(staticPlates,steel,brass,housing,x,z);
  b.part(m,new T.RingGeometry(plateRadius-.021,plateRadius+.021,80).rotateX(-Math.PI/2),0,.018,0);
  b.part(m,new T.RingGeometry(.22,.254,40).rotateX(-Math.PI/2),0,.017,0);
  for(let k=0;k<8;k++){
   const a=k*Math.PI/4;
   b.part(m,new T.RingGeometry(.94,.985,10,1,a-.24,.48).rotateX(-Math.PI/2),0,.016,0);
  }
  b.build(group,'接地印');
  for(const mesh of group.children)mesh.castShadow=false;
  const pulse=new T.Mesh(pulseGeometry,new T.MeshBasicMaterial({color:0xcdffff,transparent:true,depthWrite:false}));
  pulse.rotation.x=-Math.PI/2;pulse.position.y=.08;group.add(pulse);
  return {m,pulse};
 });
 const inlays=new T.Group();
 inlays.userData.cameraOcclusion=false;root.add(inlays);
 staticPlates.build(inlays,'接地印 · 金属引流盘');
 for(const m of inlays.children)m.castShadow=false;
 return {root,ready:rim.ready,update(e,time){
  field(e,time);
  drain(e,time);
  strike(e,time);
  pulses(e?.groundPulses,time);
  spark(time,!e?.field&&e?.state==='windup'&&e.move?.element==='electric');
  seals.forEach(({m,pulse},i)=>{
   const left=(e?.plateReady?.[i]??0)-time;
   const age=recharge-left;
   m.color.setHex(left>0?0x465467:0x62fff6);
   if(left>0&&age<.86)m.color.lerp(light.color,1-T.MathUtils.smoothstep(age,.27,.86));
   const t=left>0?(recharge-left)*1.65:(time*.7)%1;
   pulse.visible=t<1;
   pulse.scale.setScalar(left>0?1+2*t:.72+t*.61);
   pulse.material.opacity=left>0?1-t:.13*Math.sin(t*Math.PI);
  });
 }};
}
// One lathed pattern for all four discs. Keep the highlights broad enough to
// survive mipmapping when the camera rises for the mirror puzzle.
function brushedSteel(){
 const size=256,bytes=new Uint8Array(size*size*4);
 for(let i=0;i<size*size;i++){
  const x=(i%size+.5)/128-1,z=(Math.floor(i/size)+.5)/128-1;
  const r=Math.hypot(x,z),a=Math.atan2(z,x);
  const shine=Math.pow(Math.abs(Math.cos(a+.55)),7);
  const groove=15*Math.sin(r*152)+9*Math.sin(r*279);
  const v=110+shine*81+groove+14*Math.cos(4*a);
  bytes.set([v*.84,v*.95,v+14,255],4*i);
 }
 const map=new T.DataTexture(bytes,size,size);
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.needsUpdate=true;
 return surface(0xe1eeff,.71,.32,{map,emissive:0x283749,emissiveMap:map});
}
function metalPlate(b,steel,brass,housing,x,z){
 const R=plateRadius,flat=g=>g.rotateX(-Math.PI/2);
 b.part(housing,new T.CylinderGeometry(R,R+.06,.065,80),x,.029,z);
 b.part(steel,flat(new T.CircleGeometry(1.21,80)),x,.065,z);
 for(const r of [.32,1.17,1.29])b.part(brass,flat(new T.RingGeometry(r-.016,r+.016,80)),x,.071,z);
 b.part(housing,new T.CylinderGeometry(.2,.28,.044,16),x,.081,z);
 b.part(brass,flat(new T.CircleGeometry(.105,12)),x,.106,z);
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,s=Math.sin(a),c=Math.cos(a);
  b.part(housing,new T.BoxGeometry(.12,.009,.83).rotateY(a),x+.74*s,.069,z+.74*c);
  b.part(brass,new T.BoxGeometry(.036,.011,.78).rotateY(a),x+.74*s,.072,z+.74*c);
  b.part(brass,new T.CylinderGeometry(.063,.086,.035,6),x+1.25*s,.076,z+1.25*c);
 }
}
// A thin strip keeps fragment cost proportional to the wave circumference.
function createGroundPulses(root){
 const geometry=new T.RingGeometry(1,2,192);
 const rings=Array.from({length:pulseSpec.count},()=>{
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{radius:{value:0},clock:{value:0},power:{value:1},width:{value:pulseSpec.width}},
   vertexShader:`
    uniform float radius,width;
    varying vec2 axis;
    varying float offset;
    void main(){
     axis=normalize(position.xy);
     offset=(length(position.xy)-1.5)*width*2.5;
     vec2 point=axis*max(0.,radius+offset);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(point,0.,1.);
    }`,
   fragmentShader:`
    uniform float clock,power,radius;
    varying vec2 axis;
    varying float offset;
    void main(){
     vec2 p=axis*(radius+1.);
     float t=clock*17.;
     float ripple=.038*sin(dot(p,vec2(6.,9.))+t)+.019*sin(p.x*29.-t*2.+sin(p.y*17.));
     float d=abs(offset-ripple);
     float fork=abs(offset+.09+.05*sin(p.y*11.+t)+ripple);
     float core=exp(-d*65.)+.55*exp(-fork*90.);
     vec3 col=vec3(.12,.46,1.)*exp(-d*10.)+vec3(.82,.96,1.)*core;
     gl_FragColor=vec4(col,power*(1.-smoothstep(.23,.39,abs(offset))));
     #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.visible=false;mesh.frustumCulled=false;mesh.rotation.x=-Math.PI/2;
  root.add(mesh);
  return mesh;
 });
 return (waves,time)=>rings.forEach((mesh,i)=>{
  const wave=waves?.[i];
  mesh.visible=!!wave&&!wave.done&&time>=wave.at-.36;
  if(!mesh.visible)return;
  const lead=Math.max(0,wave.at-time)/.36;
  mesh.position.set(wave.x,.06,wave.z);
  const u=mesh.material.uniforms;
  u.radius.value=wave.radius+lead*.52;
  u.clock.value=time;
  u.power.value=(1-lead)*Math.min(1,(pulseSpec.reach-wave.radius)*2);
 });
}
