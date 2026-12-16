import * as T from 'three';

const turn=Math.PI*2;
const finish=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`;
// Reflect every second copy to avoid a vertical seam at the panorama edges.
const skyUV=`
 vec2 skyUV(vec3 ray){
   return vec2(.5+atan(ray.x,ray.z)*.477465,.35+asin(clamp(ray.y,-1.,1.))*1.15);
 }
`;

function mineralGeometry(){
 const points=[],uv=[],faces=[];
 function triangle(a,b,c,facet,coords=[[0,0],[1,0],[.5,1]]){
  for(const p of [a,b,c])points.push(...p);
  for(const t of coords)uv.push(...t);
  for(let i=0;i<3;i++)faces.push(...facet);
 }
 function geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('facet',new T.Float32BufferAttribute(faces,3));
  g.computeVertexNormals();return g;
 }
 return {triangle,geometry};
}

// Individual crystal faces share one buffer. The crescent is embedded in the
// broad inner face only, so the edge of that face cuts it off from side views.
function cavern(){
 const {triangle,geometry}=mineralGeometry();
 let seed=281;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function shard(angle,r,w,top,lean,moon=0){
  const s=Math.sin(angle),c=Math.cos(angle),base=-15;
  function point(x,y,z){
   x+=lean*(y-6);z+=r;
   return [x*c+z*s,y,z*c-x*s];
  }
  const ring=[[-.61,-.57],[.61,-.57],[1,-.17],[.76,.57],[-.4,.69],[-.94,.23]];
  const low=ring.map(([x,z])=>point(x*w*1.22,base,z*w));
  const high=ring.map(([x,z])=>point(x*w,top-(.12+rand()*.32)*w,z*w));
  const tip=point((rand()-.5)*w,top+w*.94,-w*.08);
  for(let k=0;k<6;k++){
   const j=(k+1)%6;
   const a=low[k],b=low[j],d=high[k],e=high[j];
   const face=[.13+rand()*.68,k===0?moon:0,angle];
   triangle(a,b,e,face,[[0,0],[1,0],[1,1]]);
   triangle(a,e,d,face,[[0,0],[1,1],[0,1]]);
   triangle(d,e,tip,[.35+rand()*.85,0,angle]);
  }
 }
 for(let i=0;i<36;i++){
  const a=(i+.5)*turn/36;
  const high=i%3===0&&Math.abs(Math.sin(a))>.3;
  shard(a,36+rand()*8,2+rand()*6,high?12+rand()*17:rand()*9-4,(rand()-.4)*1.25);
  shard(a,24+rand()*5,1+rand()*3,-6+rand()*6,(rand()-.5)*1.2);
 }
 for(const [angle,lean,sign] of [[.232,.39,1],[-.50,.26,-1],[1.72,-.46,-1],[-1.68,.37,1],[2.74,.43,1],[-2.57,-.23,-1]])
  shard(angle,32,7.4,21,lean,sign);
 return geometry();
}

function mirrors(sky,rock){
 return new T.ShaderMaterial({
  uniforms:{sky:{value:sky},rock:{value:rock}},side:T.DoubleSide,
  vertexShader:`
   attribute vec3 facet;
   varying vec3 face,p,n;
   varying vec2 st;
   void main(){
    p=position;face=facet;n=normal;st=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   uniform sampler2D sky,rock;
   varying vec3 face,p,n;
   varying vec2 st;
   ${skyUV}
   float hash(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
    v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
   }
   void main(){
    vec3 dir=normalize(p-cameraPosition);
    float grit=texture2D(rock,st*vec2(1.,2.6)).r;
    vec3 refl=texture2D(sky,skyUV(reflect(dir,n)+vec3(0.,grit*.15,0.))).rgb;
    float edge=min(min(st.x,1.-st.x),1.-st.y);
    float glint=(1.-smoothstep(.0,.004,edge))*smoothstep(.03,.23,grit);
    vec3 col=vec3(.012,.011,.022)+refl*(.18+grit*2.)*face.x;
    col+=vec3(.54,.55,.83)*face.x*(glint*.36+grit*grit*1.6);
    if(abs(face.y)>.5){
     vec2 q=vec2(dot(p.xz,vec2(cos(face.z),-sin(face.z))),p.y-5.8);
     q*=face.y>0.?1.18:1.05;
     float r=length(q);
     float cut=length(q-vec2(face.y*.58,.49));
     float moon=(1.-smoothstep(1.32,1.38,r))*smoothstep(1.25,1.31,cut);
     vec2 cells=q*6.;
     float star=smoothstep(.955,1.,hash(floor(cells)))*(1.-smoothstep(.02,.24,length(fract(cells)-.5)));
     col=mix(col,vec3(.014,.017,.046)+vec3(.8,.87,1.)*(star+moon*1.8+.14*exp(-r*.73)),.94);
     col+=glint*.08;
    }
    float haze=1.-smoothstep(-7.,3.4,p.y);
    gl_FragColor=vec4(mix(col,vec3(.14,.13,.19),.68*haze),1.);
    ${finish}
   }`
 });
}

function pillars(root){
 const {triangle,geometry}=mineralGeometry();
 for(const [x,z,r,h] of [[0,0,.42,4.79],[-.27,.1,.16,1.37],[.27,.15,.19,1.89],[.06,-.31,.16,.93]]){
  const round=(i,y,w)=>[x+w*Math.sin(i*turn/7),y,z+w*Math.cos(i*turn/7)];
  const tip=[x,h,z];
  for(let i=0;i<7;i++){
   const k=i+1,mid=j=>round(j,h*(.62+.1*Math.cos(j*turn/7*3)),r*.58);
   const a=round(i,-.3,r),b=round(k,-.3,r);
   triangle(a,b,mid(k),[0,0,0]);triangle(a,mid(k),mid(i),[0,0,0]);
   triangle(mid(i),mid(k),tip,[0,0,0]);
  }
 }
 const g=geometry(),colors=[];
 for(let i=0;i<g.attributes.position.count;i++){
  const y=g.attributes.position.getY(i),light=Math.pow(Math.max(0,y/4.79),22);
  const facet=Math.floor(i/9);
  const v=.022+.058*(Math.cos(facet*19.1)**6)+.012*((i/3|0)%3);

  colors.push(v+light*.46,v+light*.33,v*1.7+light*.8);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const spikes=new T.InstancedMesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.27,metalness:.24}),16);
 spikes.name='引雷柱 · 供电晶簇';
 spikes.userData.cameraHull=[new T.BoxGeometry(1.15,5.2,1.15).translate(0,2.5,0)];
 for(let i=0;i<16;i++){
  const a=i*turn/16;
  spikes.setMatrixAt(i,new T.Matrix4().makeRotationY(a).setPosition(17.78*Math.sin(a),0,17.78*Math.cos(a)));
 }
 root.add(spikes);
}

// Sample the environment at the perturbed reflection direction, without a
// second render of the battle or a screen-space reflection pass.
function dais(rock,sky){
 const floor=new T.MeshStandardMaterial({map:rock,color:0xa5a0a7,roughness:.42,metalness:.12,bumpMap:rock,bumpScale:.038});
 floor.onBeforeCompile=shader=>{
  shader.uniforms.caveSky={value:sky};
  shader.fragmentShader='uniform sampler2D caveSky;\n'+skyUV+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 viewRay=normalize(vViewPosition);
   vec3 reflected=inverseTransformDirection(reflect(-viewRay,normal),viewMatrix);
   vec3 gleam=texture2D(caveSky,skyUV(reflected)).rgb;
   float water=smoothstep(.015,.22,diffuseColor.r);
   float grazing=1.-max(0.,dot(viewRay,normal));
   float beam=exp(-pow(abs(reflected.x+.06)*4.,2.))*grazing*grazing;
   vec2 floorPoint=(vMapUv-vec2(1.5))*12.1667;
   float radial=length(floorPoint);
   if(radial>15.){
    float angle=atan(floorPoint.y,floorPoint.x);
    float offset=mod(angle+.19635,.3927)-.19635;
    float d=length(vec2(offset*16.,radial-17.69));
    outgoingLight*=.31+.69*smoothstep(.1,1.12,d);
   }
   outgoingLight+=vec3(.74,.81,1.)*beam*(.062+.61*water);
   outgoingLight+=gleam*(.02+.16*grazing*grazing)*(.27+water);
   #include <opaque_fragment>
  `);
 };
 const g=new T.CircleGeometry(18.25,160).rotateX(-Math.PI/2);
 const deck=new T.Mesh(g,floor);
 deck.receiveShadow=true;
 return deck;
}

