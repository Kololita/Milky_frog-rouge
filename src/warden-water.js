import * as T from 'three';
import {BOILER_VALVES,COOLING} from './cooling.js';

// Fixed, indexed sheets of water. The path is ballistic, the surface normals
// and edge coverage vary continuously. No readback, transmission or bloom.
function jets(){
 const positions=[],uv=[],indices=[];
 for(let i=0;i<15;i++){
  const angle=i*2.399963,range=1.47+2.28*((i*7)%15)/14;
  for(let j=0;j<=22;j++){
   const t=j/22,k=positions.length/3;
   for(const side of [-1,1]){
    positions.push(angle,range,i);
    uv.push(t,side);
   }
   if(j<22)indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
 }
 // Short fans of returning spray reuse the same draw and jet clock.
 for(let i=0;i<90;i++){
  const k=positions.length/3;
  for(const t of [0,1])for(const side of [-1,1]){
   positions.push(i%15,Math.floor(i/15),-1-i);
   uv.push(t,side);
  }
  indices.push(k,k+1,k+2,k+2,k+1,k+3);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
 g.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),4.3);
 return g;
}
const jetVertex=`
 uniform float time,age,tail,detail;
 varying vec3 v;
 void main(){
  float k=position.z;
  if(k<0.){
   float id=position.x;
   float t=fract(time*(2.2+.24*sin(k))+k*.618);
   float range=1.47+2.28*mod(id*7.,15.)/14.;
   float f=(time-.43*t)*9.-8.+id*2.;
   float a=id*2.399963+.048*sin(f*.24);
   vec2 p=vec2(cos(a),sin(a))*(range+.15*sin(f*.41));
   p+=vec2(sin(k*9.),cos(k*9.))*(.09+.31*t);
   vec4 mv=modelViewMatrix*vec4(p.x,.018+.66*t*(1.-t),p.y,1.);
   mv.xy+=vec2(uv.y*.021,(uv.x-.5)*.065);
   v=vec3(uv.y,k,.52*detail*(1.-t)*smoothstep(.49,.68,age)*(1.-smoothstep(.54,.82,tail)));
   gl_Position=projectionMatrix*mv;return;
  }
  float u=uv.x;
  float f=time*9.-u*8.+k*2.;
  float a=position.x+.048*sin(f*.24);
  vec2 dir=vec2(cos(a),sin(a));
  float range=position.y+.15*sin(f*.41);
  float y=.83*(1.-u*u)+(1.15+.9*sin(k*17.)+.8*step(k,3.))*u*(1.-u);
  vec3 p=vec3(dir.x*range*u,y,dir.y*range*u);
  p.y+=.038*sin(f*1.72)*u;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  vec3 tangent=mat3(modelViewMatrix)*vec3(dir.x*range,1.6-5.*u,dir.y*range);
  float width=mix(.078,.021,u)*(.85+.15*cos(f*2.)+.16*sin(f*4.));
  mv.xy+=normalize(vec2(-tangent.y,tangent.x)+.0001)*width*uv.y;
  v=vec3(uv.y,f,smoothstep(0.,.07,age-u*.65)*(1.-smoothstep(.0,.18,tail-u*.65)));
  gl_Position=projectionMatrix*mv;
 }`;
const jetFragment=`
 varying vec3 v;
 void main(){
  float edge=1.-smoothstep(.58,1.,abs(v.x));
  float glint=pow(max(0.,1.-abs(v.x-.28*sin(v.y))*.92),5.);
  vec3 col=mix(vec3(.068,.16,.19),vec3(.45,.66,.7),glint*.76+.16);
  gl_FragColor=vec4(col,edge*v.z*(.40+.13*sin(v.y)+.10*sin(4.*v.y)));
  #include <colorspace_fragment>
 }`;
const filmVertex=`
 varying vec2 delta;
 void main(){delta=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const filmFragment=`
 uniform float time,age,tail,detail,radius;
 varying vec2 delta;
 void main(){
  float d=length(delta);
  vec2 p=delta;
  float noise=sin(9.*p.x+time)*sin(7.*p.y-time)+.44*sin(15.*p.y+p.x*8.);
  float wet=1.-smoothstep(radius-.36,radius,d);
  float pulse=sin(d*16.-time*7.+noise*.75);
  float ripple=pow(.5+.5*pulse,7.)*detail;
  float wave=exp(-abs(d-radius*.975)*14.);
  float fade=smoothstep(0.,.12,age)*(1.-smoothstep(0.,.28,tail));
  float spreading=smoothstep(-.22,.02,age-d*.14);
  vec2 coord=abs(mod(p+vec2(4.),4.)-2.);
  float plate=1.-smoothstep(1.82,1.87,max(coord.x,coord.y));
  vec3 tint=mix(vec3(.032,.107,.135),vec3(.16,.36,.39),.32+.17*noise+.18*ripple);
  float alpha=wet*(.17+.11*spreading+.12*ripple*spreading)+wave*.46*step(tail,0.);
  gl_FragColor=vec4(tint+wave*vec3(.09,.16,.16),alpha*fade*plate);
  #include <colorspace_fragment>
 }`;
function waterMaterial(uniforms,vertexShader,fragmentShader){
 const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,side:T.DoubleSide,depthWrite:false});
 m.forceSinglePass=true;
 return m;
}
export function createCoolingWater(root){
 const stream=jets(),film=new T.CircleGeometry(COOLING.radius+.12,64).rotateX(-Math.PI/2);
 const detail={value:1},time={value:0},radius={value:COOLING.radius};
 const emitters=BOILER_VALVES.map(({x,z},i)=>{
  const uniforms={time,detail,radius,age:{value:0},tail:{value:0}};
  const group=new T.Group();group.position.set(x,0,z);group.name='冷却区 '+i;
  group.userData.cameraOcclusion=false;group.visible=false;root.add(group);
  const flow=new T.Mesh(stream,waterMaterial(uniforms,jetVertex,jetFragment));
  const puddle=new T.Mesh(film,waterMaterial(uniforms,filmVertex,filmFragment));
  puddle.position.y=.018;puddle.renderOrder=1;flow.renderOrder=2;
  group.add(flow,puddle);
  return {group,uniforms};
 });
 return {
  detail(high){detail.value=high?1:.35;},
  update(now,zones){
   time.value=now;
   let active=0;
   for(let i=0;i<emitters.length;i++){
    const {group,uniforms}=emitters[i],z=zones[i];
    group.visible=Boolean(z&&Number.isFinite(z.brokenAt)&&now>=z.brokenAt&&now<z.until+.84);
    if(!group.visible)continue;
    uniforms.age.value=now-z.brokenAt;uniforms.tail.value=now-z.until;
    active++;
   }
   return active;
  }
 };
}
