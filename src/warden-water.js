import * as T from 'three';
import {BOILER_VALVES,COOLING} from './cooling.js';

// Wetness lives in the steel shader. No reflected scene, transparent disks,
// refraction buffer or per-emitter layering of highlights.
export function wetSteel(map,uniforms){
 const mat=new T.MeshPhongMaterial({map,vertexColors:true,shininess:19});
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=`
   uniform vec4 wetZones[4];
   uniform float wetCount,wetRadius;
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 tile=fract(vMapUv);
   float rim=min(min(tile.x,tile.y),min(1.-tile.x,1.-tile.y));
   diffuseColor.rgb*=.66+.34*smoothstep(.035,.09,rim);
   if(wetCount>0.){
    vec2 p=vMapUv*4.;
    float mask=0.,rings=0.,edge=0.;
    for(int i=0;i<4;i++){
     vec4 z=wetZones[i];
     if(z.w<=0.)continue;
     float r=length(p-z.xy);
     if(r>wetRadius+.04)continue;
     float wet=(1.-smoothstep(wetRadius-.18,wetRadius,r))*z.w;
     float phase=r*13.-z.z*10.+2.*diffuseColor.r;
     float wave=.5+.5*cos(phase+.74*sin(phase*.62));
     mask=max(mask,wet);
     rings=max(rings,wet*wave*wave*smoothstep(0.,.6,z.z));
     edge=max(edge,z.w*(1.-smoothstep(.0,.08,abs(r-wetRadius+.08))));
    }
    diffuseColor.rgb*=1.-.32*mask;
    diffuseColor.rgb+=vec3(.019,.058,.075)*mask+vec3(.012,.033,.039)*(rings+edge*2.);
   }
  `);
 };
 return mat;
}

// This surface sits below the plates. Opaque depth testing clips the flow
// into the gutters and the outer drain, without a screen-space mask.
export function drainWater({wetZones,wetCount,wetRadius}){
 const surface=new T.Mesh(new T.CircleGeometry(11.45,96).rotateX(-Math.PI/2),
  new T.ShaderMaterial({uniforms:{wetZones,wetCount,wetRadius},
   vertexShader:`
    varying vec2 p;
    void main(){
     p=position.xz;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    uniform vec4 wetZones[4];
    uniform float wetCount,wetRadius;
    varying vec2 p;
    void main(){
     float flow=0.;
     if(wetCount>0.)for(int i=0;i<4;i++){
      vec4 zone=wetZones[i];
      if(zone.w<=0.)continue;
      float d=length(zone.xy-p);
      float front=smoothstep(.0,.45,zone.z-.13*d);
      float track=1.-smoothstep(wetRadius-.35,wetRadius+3.,d);
      float ripple=.72+.16*sin(13.*d-9.*zone.z)+.12*sin(31.*d-12.*zone.z);
      flow=max(flow,front*track*zone.w*ripple);
     }
     gl_FragColor=vec4(vec3(.009,.015,.019)+flow*vec3(.021,.065,.087),1.);
     #include <colorspace_fragment>
    }`
  }));
 surface.position.y=-.18;surface.renderOrder=1;
 return surface;
}

