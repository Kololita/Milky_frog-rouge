import * as T from 'three';
import {waterClipUniforms,updateWaterClip,waterClipGLSL} from './flame-view.js';
import {COOLING} from './cooling.js';

// A small, periodic, two-channel noise atlas. The two octaves travel at
// different speeds across the folds, with no frame-by-frame texture upload.
let atlas;
function turbulence(){
 if(atlas)return atlas;
 let seed=399;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const size=128,data=new Uint8Array(size*size*2);
 for(let c=0;c<2;c++)for(const [n,weight] of [[8,142],[16,73],[32,40]]){
  const g=Float32Array.from({length:n*n},random);
  const at=(x,y)=>g[(y%n)*n+(x%n)];
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const u=i*n/size,v=j*n/size,x=Math.floor(u),y=Math.floor(v);
   const a=T.MathUtils.smoothstep(u-x,0,1),b=T.MathUtils.smoothstep(v-y,0,1);
   data[2*(i+j*size)+c]+=weight*((1-b)*((1-a)*at(x,y)+a*at(x+1,y))+b*((1-a)*at(x,y+1)+a*at(x+1,y+1)));
  }
 }
 atlas=new T.DataTexture(data,size,size,T.RGFormat);
 atlas.wrapS=atlas.wrapT=T.RepeatWrapping;atlas.generateMipmaps=true;
 atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipmapLinearFilter;atlas.needsUpdate=true;
 return atlas;
}
const shader=waterClipGLSL+`
 uniform sampler2D turbulence;
 varying vec3 world;
 varying vec3 q;
 float proximity(vec3 zone){
  return clock<zone.z?length(world.xz-zone.xy)-4.:100.;
 }
 void main(){
  float d=min(min(proximity(water0),proximity(water1)),min(proximity(water2),proximity(water3)));
  if(d<=0.)discard;
  #ifdef RING
   vec2 uv=vec2(q.x*4.,q.y*.43-clock*.71)+q.z;
   float power=.92-q.y*1.21+.095*sin(q.x*113.09734+clock*3.+q.z*8.);
  #else
   vec2 uv=vec2(q.x*.6+q.z*.23,q.y*1.75-clock*1.37);
   float power=1.09-.71*abs(q.x)-.66*q.y;
  #endif
  vec2 curl=texture2D(turbulence,uv*.5+vec2(clock*.081,0.)).rg-.5;
  vec2 n=texture2D(turbulence,uv+curl*.32).rg-.5;
  float eddies=texture2D(turbulence,uv*2.6+n*.17).r-.5;
  float heat=power+curl.r*.72+n.g*.89+eddies*.39;
  float opacity=smoothstep(.13,.57,heat)*smoothstep(0.,.29,d+.24*n.g);
  #ifndef RING
   opacity*=.72*(1.-smoothstep(.74,1.,abs(q.x)))*(1.-smoothstep(.84,1.,q.y));
  #endif
  vec3 rgb=mix(vec3(.57,.021,.002),vec3(1.,.29,.008),smoothstep(.17,.65,heat));
  rgb=mix(rgb,vec3(1.,.91,.52),smoothstep(.58,1.16,heat));
  gl_FragColor=vec4(rgb,opacity);
  #include <colorspace_fragment>
 }`;
function sheets(parent,uniforms,ring){
 const mat=new T.ShaderMaterial({uniforms,defines:ring?{RING:1}:{},depthWrite:false,side:T.DoubleSide,
  transparent:true,forceSinglePass:true,fragmentShader:shader,vertexShader:`
  uniform float clock;
  varying vec3 q,world;
  void main(){
   float layer=float(gl_InstanceID),t=uv.y;
   vec3 p;
   #ifdef RING
    float a=uv.x*6.2831853;
    float r=1.55+.25*layer+.055*sin(a*12.-clock*5.+layer)+t*(.14*sin(a*8.+clock*4.)+.065);
    float h=.94+.23*sin(a*11.+clock*6.)+.13*cos(7.*a-clock*5.);
    p=vec3(cos(a)*r,.019+t*h,sin(a)*r);
    q=vec3(uv,layer*.43);
   #else
    float a=layer*1.04719755+.14*sin(13.*t-clock*8.+layer);
    float w=uv.x*2.-1.,z=.38+6.62*t;
    p=vec3(cos(a)*w*z*.414,.78+sin(a)*w*(.16+.58*t)+.1*sin(10.*t-clock*9.)*t,z);
    q=vec3(w,t,layer);
   #endif
   world=(modelMatrix*vec4(p,1.)).xyz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`});
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1,ring?96:8,ring?6:36),mat,ring?2:3);
 mesh.name=ring?'boiler_fire_ring':'boiler_breath_flow';
 mesh.frustumCulled=false;mesh.renderOrder=2;parent.add(mesh);
 return mesh;
}

