import * as T from 'three';
import {BOILER_VALVES,COOLING,createFoundryColliders} from './cooling.js';

// Staggered virtual pipes. R holds water depth, GB signed east/north
// discharge per step and A entrained air. One grid shared by all four valves.
export const SIZE=128,STEP=1/30;
const DX=24/SIZE;
export function bedMap(){
 const solids=createFoundryColliders('cinderWarden'),bed=new Uint8Array(SIZE*SIZE);
 for(let j=0;j<SIZE;j++)for(let i=0;i<SIZE;i++){
  const x=(i+.5)*DX-12,z=(j+.5)*DX-12,r=Math.hypot(x,z);
  const blocked=r>=11.4||solids.some(c=>(x-c.x)**2+(z-c.z)**2<=Math.max(c.radius,.12)**2);
  const channel=r>10.75||Math.min(Math.abs(x-Math.round(x/4)*4),Math.abs(z-Math.round(z/4)*4))<.15;
  bed[i+j*SIZE]=blocked?255:channel?128:0;
 }
 return bed;
}
const common=`
 uniform sampler2D field,bed,source;
 const ivec2 X=ivec2(1,0),Z=ivec2(0,1);
 vec4 cell(ivec2 p){return texelFetch(field,p,0);}
 float tile(ivec2 p){return texelFetch(bed,p,0).r;}
`;
const momentum=common+`
 // Hydrostatic acceleration g h dt²/dx². Limit outflow to a quarter
 // per face so even a four-way split cannot produce negative depth.
 float flux(ivec2 p,ivec2 dir,float h,float f,float kind){
  float next=tile(p+dir);
  if(next>.8)return 0.;
  float other=cell(p+dir).r;
  float slope=h-other+(next-kind)*.36;
  float depth=clamp(.5*(h+other),.009,.12);
  float splash=texelFetch(source,p,0).g-texelFetch(source,p+dir,0).g;
  float push=(h+other)*splash*.42;
  float q=f*.88+(.31*depth)*slope+push;
  // The trenches collect runoff and drain radially to the outside.
  if(kind>.2&&next>.2)q+=dot(vec2(p)-63.5,vec2(dir))*.00075*(h+other);
  return clamp(q,-other*.245,h*.245);
 }
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float k=tile(p);
  if(k>.8){gl_FragColor=vec4(0.);return;}
  vec4 s=cell(p);
  gl_FragColor=vec4(s.r,flux(p,X,s.r,s.g,k),flux(p,Z,s.r,s.b,k),s.a);
 }`;
const continuity=common+`
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float k=tile(p);
  if(k>.8){gl_FragColor=vec4(0.);return;}
  vec4 s=cell(p);
  vec2 impulse=texelFetch(source,p,0).rg;
  float delta=cell(p-X).g+cell(p-Z).b-s.g-s.b;
  float drain=k>.2?.95:.991;
  float h=max(0.,(s.r+delta)*drain-.000043)+impulse.r*.013;
  float foam=s.a*.89+abs(delta)*1.7+impulse.r*.43+impulse.g*min(h*9.,.18);
  gl_FragColor=vec4(min(h,.23),s.gb,min(foam,1.));
 }`;