// The scattering sits behind the combatants. It attenuates to zero near
// the rim and uses the same aperture as the reflection on the floor.
function moonlight(){
 const light=new T.Mesh(new T.CylinderGeometry(14.6,14.6,22,64,1,true),new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,
  vertexShader:`
   varying vec3 p;
   void main(){
    p=position+vec3(0.,11.,0.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 p;
   void main(){
    float u=(p.x+1.6-p.y*.2)/max(3.,21.-p.y);
    float spread=exp(-u*u*10.);
    float flutes=.77+.10*cos(86.*u)+.08*sin(203.*u)+.05*cos(430.*u);
    float power=spread*flutes*smoothstep(0.,1.,p.y)*(1.-smoothstep(14.,22.,p.y));
    gl_FragColor=vec4(.70,.78,1.,power*(.12+.26*smoothstep(1.,12.,p.y)));
    ${finish}
   }`
 }));
 light.position.y=11;
 return light;
}

export function createInductionRim(root){
 const group=new T.Group(),loads=[];
 group.name='镜晶天窟';group.userData.cameraOcclusion=false;root.add(group);
 function texture(name){
  if(typeof document==='undefined')return null;
  let map;
  loads.push(new Promise((resolve,reject)=>{
   map=new T.TextureLoader().load('./textures/mooncave/'+name+'.webp',resolve,undefined,reject);
  }));
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=T.MirroredRepeatWrapping;
  if(name==='floor'){
   map.wrapT=T.MirroredRepeatWrapping;
   map.repeat.set(3,3);map.anisotropy=4;
  }
  return map;
 }
 const sky=texture('sky'),rock=texture('floor');
 const vault=new T.Mesh(new T.SphereGeometry(80,48,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{sky:{value:sky}},
  vertexShader:`
   varying vec3 ray;
   void main(){
    ray=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
   }`,
  fragmentShader:`
   uniform sampler2D sky;varying vec3 ray;
   ${skyUV}
   void main(){
    vec3 d=normalize(ray);
    vec3 rgb=texture2D(sky,skyUV(d)).rgb;
    gl_FragColor=vec4(mix(rgb,vec3(.14,.14,.22),smoothstep(.4,.85,abs(d.y))),1.);
    ${finish}
   }`
 }));
 vault.renderOrder=-5;vault.frustumCulled=false;
 group.add(moonlight(),vault,new T.Mesh(cavern(),mirrors(sky,rock)),dais(rock,sky));
 const cliff=new T.CylinderGeometry(18.25,15,18,160,5,true);
 const pos=cliff.attributes.position;
 for(let i=0;i<pos.count;i++){
  const factor=1+Math.min(1,(9-pos.getY(i))*.4)*.086*Math.cos((i%161)*24.4);
  pos.setXYZ(i,pos.getX(i)*factor,pos.getY(i)-9,pos.getZ(i)*factor);
 }
 cliff.computeVertexNormals();
 group.add(new T.Mesh(cliff,new T.MeshStandardMaterial({map:rock,color:0x575169,flatShading:true})));
 pillars(root);
 const motes=new T.BufferGeometry(),dust=[];
 for(let i=0;i<300;i++)dust.push(Math.cos(i*23.33)*7,(i*.821)%15,Math.sin(i*12.8)*7);
 motes.setAttribute('position',new T.Float32BufferAttribute(dust,3));
 const flecks=new T.Points(motes,new T.PointsMaterial({color:0xe6e1ff,transparent:true,opacity:.42,size:.027,depthWrite:false}));
 group.add(flecks);
 return {ready:Promise.all(loads),update(time,charge){
  flecks.rotation.y=time*.025;flecks.position.y=.34*Math.sin(time*.48);
  flecks.material.opacity=.42+.15*charge;
 }};
}
