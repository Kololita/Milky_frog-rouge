import {createInductionRim} from './induction-rim.js';
import {mirrorField} from './mirror-field-view.js';
import * as T from 'three';
import {modelParts,surface,atlas} from './celestial-model.js';
import {mountainSky} from './observatory.js';
import {plates,plateRadius,recharge,pulseSpec} from './induction.js';
export function inductionCourt(scene){
 const root=new T.Group(),textures=atlas(),parts=modelParts();
 root.visible=false;scene.add(root);
 const rim=createInductionRim(root);
 const sky=mountainSky(textures.load('peaks'));
 sky.userData.cameraOcclusion=false;
 sky.material.uniforms.tint.value.setHex(0x6076ac);root.add(sky);
 const dial=textures.load('dial'),floor=surface(0x607288,.36,.48,{map:dial,bumpMap:dial,bumpScale:.04});
 const jade=surface(0x143746,.56,.42),brass=surface(0xb38453,.53,.37);
 const light=new T.MeshBasicMaterial({color:0x83fbff});
 parts.part(floor,new T.CircleGeometry(11.6,128).rotateX(-Math.PI/2));
 const circle=(b,m,r,y,w)=>b.part(m,new T.RingGeometry(r-w,r+w,r>2?96:48).rotateX(-Math.PI/2),0,y,0);
 circle(parts,light,11,.01,.027);circle(parts,brass,10.87,.008,.047);
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16;
  const place=(m,g,r,y)=>parts.part(m,g.translate(0,y,r).rotateY(a));
  for(let k=0;k<3;k++)place(brass,new T.PlaneGeometry(.07,.45).rotateX(-Math.PI/2),10.45-k*.6,.01);
 }
 for(let i=0;i<4;i++)for(const x of [-.12,.12])
  parts.part(brass,new T.PlaneGeometry(.04,4.6).rotateX(-Math.PI/2).translate(x,.007,8.57).rotateY(i*Math.PI/2));
 const shell=new T.Group();shell.userData.cameraOcclusion=false;shell.scale.set(1.4,1,1.4);root.add(shell);
 const field=mirrorField(root),pulses=createGroundPulses(root);
 parts.build(shell,'引雷柱阵');
 for(const mesh of shell.children){
  mesh.castShadow=false;mesh.receiveShadow=mesh.material===floor;
 }
 // One shared dynamic line buffer for the discharge between the perimeter coils.
 const geometry=new T.BufferGeometry(),arcs=new T.BufferAttribute(new Float32Array(16*12*6),3).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',arcs);
 const corona=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xa6dcff,transparent:true,opacity:.18,depthWrite:false}));
 corona.name='雷阙 · 沿柱电弧';corona.frustumCulled=false;shell.add(corona);
 let lastFrame=-1,previous=0,charge=0;
 function spark(time,charging){
  const dt=time-previous;
  if(dt<0)charge=0;
  else charge+=(Number(charging)-charge)*(1-Math.exp(-dt*4));
  previous=time;
  rim(time,charge);
  // Keep the arc continuous and ease into windups instead of a full-ring flash.
  corona.material.opacity=.16+.055*Math.sin(time*1.7)+.27*charge;
  const frame=Math.floor(time*18);
  if(lastFrame===frame)return;
  lastFrame=frame;
  let k=0;
  for(let i=0;i<16;i++){
   const a=i*2*Math.PI/16;
   let x=12.7*Math.sin(a),z=12.7*Math.cos(a),y=4.79;
   for(let j=1;j<=12;j++){
    arcs.setXYZ(k++,x,y,z);
    const f=j/12,arc=Math.sin(f*Math.PI);
    const noise=arc*(.23*Math.sin(i*3+time*3+j*47)+.32*Math.sin(i*31+j*3.1));
    x=(12.7+noise*.19)*Math.sin(a+f*Math.PI/8);
    z=(12.7+noise*.19)*Math.cos(a+f*Math.PI/8);
    y=4.79+arc*(.73+.31*Math.cos(2*i+time))+noise*.51;
    arcs.setXYZ(k++,x,y,z);
   }
  }
  arcs.needsUpdate=true;
 }
 const staticPlates=modelParts();
 const pulseGeometry=new T.RingGeometry(.97,1.03,48);
 const seals=plates.map(({x,z})=>{
  const b=modelParts(),group=new T.Group(),m=light.clone();
  group.userData.cameraOcclusion=false;
  root.add(group);group.position.set(x,.018,z);
  staticPlates.part(jade,new T.CircleGeometry(plateRadius,64).rotateX(-Math.PI/2),x,.018,z);
  circle(b,m,plateRadius,.02,.032);staticPlates.part(brass,new T.RingGeometry(1.186,1.234,48).rotateX(-Math.PI/2),x,.033,z);
  for(let i=0;i<16;i++)b.part(m,new T.BoxGeometry(.045,.014,.14).translate(0,.018,1.06).rotateY(i*Math.PI/8));
  for(const [w,z] of [[1.2,0],[.8,.26],[.38,.52]])b.box(m,w,.02,.08,0,.025,z);
  b.box(m,.09,.02,.76,0,.025,-.38);
  b.build(group,'接地印');
  for(const mesh of group.children)mesh.castShadow=false;
  const pulse=new T.Mesh(pulseGeometry,new T.MeshBasicMaterial({color:0xcdffff,transparent:true,depthWrite:false}));
  pulse.rotation.x=Math.PI/2;pulse.position.y=.08;group.add(pulse);
  return {m,pulse};
 });
 const inlays=new T.Group();
 inlays.userData.cameraOcclusion=false;root.add(inlays);
 staticPlates.build(inlays,'接地印 · 铜镶边');
 for(const m of inlays.children)m.castShadow=false;
 return {root,ready:textures.ready(),update(e,time){
  field(e,time);
  pulses(e?.groundPulses,time);
  spark(time,!e?.field&&e?.state==='windup'&&e.move?.element==='electric');
  seals.forEach(({m,pulse},i)=>{
   const left=(e?.plateReady?.[i]??0)-time;
   m.color.setHex(left>0?0x465467:0x62fff6);
   const t=left>0?(recharge-left)*1.65:(time*.7)%1;
   pulse.visible=t<1;
   pulse.scale.setScalar(left>0?1+2*t:.72+t*.61);
   pulse.material.opacity=1-t;
  });
 }};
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
