import * as T from 'three';
import {BOILER_VALVES,COOLING} from './cooling.js';

import {createFluid} from './boiler-fluid.js';
const readField=`
 uniform sampler2D pool,bed;
 uniform float live,elapsed,inspect;
 vec3 diagnostic(vec2 p,vec4 s){
  float solid=texture2D(bed,p/24.+.5).r;
  vec3 color=mix(vec3(.025,.06,.12),vec3(.04,.72,.96),smoothstep(.0,.036,s.r));
  if(solid>.25)color.g+=.15;
  if(solid>.8)return vec3(.7,.19,.05);
  vec2 q=fract(p*1.333)-.5;
  vec2 f=texture2D(pool,(floor(p*1.333)+.5)/32.+.5).gb;
  float speed=length(f);
  if(speed>.00007){
   vec2 d=f/speed;
   float x=dot(q,d),y=abs(dot(q,vec2(-d.y,d.x)));
   if((abs(x)<.25&&y<.034)||(x>.04&&x<.31&&y<(.31-x)*.57))return vec3(1.,.88,.32);
  }
  return color;
 }
`;
export function wetSteel(map,uniforms,sky){
 const mat=new T.MeshPhongMaterial({map,vertexColors:true,shininess:19});
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms,{steelSky:{value:sky}});
  shader.fragmentShader=readField+`
   uniform vec4 wetZones[4],burner;
   uniform vec2 fireDir;
   uniform float wetCount,wetRadius,detail;
   uniform sampler2D steelSky;
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 pos=vMapUv*4.,st=pos/24.+.5;
   vec4 layer=vec4(0.);
   vec2 slope=vec2(0.),uvSteel=vMapUv;
   vec3 eye=normalize(cameraPosition-vec3(pos.x,0.,pos.y)),waterNormal=vec3(0.,1.,0.);
   float sheen=0.,fringe=0.,coverage=0.;
   if(wetCount>0.)for(int i=0;i<4;i++){
    vec4 zone=wetZones[i];
    if(zone.w==0.)continue;
    float r=length(pos-zone.xy);
    coverage=max(coverage,zone.w*(1.-smoothstep(wetRadius-.25,wetRadius,r)));
    fringe=max(fringe,zone.w*(1.-smoothstep(.0,.064,abs(r-wetRadius+.085))));
   }
   if(live>0.){
    layer=texture2D(pool,st)*live;
    sheen=smoothstep(.0004,.012,layer.r);
    if(sheen>0.){
     vec2 d=vec2(.0078125,0.);
     slope=(vec2(texture2D(pool,st+d.xy).r,texture2D(pool,st+d.yx).r)*live-layer.rr)*4.;
     if(detail>.5){
      vec2 wave=pos*vec2(13.,18.)-elapsed*vec2(4.,3.)-layer.gb*130.;
      slope+=.037*sin(wave+sin(wave.yx*.46+elapsed));
      waterNormal=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 ray=refract(-eye,waterNormal,.75);
      uvSteel+=ray.xz*(min(layer.r,.085)/max(.2,-ray.y))*.25;
     }
    }
   }
   vec2 heat=pos-burner.xy;
   float reach=dot(heat,fireDir);
   float glow=burner.z*max(0.,1.-abs(length(heat)-1.7)*1.22);
   if(burner.w>.0&&reach>0.&&reach<7.){
    float lateral=abs(dot(heat,vec2(fireDir.y,-fireDir.x)));
    glow+=burner.w*(1.-smoothstep(0.,.5+.46*reach,lateral))*(1.-coverage)*(1.-smoothstep(5.6,7.,reach));
   }
   if(glow>0.)uvSteel+=glow*.0025*sin(19.*pos.yx+elapsed*13.);
   diffuseColor*=textureGrad(map,uvSteel,dFdx(vMapUv),dFdy(vMapUv));
   vec2 tile=fract(vMapUv);
   float rim=min(min(tile.x,tile.y),min(1.-tile.x,1.-tile.y));
   diffuseColor.rgb*=.66+.34*smoothstep(.035,.09,rim);
   diffuseColor.rgb*=1.-.22*coverage-.28*sheen;
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=normalize(normal-(mat3(viewMatrix)*vec3(slope.x,0.,slope.y))*sheen);
  `).replace('#include <opaque_fragment>',`
   outgoingLight+=vec3(.009,.026,.033)*coverage+vec3(.026,.068,.076)*fringe;
   if(sheen>0.){
    vec3 n=waterNormal;
    vec3 rd=reflect(-eye,n);
    float fr=.036+.44*pow(1.-clamp(dot(n,eye),0.,1.),5.);
    vec3 env=textureLod(steelSky,vec2(atan(rd.z,rd.x+1.e-6)*.4775,clamp(.35+rd.y*.62,.03,.97)),1.).rgb;
    outgoingLight=mix(outgoingLight,env*vec3(.55,.68,.73),fr*sheen);
    float foam=textureLod(map,pos*.56+elapsed*.06,1.5).r;
    float bubbles=smoothstep(.19,.54,foam+.12*sin(pos.x*72.+elapsed*15.)*cos(pos.y*55.));
    outgoingLight+=sheen*vec3(.085,.14,.16)*layer.a*layer.a*(.13+bubbles);
   }
   outgoingLight+=vec3(.55,.113,.016)*glow*glow;
   if(inspect>.5&&live>.5)outgoingLight=diagnostic(pos,layer);
   #include <opaque_fragment>
  `);
 };
 return mat;
}

