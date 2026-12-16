import * as T from 'three';
import {breakTiming} from './mirror-circuit.js';
import {arcRibbon} from './arc-effects.js';
import {plates,recharge} from './induction.js';

const tau=2*Math.PI;
const smooth=T.MathUtils.smoothstep;

// Share one filament buffer and one soft halo per effect, including all branches.
function lightning(parent,capacity){
 const hot=arcRibbon(parent,capacity),halo=arcRibbon(parent,capacity,null,.08);
 const data=new Float32Array(capacity*6);
 let count=0;
 function strand(x,y,z,tx,ty,tz,steps,seed,spread){
  const ox=x,oy=y,oz=z;
  for(let i=1;i<=steps;i++){
   const t=i/steps,w=Math.sin(Math.PI*t)*spread,p=seed+i*39.37;
   data[count++]=x;data[count++]=y;data[count++]=z;
   x=ox+(tx-ox)*t+w*Math.sin(p);
   y=oy+(ty-oy)*t+w*Math.sin(p*5.9)*.58;
   z=oz+(tz-oz)*t+w*Math.cos(p*3.4);
   data[count++]=x;data[count++]=y;data[count++]=z;
  }
 }
 function draw(power,width){
  hot.userData.draw(data,count/6,0x9dfaff,width,power);
  halo.userData.draw(data,count/6,0x4959ff,width*3.7,power*.58);
  count=0;
 }
 return {strand,draw};
}

export function groundDischarge(root){
 const flash=new T.Group();flash.name='接地印 · 导流';root.add(flash);
 flash.visible=false;
 const bolts=lightning(flash,8*18);
 return (e,now)=>{
  const i=e?.plateReady?.findIndex(end=>end>now+recharge-.86&&end<=now+recharge)??-1;
  flash.visible=i>=0&&e.health>0&&!e.field;
  if(!flash.visible)return;
  const plate=plates[i],age=now+recharge-e.plateReady[i];
  const drift=smooth(age,0,.54),fade=1-smooth(age,.28,.86);
  for(let k=0;k<8;k++){
   const a=k*tau/8+age*1.8,b=a+.85;
   const x=e.x+.68*Math.sin(a),y=1.26+.45*Math.cos(3*a),z=e.z+.68*Math.cos(a);
   const tx=plate.x+.99*Math.sin(b),tz=plate.z+.99*Math.cos(b);
   const end=smooth(age,0,.17),start=drift*.96;
   // Current travels from the shell to the pickup ring, then into the central sink.
   bolts.strand(x+(tx-x)*start,y*(1-start)+.09,z+(tz-z)*start,
     x+(tx-x)*end,y*(1-end)+.09,z+(tz-z)*end,12,k*11+Math.floor(age*28)*.71,.21*fade);
   if(end===1)bolts.strand(tx,.096,tz,plate.x,.093,plate.z,6,a+age*21,.054);
  }
  bolts.draw(fade,.063);
 };
}

// Separate from the mirror field: the landing ripples out after the puzzle despawns.
export function mantisStrike(root){
 const group=new T.Group();group.visible=false;group.name='镜阵 · 雷落';root.add(group);
 const bolts=lightning(group,224);
 const ring=new T.Mesh(new T.RingGeometry(.934,1,64),new T.MeshBasicMaterial({
  color:0xa9edff,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide
 }));
 ring.rotation.x=-Math.PI/2;ring.position.y=.09;group.add(ring);
 return (e,now)=>{
  const age=e?.field?.brokenAt!=null?e.elapsed-e.field.brokenAt:-1;
  const hit=age-breakTiming.shock,land=now-e?.mantisCrashAt;
  const grounded=land>=0&&land<.42;
  group.visible=grounded||hit>=0;
  if(!group.visible)return;
  ring.visible=grounded;
  if(grounded){
   const t=land/.42,r=.6+3.7*(1-(1-t)**2);
   ring.scale.setScalar(r);ring.material.opacity=.82*(1-t)**2;
   for(let i=0;i<16;i++){
    const a=i*tau/16,d=r*(.68+.28*Math.cos(i*13)),h=.08+3.1*t*(1-t);
    bolts.strand(.4*Math.sin(a),.15,.4*Math.cos(a),d*Math.sin(a),h,d*Math.cos(a),6,i*8,.18);
   }
   bolts.draw((1-t)**2,.088);return;
  }
  const y=e.height+.96,seed=Math.floor(hit*25)*5.61;
  if(age<breakTiming.drop){
   const power=1-smooth(hit,.2,breakTiming.drop-breakTiming.shock);
   // One hard overhead stroke, a pair of forks and short arcs across the shell.
   bolts.strand(.58,16,-.5,0,y,0,32,seed,.5);
   for(const side of [-1,1])bolts.strand(side*2.8,12,side,0,y,0,21,seed+side,.44);
   for(let i=0;i<9;i++){
    const a=i*tau/9+hit*2;
    bolts.strand(0,y+.17,0,1.56*Math.sin(a),y+.88*Math.sin(3*a),1.56*Math.cos(a),12,seed+i,.37);
   }
   bolts.draw(power*1.05,.13);
  }else{
   const trail=6.76-y;
   for(let i=0;i<6;i++){
    const a=i*tau/6,x=.62*Math.sin(a),z=.62*Math.cos(a);
    bolts.strand(x,y,z,x*1.42,y+trail*.68,z*1.42,9,i*19,.1);
   }
   bolts.draw(.75*smooth(trail,0,.84),.054);
  }
 };
}