// A fixed topology carries normalized flight time, azimuth, range and
// cross-section angle. The vertex shader evaluates a moving ballistic path.
function jets(){
 const pos=[],indices=[],sides=6,steps=20;
 for(let j=0;j<13;j++){
  const angle=j*2.39996323,range=.32+.64*((7*j+5)%13)/12;
  const first=pos.length/3;
  for(let k=0;k<=steps;k++)for(let s=0;s<sides;s++){
   pos.push(k/steps,angle,range+s*2);
   if(k===steps)continue;
   const a=first+k*sides+s,b=first+k*sides+(s+1)%sides;
   indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(indices);
 g.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),COOLING.radius+.5);
 return g;
}
const streamVS=`
 uniform float age,tail,wetRadius;
 varying vec3 flow;
 void main(){
  float t=position.x, seed=position.y;
  float range=mod(position.z,2.);
  float theta=floor(position.z*.5)*1.04719755;
  float phase=age-t*.77;
  float a=seed+.082*sin(phase*3.+seed*6.);
  vec3 dir=vec3(cos(a),0.,sin(a));
  float span=range*(wetRadius-.1)*(.94+.06*cos(phase*4.+seed));
  float h=2.9+range*.67+.36*sin(phase*5.+seed);
  float y=(.86+h*t)*(1.-t);
  vec3 center=dir*(.096+span*t)+vec3(0.,y,0.);
  vec3 tangent=normalize(span*dir+vec3(0.,h-.86-2.*h*t,0.));
  vec3 side=vec3(-dir.z,0.,dir.x);
  vec3 n=side*cos(theta)+cross(side,tangent)*sin(theta);
  float pulse=.78+.22*sin(phase*29.+seed);
  float thickness=mix(.046,.011,t)*pulse;
  vec3 p=center+thickness*n;
  float visible=smoothstep(0.,.09,phase)*(1.-smoothstep(.0,.08,tail-t*.77));
  flow=vec3(t,n.y,visible);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const streamFS=`
 varying vec3 flow;
 void main(){
  float light=smoothstep(-.6,1.,flow.y);
  vec3 col=mix(vec3(.035,.114,.148),vec3(.36,.56,.60),light);
  gl_FragColor=vec4(col,flow.z*(.46+.16*light)*(1.-.5*flow.x));
  #include <colorspace_fragment>
 }`;
function drops(){
 const coords=[];
 for(let j=0;j<156;j++)coords.push(j%13*2.39996323,.32+.64*((7*j+5)%13)/12,(j*.618034)%1);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
 g.boundingSphere=new T.Sphere(new T.Vector3(),COOLING.radius+.5);
 return g;
}
const dropVS=`
 uniform float age,tail,wetRadius,detail;
 varying float opacity;
 void main(){
  float seed=position.x, t=fract(age*2.8+position.z);
  float phase=age-.77-t/2.8;
  float a=seed+.082*sin(phase*3.+seed*6.)+.13*t*sin(position.z*97.);
  float r=.096+position.y*(wetRadius-.1)*(.94+.06*cos(phase*4.+seed));
  r+=t*.32*sin(position.z*107.);
  vec3 hit=vec3(cos(a)*r,.02+(.35+.72*position.z)*t*(1.-t),sin(a)*r);
  vec4 v=modelViewMatrix*vec4(hit,1.);
  opacity=step(0.,phase)*step(tail,.77)*step(position.z,detail)*(.72-.36*t);
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp(16./max(.1,-v.z),1.,5.);
 }`;
const dropFS=`
 varying float opacity;
 void main(){
  float falloff=1.-smoothstep(.14,.5,length(gl_PointCoord-.5));
  gl_FragColor=vec4(.32,.48,.54,opacity*falloff);
  #include <colorspace_fragment>
 }`;
export function createCoolingWater(root){
 const stream=jets(),spray=drops();
 const detail={value:1},wetRadius={value:COOLING.radius};
 const fields=BOILER_VALVES.map(({x,z})=>new T.Vector4(x,z,0,0));
 const uniforms={wetZones:{value:fields},wetCount:{value:0},wetRadius};
 const emitters=BOILER_VALVES.map(({x,z},i)=>{
  const age={value:0},tail={value:0};
  const group=new T.Group();group.position.set(x,0,z);group.name='冷却区 '+i;
  group.userData.cameraOcclusion=false;group.visible=false;root.add(group);
  function material(vertexShader,fragmentShader){
   return new T.ShaderMaterial({uniforms:{age,tail,wetRadius,detail},vertexShader,fragmentShader,
    transparent:true,depthWrite:false});
  }
  const flow=new T.Mesh(stream,material(streamVS,streamFS));
  const flecks=new T.Points(spray,material(dropVS,dropFS));
  flow.renderOrder=2;flecks.renderOrder=3;
  group.add(flow,flecks);
  return {group,age,tail};
 });
 return {uniforms,
  detail(high){detail.value=high?1:.35;},
  update(now,zones){
   let count=0;
   for(let i=0;i<emitters.length;i++){
    const {group,age,tail}=emitters[i],v=zones[i],field=fields[i];
    group.visible=Boolean(v&&Number.isFinite(v.brokenAt)&&now>=v.brokenAt&&now<v.until+.85);
    if(!group.visible){field.w=0;continue;}
    field.z=age.value=now-v.brokenAt;tail.value=now-v.until;
    field.w=tail.value<0?Math.min(1,.5+age.value*2.5)*T.MathUtils.clamp(-tail.value*6,.5,1):0;
    count++;
   }
   uniforms.wetCount.value=count;
   return count;
  }
 };
}