export function drainWater(uniforms){
 const surface=new T.Mesh(new T.CircleGeometry(11.45,96).rotateX(-Math.PI/2),
  new T.ShaderMaterial({uniforms,
   vertexShader:`
    varying vec2 p;
    void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:readField+`
    varying vec2 p;
    void main(){
     vec3 c=vec3(.009,.015,.019);
     if(live>0.){
      vec4 s=texture2D(pool,p/24.+.5)*live;
      float ripple=.72+.25*sin(length(p)*18.-elapsed*9.+s.r*65.);
      c+=vec3(.035,.088,.101)*ripple*smoothstep(.0,.012,s.r)+s.a*.11;
      if(inspect>.5)c=diagnostic(p,s);
     }
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }`
  }));
 surface.position.y=-.18;surface.renderOrder=2;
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
 varying vec2 spray;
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
  float pulse=.75+.25*sin(phase*29.+seed)+.18*cos(phase*56.+2.*seed);
  float thickness=mix(.056,.013,t)*pulse;
  center+=side*t*.031*sin(phase*23.+seed);
  spray=vec2(phase*48.+seed*7.,dot(n,normalize(cameraPosition-(modelMatrix*vec4(center,1.)).xyz)));
  vec3 p=center+thickness*n;
  float visible=smoothstep(0.,.09,phase)*(1.-smoothstep(.0,.08,tail-t*.77));
  flow=vec3(t,n.y,visible);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const streamFS=`
 varying vec3 flow;
 varying vec2 spray;
 void main(){
  float light=smoothstep(-.6,1.,flow.y);
  vec3 col=mix(vec3(.035,.114,.148),vec3(.36,.56,.60),light);
  float glint=smoothstep(.6,1.,sin(spray.x*2.7)*cos(spray.x*.69+flow.y*3.));
  float fresnel=pow(1.-abs(spray.y),2.);
  float breakup=mix(1.,smoothstep(-.59,.15,sin(spray.x)+.61*cos(spray.x*2.6)),smoothstep(.3,.95,flow.x));
  gl_FragColor=vec4(col*.72+glint*.33+fresnel*.25,flow.z*breakup*(.39+.28*fresnel+.16*glint));
  #include <colorspace_fragment>
 }`;
function drops(){
 const coords=[];
 for(let j=0;j<416;j++)coords.push(j%13*2.39996323,.32+.64*((7*j+5)%13)/12,(j*.618034)%1);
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
  bool mist=position.z>.48;
  float phase=age-.77-t/2.8;
  float a=seed+.082*sin(phase*3.+seed*6.)+.13*t*sin(position.z*97.);
  float r=.096+position.y*(wetRadius-.1)*(.94+.06*cos(phase*4.+seed));
  r+=t*.32*sin(position.z*107.);
  vec3 hit=vec3(cos(a)*r,.02+(.35+.72*position.z)*t*(1.-t),sin(a)*r);
  if(mist){
   // Break off fine drops with the same launch time as the parent jet.
   float life=age-t*.77;
   float s=seed+.082*sin(life*3.+seed*6.)+.044*sin(position.z*399.)*t;
   float span=position.y*(wetRadius-.1)*(.94+.06*cos(life*4.+seed));
   float y=(.86+(2.9+position.y*.67+.36*sin(life*5.+seed))*t)*(1.-t);
   hit=vec3(cos(s)*(.096+span*t),y+.13*t*sin(position.z*243.),sin(s)*(.096+span*t));
   phase=life;
  }
  vec4 v=modelViewMatrix*vec4(hit,1.);
  opacity=step(0.,phase)*step(tail,mist?t*.77:.77)*step(position.z,detail)*(.72-.36*t);
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp((mist?18.:25.)/max(.1,-v.z),1.,5.);
 }`;
const dropFS=`
 varying float opacity;
 void main(){
  float falloff=1.-smoothstep(.14,.5,length(gl_PointCoord-.5));
  gl_FragColor=vec4(.32,.48,.54,opacity*falloff);
  #include <colorspace_fragment>
 }`;
// Ballistic splash droplets sample the current depth in the vertex stage.
// The GPU can reject a dry footstep without synchronizing with the CPU.
function createFootSpray(root,uniforms){
 const g=new T.BufferGeometry();
 const attr=new Float32Array(6*40*3);
 for(let i=0;i<240;i++){
  attr[3*i]=Math.floor(i/40);attr[3*i+1]=i*2.39996;attr[3*i+2]=(i*.413)%1;
 }
 g.setAttribute('position',new T.BufferAttribute(attr,3));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,
  vertexShader:`
   uniform vec4 impacts[6];
   uniform float elapsed;
   uniform sampler2D pool;
   varying float fade;
   void main(){
    vec4 hit=impacts[int(position.x)];
    float age=elapsed-hit.z;
    float h=texture2D(pool,hit.xy/24.+.5).r;
    float v=hit.w*(1.2+position.z*2.);
    float y=age*(v-4.905*age);
    if(y<0.||age<0.||h<.0006){
     gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;fade=0.;return;
    }
    vec2 xz=hit.xy+vec2(cos(position.y),sin(position.y))*(.135+age*(1.5-position.z)*hit.w*2.1);
    vec4 p=modelViewMatrix*vec4(xz.x,y+.025,xz.y,1.);
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp((11.+hit.w*14.)/max(.1,-p.z),1.,6.);
    fade=smoothstep(.0006,.006,h)*.82;
   }`,
  fragmentShader:`
   varying float fade;
   void main(){
    gl_FragColor=vec4(.63,.82,.88,fade*(1.-smoothstep(.12,.5,length(gl_PointCoord-.5))));
   }`});
 const splash=new T.Points(g,m);splash.frustumCulled=false;splash.visible=false;
 splash.name='foot-spray';splash.renderOrder=3;splash.userData.cameraOcclusion=false;
 root.add(splash);return splash;
}
export function createCoolingWater(root){
 const stream=jets(),spray=drops();
 const detail={value:1},wetRadius={value:COOLING.radius};
 const fields=BOILER_VALVES.map(({x,z})=>new T.Vector4(x,z,0,0));
 const fluid=createFluid();
 const uniforms={...fluid.uniforms,wetZones:{value:fields},wetCount:{value:0},wetRadius,detail,
  burner:{value:new T.Vector4(0,0,0,0)},fireDir:{value:new T.Vector2()}};
 const splash=createFootSpray(root,uniforms);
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
 return {uniforms,fluid,
  detail(high){detail.value=high?1:.35;},
  update(now,zones,p,e){
   fluid.advance(now,zones,p,e);
   splash.visible=uniforms.live.value>0&&uniforms.impacts.value.some(hit=>now-hit.z<.79);
   const shooting=e?.state==='windup'&&e.move?.kind==='channel'&&e.elapsed>=e.telegraph;
   const pulse=.91+.09*Math.sin(now*17);
   uniforms.burner.value.set(e?.x??0,e?.z??0,e?.activeAura?pulse:0,shooting?pulse:0);
   if(e)uniforms.fireDir.value.set(Math.sin(e.heading),Math.cos(e.heading));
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