// The sparks follow the same sector as the breath, with a shorter life
// and a rising tail. The water mask clips them independently of the sheets.
function embers(parent,uniforms){
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  vertexShader:`
   uniform float clock,firing;
   varying vec3 world;
   varying float fade;
   void main(){
    float i=float(gl_InstanceID),u=fract(i*.618),v=fract(i*.317);
    float t=fract(clock*(.8+v*.66)+i*.459),a=6.283*u;
    float z=.42+6.5*t;
    vec3 p=firing>.5?vec3(z*(u-.5)*.77,.71+(v-.5)*t+1.1*t*t,z):
      vec3(cos(a)*(1.55+.32*v),.12+t*(.62+v),sin(a)*(1.55+.32*v));
    p.x+=.07*sin(t*6.+i);
    fade=sin(t*3.14159);
    world=(modelMatrix*vec4(p,1.)).xyz;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    mv.xy+=position.xy*vec2(.012,.038)*(.68+v);
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:waterClipGLSL+`
   varying vec3 world;
   varying float fade;
   void main(){
    if(waterClips(world.xz,16.))discard;
    gl_FragColor=vec4(1.,.68,.18,fade);
    #include <colorspace_fragment>
   }`});
 const m=new T.InstancedMesh(new T.PlaneGeometry(),mat,98);
 m.name='boiler_flame_cone';m.frustumCulled=false;m.renderOrder=3;parent.add(m);
 return m;
}
// A single set of small camera-facing tongues. No second transparent
// back-face pass or animated texture uploads on the first burn tick.
export function createScorch(parent){
 const clock={value:0};
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{clock,turbulence:{value:turbulence()}},
  vertexShader:`
   uniform float clock;
   varying vec2 v;
   varying float seed;
   void main(){
    seed=float(gl_InstanceID);
    float a=seed*2.39996;
    float t=fract(.73*clock+seed*.319);
    vec3 center=vec3(.32*cos(a),.17+.55*t+.24*fract(seed*.59),.32*sin(a));
    vec4 p=modelViewMatrix*vec4(center,1.);
    p.xy+=position.xy*vec2(.26,.54)*sin(t*3.14159);
    gl_Position=projectionMatrix*p;
    v=uv;
   }`,
  fragmentShader:`
   uniform sampler2D turbulence;
   uniform float clock;
   varying vec2 v;
   varying float seed;
   void main(){
    vec2 q=vec2(.19*v.x+seed*.39,.26*v.y-clock*.64);
    float fuel=texture2D(turbulence,q).r+.55-v.y-abs(v.x-.5)*1.45;
    float mask=smoothstep(.0,.22,v.y)*(1.-smoothstep(.24,.5,abs(v.x-.5)));
    vec3 col=mix(vec3(.99,.12,.007),vec3(1.,.83,.27),smoothstep(.18,.88,fuel));
    gl_FragColor=vec4(col,.82*mask*smoothstep(.1,.59,fuel));
    #include <colorspace_fragment>
   }`});
 const m=new T.InstancedMesh(new T.PlaneGeometry(),mat,18);
 m.name='player-burn';m.frustumCulled=false;m.visible=false;parent.add(m);
 return {update(on,now){clock.value=now;m.visible=on;}};
}

export function createBurner(root){
 const uniforms={...waterClipUniforms(),turbulence:{value:turbulence()},firing:{value:0}};
 const ring=sheets(root,uniforms,true),flow=sheets(root,uniforms,false),sparks=embers(root,uniforms);
 return (e,time,shooting,aura,rain)=>{
  flow.visible=shooting;ring.visible=aura;sparks.visible=shooting||aura;
  uniforms.firing.value=shooting?1:0;uniforms.clock.value=time;
  updateWaterClip({uniforms},e.waterZones,rain);
 };
}

// Sample the water boundary along rays in the attack sector. If an aura
// extinguishes, cache its last contact position while the vapour disperses.
export function createSteam(root){
 const uniforms={clock:{value:0},turbulence:{value:turbulence()}};
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  vertexShader:`
   uniform float clock;
   attribute vec3 contact;
   varying vec2 v;varying float opacity,seed;
   void main(){
    seed=float(gl_InstanceID)*.7922;
    float t=fract(seed+clock*(.87+.32*fract(seed*1.83)));
    vec3 center=vec3(contact.x,.18+.42*fract(seed*3.)+t*1.35,contact.y);
    center.xz+=vec2(cos(seed*22.),sin(seed*31.))*(t*.38+.12);
    vec4 mv=modelViewMatrix*vec4(center,1.);
    mv.xy+=position.xy*(.29+t*.81);
    opacity=contact.z*sin(t*3.14159)*.38;
    gl_Position=projectionMatrix*mv;v=uv;
   }`,
  fragmentShader:`
   varying vec2 v;varying float opacity,seed;
   uniform sampler2D turbulence;
   uniform float clock;
   void main(){
    vec2 uv=v*.27+vec2(seed,-clock*.21);
    float cloud=texture2D(turbulence,uv).r;
    float mask=1.-smoothstep(.03,.48,length(v-.5)+.17*(cloud-.5));
    gl_FragColor=vec4(vec3(.63,.69,.72),opacity*mask*cloud);
    #include <colorspace_fragment>
   }`});
 const geometry=new T.PlaneGeometry();
 const contacts=new T.InstancedBufferAttribute(new Float32Array(72*3),3);
 geometry.setAttribute('contact',contacts);
 const mist=new T.InstancedMesh(geometry,mat,72);
 mist.name='quench-steam';mist.renderOrder=4;mist.frustumCulled=false;
 mist.userData.cameraOcclusion=false;mist.visible=false;root.add(mist);
 const fresh=new Float32Array(2*(17+9)*4);
 let previousAura=false,last=-1,until=-1,count=0;
 function update(e,zones,now,shooting){
  if(!e||now<last){previousAura=false;count=0;until=-1;}
  last=now;uniforms.clock.value=now;
  const extinguished=previousAura&&!e?.activeAura;
  previousAura=!!e?.activeAura;
  let found=0;
  if(extinguished||shooting)for(const v of zones){
   if(v.until<=now)continue;
   const x=v.x-e.x,z=v.z-e.z,r=COOLING.radius;
   if(extinguished&&x*x+z*z<=(r+1.95)**2){
    const dir=Math.atan2(x,z);
    for(let k=-4;k<=4;k++){
     fresh[found++]=e.x+1.7*Math.sin(dir+k*.14);fresh[found++]=e.z+1.7*Math.cos(dir+k*.14);
    }
   }
   if(!shooting)continue;
   for(let j=-8;j<=8;j++){
    const a=e.heading+j*Math.PI/64,dx=Math.sin(a),dz=Math.cos(a);
    const along=x*dx+z*dz,side=x*dz-z*dx;
    if(Math.abs(side)>=r)continue;
    const dist=along-Math.sqrt(r*r-side*side);
    if(dist>.25&&dist<7){fresh[found++]=e.x+dx*dist;fresh[found++]=e.z+dz*dist;}
   }
  }
  const first=found>0&&now>=until;
  if(found){
   count=Math.min(found*3,72);until=now+.83;
   for(let i=0;i<count;i++){
    const k=2*i%found;contacts.setXYZ(i,fresh[k],fresh[k+1],1);
   }
  }else if(now<until){
   for(let i=0;i<count;i++)contacts.setZ(i,(until-now)/.83);
  }else count=0;
  mist.visible=count>0;mist.count=count;
  if(count)contacts.needsUpdate=true;
  return first;
 }
 return {update};
}