// An icosphere breaks along its actual triangular facets. Each triangle retains
// the same centre and spin for the whole shot, even when simulation time stops.
function fracture(){
 const g=new T.IcosahedronGeometry(1.73,2),pos=g.getAttribute('position');
 const centers=[],corners=[],seeds=[];
 const center=new T.Vector3(),v=new T.Vector3();
 for(let i=0;i<pos.count;i+=3){
  center.set(0,0,0);
  for(let j=0;j<3;j++)center.add(v.fromBufferAttribute(pos,i+j));
  center.multiplyScalar(1/3);
  for(let j=0;j<3;j++){
   centers.push(center.x,center.y,center.z);
   corners.push(+(j===0),+(j===1),+(j===2));
   seeds.push(.5+.5*Math.sin(i*78.137));
  }
 }
 g.setAttribute('centerOfFace',new T.Float32BufferAttribute(centers,3));
 g.setAttribute('corner',new T.Float32BufferAttribute(corners,3));
 g.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
 const mesh=new T.Mesh(g,new T.ShaderMaterial({
  uniforms:{age:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
  forceSinglePass:true,blending:T.AdditiveBlending,
  vertexShader:`
   attribute vec3 centerOfFace,corner;
   attribute float seed;
   uniform float age;
   varying vec3 edges;
   varying float light,alpha;
   void main(){
    vec3 n=normalize(centerOfFace);
    float t=max(0.,age-.19-.08*(n.y+1.)-.06*seed);
    vec3 local=position-centerOfFace;
    vec3 axis=normalize(vec3(n.z+.13,seed+.4,-n.x));
    float a=t*(3.+seed*9.);
    vec3 spin=cos(a)*local+sin(a)*cross(axis,local)+(1.-cos(a))*axis*dot(axis,local);
    vec3 p=centerOfFace+n*(1.-exp(-t*3.))*(1.4+seed*3.3);
    p.y+=t*2.2-t*t*5.;
    p+=spin*(1.-smoothstep(0.,1.1,t));
    edges=corner;
    light=seed;
    alpha=smoothstep(.035,.16,age)*(1.-smoothstep(.14,.96,t));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   varying vec3 edges;
   varying float light,alpha;
   void main(){
    float rim=1.-smoothstep(.0,.068,min(edges.x,min(edges.y,edges.z)));
    vec3 c=mix(vec3(.24,.39,1.),vec3(.49,1.,1.),light)+rim*vec3(.45,.72,.83);
    gl_FragColor=vec4(c,alpha*(.16+.21*light+.63*rim));
   }`
 }));
 mesh.frustumCulled=false;return mesh;
}

export function shieldBreak(root){
 const burst=new T.Group();burst.name='镜阵 · 雷击破盾';burst.visible=false;root.add(burst);
 const shards=fracture(),bolts=lightning(burst,320);
 const rings=[0,1].map(i=>{
  const ring=new T.Mesh(new T.RingGeometry(.974,1,96),new T.MeshBasicMaterial({
   color:i?0xacfaff:0x958fff,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  ring.rotation.x=Math.PI/2+(i?-.26:.16);
  burst.add(ring);return ring;
 });
 burst.add(shards);
 return age=>{
  burst.visible=age>=0&&age<1.45;
  if(!burst.visible)return;
  // The solution returns the beam through the prism, striking the underside first.
  burst.position.y=6.72;
  shards.material.uniforms.age.value=age;
  const seed=Math.floor(age*26)*3.84;
  const power=1-smooth(age,.24,.76);
  if(power>0){
   const tip=-5.62+5.62*smooth(age,0,.14);
   for(let k=0;k<3;k++)bolts.strand(0,-5.62,0,0,tip,0,27,seed+k,k===0?.14:.45);
   if(age>.1){
    for(let k=0;k<8;k++){
     const a=tau*k/8,r=1.55+3.3*smooth(age,.17,.61);
     bolts.strand(0,-1.63,0,r*Math.sin(a),.75+1.4*Math.cos(3*a),r*Math.cos(a),16,seed+5*k,.36);
    }
   }
  }
  bolts.draw(power,.107);
  rings.forEach((ring,i)=>{
   const t=smooth(age,.18+i*.11,.89+i*.2);
   ring.visible=t>0&&t<1;
   ring.scale.setScalar(1.35+5*t);
   ring.material.opacity=.88*(1-t);
  });
 };
}