function texture(data,format){
 const t=new T.DataTexture(data,SIZE,SIZE,format);
 t.needsUpdate=true;
 return t;
}
function target(){
 return new T.WebGLRenderTarget(SIZE,SIZE,{type:T.HalfFloatType,depthBuffer:false,
  minFilter:T.LinearFilter,magFilter:T.LinearFilter});
}
export function createFluid(){
 const bed=texture(bedMap(),T.RedFormat),input=new Uint8Array(SIZE*SIZE*2);
 const source=texture(input,T.RGFormat);
 const state=target(),faces=target();
 const impacts=Array.from({length:6},()=>new T.Vector4(0,0,-10,0));
 let cursor=0;
 const uniforms={impacts:{value:impacts},pool:{value:null},bed:{value:bed},live:{value:0},inspect:{value:0},elapsed:{value:0}};
 const camera=new T.Camera(),scene=new T.Scene(),plane=new T.PlaneGeometry(2,2);
 function kernel(fragmentShader,from){
  return new T.ShaderMaterial({fragmentShader,depthTest:false,depthWrite:false,
   uniforms:{field:{value:from.texture},source:{value:source},bed:uniforms.bed},
   vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}'});
 }
 const kick=kernel(momentum,state),drift=kernel(continuity,faces);
 const quad=new T.Mesh(plane,kick);quad.frustumCulled=false;scene.add(quad);
 let renderer,prev=-1,acc=0,until=-1,clear=true,steps=0;
 const tracks=[{},{}];
 function stamp(x,z,r,amount,force){
  const u=(x+12)/DX-.5,v=(z+12)/DX-.5,w=r/DX;
  for(let j=Math.max(0,Math.ceil(v-w));j<=Math.min(SIZE-1,v+w);j++)
   for(let i=Math.max(0,Math.ceil(u-w));i<=Math.min(SIZE-1,u+w);i++){
    const a=Math.max(0,1-((u-i)**2+(v-j)**2)/(w*w)),k=(i+j*SIZE)*2;
    input[k]=Math.min(255,input[k]+amount*a);
    input[k+1]=Math.min(255,input[k+1]+force*a);
   }
 }
 function disturb(p,track,now){
  if(!p)return;
  const dx=p.x-track.x,dz=p.z-track.z,d=Math.hypot(dx,dz);
  const airborne=p.height>.08,land=track.air&&!airborne;
  if(!airborne&&land){
   const r=p.landed?1.15:.72;
   stamp(p.x,p.z,r,0,255);
   impacts[cursor++%impacts.length].set(p.x,p.z,now,r);
  }
  else if(!airborne&&d>.008&&d<1){
   const roll=p.dodgeName||p.rolling;
   track.stride=(track.stride||0)+d;
   if(roll||track.stride>.44){
    const side=track.side?-.135:.135;
    const x=p.x+dz/d*side,z=p.z-dx/d*side,r=roll?.52:.34;
    stamp(x,z,r,0,roll?235:174);
    impacts[cursor++%impacts.length].set(x,z,now,r);
    track.stride=0;track.side=!track.side;
   }
  }
  track.x=p.x;track.z=p.z;track.air=airborne;
 }
 function inject(now,zones,p,e){
  input.fill(0);
  for(let i=0;i<zones.length;i++){
   const valve=zones[i],phase=now-valve.brokenAt-.77;
   if(!(phase>=0&&now<valve.until+.77))continue;
   const {x,z}=BOILER_VALVES[i];
   for(let j=0;j<13;j++){
    const seed=j*2.39996323,range=.32+.64*((7*j+5)%13)/12;
    const a=seed+.082*Math.sin(phase*3+seed*6);
    const r=.096+range*(COOLING.radius-.1)*(.94+.06*Math.cos(phase*4+seed));
    stamp(x+Math.cos(a)*r,z+Math.sin(a)*r,.31,126,119);
   }
  }
  disturb(p,tracks[0],now);disturb(e,tracks[1],now);
  source.needsUpdate=true;
 }
 function reset(){
  acc=0;until=-1;prev=-1;clear=true;steps=0;uniforms.live.value=0;
  cursor=0;for(const hit of impacts)hit.z=-10;
  for(const t of tracks){t.x=t.z=NaN;t.air=false;t.stride=0;t.side=false;}
 }
 function advance(now,zones,p,e){
  if(!renderer)return;
  if(now<prev||(!clear&&!zones.some(v=>Number.isFinite(v.brokenAt))))reset();
  uniforms.elapsed.value=now;
  for(const v of zones)if(Number.isFinite(v.brokenAt)&&now>=v.brokenAt&&now<v.until+.85)until=now+3.6;
  if(now>=until){if(!clear)reset();return;}
  uniforms.live.value=Math.min(1,(until-now)*1.6);
  acc+=prev<0?STEP:Math.min(.1,now-prev);prev=now;
  if(acc<STEP-1e-8)return;
  const old=renderer.getRenderTarget(),auto=renderer.autoClear;
  renderer.autoClear=false;
  try{
   if(clear){
    renderer.setRenderTarget(state);
    const color=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
    renderer.setClearColor(0,0);renderer.clear(true,false,false);renderer.setClearColor(color,alpha);
    clear=false;uniforms.pool.value=state.texture;
   }
   while(acc>=STEP-1e-8){
    acc-=STEP;inject(now-acc,zones,p,e);
    quad.material=kick;renderer.setRenderTarget(faces);renderer.render(scene,camera);
    quad.material=drift;renderer.setRenderTarget(state);renderer.render(scene,camera);steps++;
   }
  }finally{renderer.setRenderTarget(old);renderer.autoClear=auto;}
 }
 return {uniforms,reset,advance,
  connect(r){if(r.extensions.has('EXT_color_buffer_float')||r.extensions.has('EXT_color_buffer_half_float'))renderer=r;},
  // Explicit diagnostics only. Never read back from the GPU in the game loop.
  snapshot(){
   if(!renderer||!uniforms.live.value)return {steps,live:false};
   const a=new Uint16Array(SIZE*SIZE*4);
   renderer.readRenderTargetPixels(state,0,0,SIZE,SIZE,a);
   let peak=0,pool=0,drains=0,solid=0,flow=0;
   const decode=T.DataUtils.fromHalfFloat;
   for(let i=0;i<a.length;i+=4){
    const h=decode(a[i]),kind=bed.image.data[i/4];
    peak=Math.max(peak,h);
    flow+=Math.abs(decode(a[i+1]))+Math.abs(decode(a[i+2]));
    if(kind===255)solid+=h;else if(kind===128)drains+=h;else pool+=h;
   }
   return {steps,live:true,pool,drains,solid,peak,flow};
  }
 };
}
