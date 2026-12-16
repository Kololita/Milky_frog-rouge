import * as T from 'three';
import {arcRibbon} from './arc-effects.js';
import {shieldBreak} from './induction-discharge.js';
import {normal,maxMirrors} from './mirror-circuit.js';

function mirror(){
 const base=new T.Group(),panel=new T.Group();
 const iron=new T.MeshStandardMaterial({color:0x374659,metalness:.55,roughness:.37});
 const gold=new T.MeshStandardMaterial({color:0xffb852,metalness:.42,roughness:.32});
 const silver=new T.MeshStandardMaterial({color:0xe3ffff,emissive:0x497f9c,roughness:.12,metalness:.24});
 function part(parent,mat,w,h,d,x,y,z){
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
  m.position.set(x,y,z);parent.add(m);return m;
 }
 base.add(panel);panel.position.y=1.1;
 part(panel,iron,1.65,1.84,.1,0,0,-.06);
 part(panel,silver,1.54,1.73,.03,0,0,0);
 for(const s of [-1,1]){
  part(panel,gold,.06,1.85,.14,.8*s,0,-.046);
  part(panel,gold,1.58,.06,.14,0,.9*s,-.046);
  part(base,iron,.085,1.1,.1,.48*s,.55,-.14);
  part(base,gold,.105,.12,.93,.48*s,.06,-.48);
  part(base,iron,.07,1.03,.07,.48*s,.45,-.48).rotation.x=.71;
 }
 part(base,iron,1.6,.1,1.12,0,.05,-.31);
 return {base,panel};
}
export function mirrorField(root){
 const group=new T.Group();root.add(group);group.visible=false;
 const mirrors=Array.from({length:maxMirrors},mirror);
 for(const {base} of mirrors)group.add(base);
 const orb=new T.Mesh(new T.SphereGeometry(1.72,40,24),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`varying float rim;void main(){vec4 p=modelViewMatrix*vec4(position,1.);rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying float rim;void main(){gl_FragColor=vec4(.14,.57,1.,.16+pow(rim,2.)*1.85);}`
 }));
 group.add(orb);
 const discharge=shieldBreak(group);
 const red=arcRibbon(group,12,null,.02),core=arcRibbon(group,12,null,.1),blue=arcRibbon(group,512,null,.43);
 const path=new Float32Array(72),arcs=new Float32Array(3072);
 const emitter=new T.Mesh(new T.SphereGeometry(.31,16,12),new T.MeshBasicMaterial({color:0xff281c}));
 group.add(emitter);
 return (e,time)=>{
  const f=e?.field;
  group.visible=!!f;if(!f)return;
  const active=f.brokenAt==null;
  const raised=active?T.MathUtils.smoothstep(e.elapsed,.15,1.3):1-T.MathUtils.smoothstep(e.elapsed-f.brokenAt,0,.75);
  mirrors.forEach(({base,panel},i)=>{
   const m=f.mirrors[i];base.visible=!!m;if(!m)return;
   const [nx,nz]=normal(m);
   base.position.set(m.x,(raised-1)*2.65,m.z);
   base.rotation.y=Math.atan2(nx,nz);panel.rotation.x=m.center?-Math.PI/4:0;
  });
  const age=active?-1:e.elapsed-f.brokenAt;
  discharge(age);
  blue.visible=active;
  orb.visible=active||age<.22;
  orb.position.set(e.x,e.height+.92,e.z);
  red.visible=core.visible=emitter.visible=active&&raised>=1;
  if(!active)return;
  if(red.visible){
   emitter.position.set(f.points[0].x,1.1,f.points[0].z);
   for(let i=1;i<f.points.length;i++){
    const a=f.points[i-1],b=f.points[i];
    path.set([a.x,1.1,a.z,b.x,1.1,b.z],(i-1)*6);
   }
   red.userData.draw(path,f.points.length-1,0xff0000,.22,1.35);
   core.userData.draw(path,f.points.length-1,0xff0900,.057,1);
  }
  const c=orb.position;
  let n=0;
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8;
   let x=17.78*Math.sin(a),z=17.78*Math.cos(a),y=4.79;
   const sx=x,sz=z;
   for(let j=1;j<=24;j++){
    const t=j/24,p=i*17+j*51+Math.floor(time*23)*1.97,w=Math.sin(t*Math.PI)*.33;
    const xx=sx+(c.x-sx)*t+w*Math.sin(p),zz=sz+(c.z-sz)*t+w*Math.cos(p),yy=4.79+(c.y-4.79)*t+w*Math.sin(p*7);
    arcs.set([x,y,z,xx,yy,zz],n);n+=6;x=xx;y=yy;z=zz;
   }
  }
  for(let i=0;i<4;i++){
   let x,y,z;
   for(let j=0;j<=32;j++){
    const a=j*Math.PI/16+time*2,b=i*1.57+time+.11*Math.sin(15*a);
    const xx=c.x+1.71*Math.cos(a)*Math.cos(b),yy=c.y+1.71*Math.sin(a),zz=c.z+1.71*Math.cos(a)*Math.sin(b);
    if(j){arcs.set([x,y,z,xx,yy,zz],n);n+=6;}
    x=xx;y=yy;z=zz;
   }
  }
  blue.userData.draw(arcs,n/6,0x087bff,.105,.96);
 };
}
