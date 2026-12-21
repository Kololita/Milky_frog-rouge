import {createFootWater} from './reed-foot-water.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {addWetland,bankDistance,streamCenter,streamWidth} from './reed-wetland.js';
import * as THREE from 'three';

const FIELD_RADIUS=16.5;

export function reedFieldRadius(angle){
 return FIELD_RADIUS*(1+.13*Math.cos(2*angle-.7)+.067*Math.sin(3*angle+.35)+.031*Math.cos(5*angle));
}

export function createReedField(scene){
 const field=new THREE.Group();
 field.name='芦苇地';
 field.visible=false;
 scene.add(field);
 const clock={value:0};
 const footsteps=createFootWater(field,clock,bankDistance);
 const meadow=addWetland(field,clock,footsteps.impacts,footsteps.ripples);

 // The foothills begin at the same contour used by the movement boundary.
 const mountain=new THREE.BufferGeometry();
 const positions=[],rockColors=[],indices=[],ridgeUV=[];
 const rings=[0,2.4,6.8,11.4,20];
 const segments=112;
 const soil=new THREE.Color('#67634c'),rock=new THREE.Color('#777b70'),shade=new THREE.Color('#414b44');
 for(let j=0;j<rings.length;j++)for(let i=0;i<segments;i++){
  const a=i/segments*Math.PI*2;
  const ridge=.52+.26*Math.sin(3*a+.6)+.15*Math.sin(9*a+.7)+.07*Math.sin(19*a);
  const radius=reedFieldRadius(a)+rings[j]+(j?Math.sin(17*a+j)*.65:0);
  const height=[.02,.34+ridge*.55,.7+ridge*2.5,1.1+ridge*3.3,.4+ridge][j];
  const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
  const floodplain=THREE.MathUtils.smoothstep(bankDistance(x,z),.4,5.5);
  positions.push(x,-.25+(height+.25)*floodplain,z);
  ridgeUV.push(Math.cos(a)*radius*.24,Math.sin(a)*radius*.24);
  const color=soil.clone().lerp(rock,Math.min(1,height/4)).lerp(shade,.22*(.5+.5*Math.sin(i*2.1+j)));
  rockColors.push(color.r,color.g,color.b);
  if(j<rings.length-1){
   const here=j*segments+i,next=j*segments+(i+1)%segments;
   indices.push(here,next,here+segments,next,next+segments,here+segments);
  }
 }
 mountain.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 mountain.setAttribute('color',new THREE.Float32BufferAttribute(rockColors,3));
 mountain.setAttribute('uv',new THREE.Float32BufferAttribute(ridgeUV,2));
 mountain.setIndex(indices);
 mountain.computeVertexNormals();
 const ridgeMesh=new THREE.Mesh(mountain,new THREE.MeshStandardMaterial({map:meadow,vertexColors:true,roughness:1,side:THREE.DoubleSide}));
 ridgeMesh.userData.cameraOcclusion=false;
 field.add(ridgeMesh);

 let seed=29483;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const treeMap=new THREE.TextureLoader().load('./textures/reed-field/trees.webp');
 treeMap.colorSpace=THREE.SRGBColorSpace;
 treeMap.anisotropy=4;
 const treeMaterial=new THREE.MeshBasicMaterial({map:treeMap,alphaTest:.38,side:THREE.DoubleSide,vertexColors:true});
 const placement=new THREE.Object3D();
 const groundProbe=new THREE.Raycaster();
 groundProbe.ray.direction.set(0,-1,0);
 const treeCards=[];
 // Horizontal trunk centres within the birch, oak, maple and willow atlas tiles.
 const roots=[.483,.497,.457,.473];
 for(let i=0;i<320;i++){
  const a=random()*Math.PI*2,r=reedFieldRadius(a)+4+random()*13;
  const x=r*Math.cos(a),z=r*Math.sin(a);
  if(bankDistance(x,z)<1.5)continue;
  const species=Math.floor(random()*4),h=2.6+random()**1.5*4.6;
  const w=h*(.77+.24*random()),yaw=-a-Math.PI/2+(random()-.5)*.55;
  let low=Infinity,high=-Infinity;
  for(const side of [-1,0,1]){
   const offset=side*w*.11;
   groundProbe.ray.origin.set(x+Math.cos(yaw)*offset,16,z-Math.sin(yaw)*offset);
   const hit=groundProbe.intersectObject(ridgeMesh,false)[0];
   if(!hit){low=-Infinity;break;}
   low=Math.min(low,hit.point.y);high=Math.max(high,hit.point.y);
  }
  if(!Number.isFinite(low)||high-low>.65)continue;
  const card=new THREE.PlaneGeometry(w,h);
  card.translate((.5-roots[species])*w,h*.5,0);
  card.rotateY(yaw);card.translate(x,low-.14,z);
  const uv=card.attributes.uv,brightness=.74+random()*.24,colors=[];
  for(let k=0;k<uv.count;k++){
   const v=uv.getY(k),light=brightness*(v?1:.70);
   colors.push(light,light,light);
   uv.setXY(k,((species%2)+.003+.994*uv.getX(k))*.5,((species<2?1:0)+.003+.994*v)*.5);
  }
  card.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  treeCards.push(card);
 }
 const grove=new THREE.Mesh(mergeGeometries(treeCards),treeMaterial);
 grove.name='坡地秋林';grove.userData.cameraOcclusion=false;field.add(grove);
 const stoneShape=new THREE.IcosahedronGeometry(1,1);
 const stones=new THREE.InstancedMesh(stoneShape,new THREE.MeshStandardMaterial({map:meadow,color:'#b6b6a4',roughness:.63}),120);
 const wakeMaterial=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{time:clock},
  vertexShader:`varying vec2 p; varying float seed;
   void main(){p=position.xy;seed=instanceMatrix[3].x;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p; varying float seed; uniform float time;
   void main(){
    float downstream=p.y+.33;
    float crest=abs(p.x)-(.12+.28*downstream+.09*sin(7.*downstream+seed));
    float band=exp(-1600.*crest*crest);
    float fleck=.5+.5*sin(34.*downstream+sin(18.*p.x+seed)-4.*time);
    float alpha=band*fleck*smoothstep(-.1,.06,downstream)*(1.-smoothstep(.1,.78,downstream));
    gl_FragColor=vec4(.84,.88,.79,.54*alpha);
    #include <colorspace_fragment>
   }`
 });
 const wakes=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),wakeMaterial,stones.count);
 wakes.count=0;wakes.renderOrder=2;wakes.userData.cameraOcclusion=false;
 for(let i=0;i<stones.count;i++){
  const z=(random()-.5)*31;
  const x=streamCenter(z)+(random()<.5?-1:1)*streamWidth(z)*(.45+random()*.62);
  const radius=.05+.17*random()**2;
  placement.position.set(x,-.025,z);
  placement.rotation.set(random()*.32,random()*6.28,random()*.18);
  placement.scale.set(radius,radius*.46,radius*(.72+.6*random()));
  placement.updateMatrix();stones.setMatrixAt(i,placement.matrix);
  if(radius>.09 && bankDistance(x,z)<-.12){
   placement.position.set(x,.009,z+.75*radius);
   placement.rotation.set(-Math.PI/2,0,Math.PI);
   placement.scale.set(radius*3.6,radius*5,1);
   placement.updateMatrix();wakes.setMatrixAt(wakes.count++,placement.matrix);
  }
 }
 stones.receiveShadow=true;field.add(stones,wakes);
 // The main view retains curved blades. Reflections only need the silhouette.
 function crossed(segments){
  const card=new THREE.PlaneGeometry(1.12,1.65,1,segments).translate(.18,.825,0);
  return mergeGeometries([card,card.clone().rotateY(Math.PI*.5)]);
 }
 const reed=crossed(4),reflectionReed=crossed(1);
 const reflected=[];
 const blades=new THREE.TextureLoader().load('./textures/reed-field/susuki.webp');
 blades.colorSpace=THREE.SRGBColorSpace;
 blades.anisotropy=4;
 // Alpha-to-coverage requires MSAA. Keep distant plumes legible in split view.
 const split=!!globalThis.window?.couch;
 const material=new THREE.MeshStandardMaterial({map:blades,alphaTest:split ? .55:.45,alphaToCoverage:!split,color:split?0xb4ae9e:0xf2e9d6,side:THREE.DoubleSide,roughness:.87});
 const bodies=[new THREE.Vector4(),new THREE.Vector4()];
 const trails=[new THREE.Vector2(),new THREE.Vector2()];
 let lastContactTime=-Infinity;
 function trackContact(index,actor,radius,time){
  const body=bodies[index],trail=trails[index];
  if(!actor||!field.visible){body.w=0;return;}
  const {x,z,height=0}=actor,dt=time-lastContactTime;
  if(!body.w||dt<0||dt>.3||Math.hypot(x-body.x,z-body.y)>2)trail.set(x,z);
  else {
   const follow=1-Math.exp(-dt*7);
   trail.x+=(x-trail.x)*follow;
   trail.y+=(z-trail.y)*follow;
  }
  body.set(x,z,height,radius);
 }
 material.onBeforeCompile=shader=>{
  shader.uniforms.reedClock=clock;
  shader.uniforms.reedBodies={value:bodies};
  shader.uniforms.reedTrails={value:trails};
  shader.vertexShader='uniform float reedClock; uniform vec4 reedBodies[2]; uniform vec2 reedTrails[2];\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec2 anchor=instanceMatrix[3].xz;
   float gust=.11+.09*sin(anchor.x*.42+anchor.y*.19-reedClock*1.6)+.026*sin(anchor.y*1.7-reedClock*2.3);
   vec2 wind=vec2(.91,.41); transformed.xz+=position.y*position.y*gust*vec2(dot(normalize(instanceMatrix[0].xz),wind),dot(normalize(instanceMatrix[2].xz),wind));
   vec2 push=vec2(0.);
   float stalkHeight=1.65*length(instanceMatrix[1].xyz);
   for(int i=0;i<2;i++){
    vec4 body=reedBodies[i];
    if(body.w<=0.||any(greaterThan(abs(anchor-body.xy),vec2(body.w+2.))))continue;
    vec2 path=body.xy-reedTrails[i];
    float along=clamp(dot(anchor-reedTrails[i],path)/max(dot(path,path),.0001),0.,1.);
    vec2 away=anchor-(reedTrails[i]+along*path);
    if(dot(away,away)>=body.w*body.w)continue;
    float contact=(1.-smoothstep(.04,body.w,length(away)))*(1.-smoothstep(0.,stalkHeight,body.z));
    vec2 direction=away+path*.65;
    push+=contact*mix(.42,1.,along)*direction/max(length(direction),.07);
   }
   push/=max(1.,length(push));
   float bend=pow(clamp(position.y/1.65,0.,1.),1.7);
   transformed.xz+=bend*stalkHeight*.68*vec2(dot(instanceMatrix[0].xz,push)/dot(instanceMatrix[0].xz,instanceMatrix[0].xz),dot(instanceMatrix[2].xz,push)/dot(instanceMatrix[2].xz,instanceMatrix[2].xz));
   transformed.y-=bend*.38*dot(push,push);
  `);
 };
 // Submit only visible patches, using the same seeds and shared geometry.
 const patches=new Map(),patchSize=10;
 const pose=new THREE.Object3D(),tint=new THREE.Color();
 for(let i=0;i<950;i++){
  const a=random()*Math.PI*2;
  const interior=i<210;
  const outer=reedFieldRadius(a);
  const r=interior?7.3*Math.sqrt(random()):6.2+(outer+1.5-6.2)*random()**.78;
  const x=Math.cos(a)*r,z=Math.sin(a)*r;
  for(let j=0;j<(interior?3:5);j++){
   pose.position.set(x+(random()-.5)*1.1,-.06,z+(random()-.5)*1.1);
   if(bankDistance(pose.position.x,pose.position.z)<.12)continue;
   pose.rotation.y=random()*Math.PI*2;
   const size=interior?.11+random()*.14:.33+random()*.44;
   pose.scale.set(size*(.65+random()*.45),size,size);
   pose.updateMatrix();
   const key=Math.floor(pose.position.x/patchSize)+16*Math.floor(pose.position.z/patchSize);
   if(!patches.has(key))patches.set(key,[]);
   patches.get(key).push({matrix:pose.matrix.clone(),value:.68+random()*.32});
  }
 }
 for(const patch of patches.values()){
  const reeds=new THREE.InstancedMesh(reed,material,patch.length);
  reeds.name='reed-patch';
  patch.forEach(({matrix,value},i)=>{
   reeds.setMatrixAt(i,matrix);
   reeds.setColorAt(i,tint.setScalar(value));
  });
  // The default sphere grows incrementally in insertion order. Center it
  // on the patch instead and include each plant's maximum animated reach.
  reeds.computeBoundingBox();
  const sphere=new THREE.Sphere(reeds.boundingBox.getCenter(new THREE.Vector3()),0);
  const stalk=new THREE.Sphere();
  if(!reed.boundingSphere)reed.computeBoundingSphere();
  for(const {matrix} of patch){
   stalk.copy(reed.boundingSphere).applyMatrix4(matrix);
   // Wind, contact and vertical movement at unit scale are bounded by 1.92 m.
   sphere.radius=Math.max(sphere.radius,sphere.center.distanceTo(stalk.center)+stalk.radius+1.92*matrix.getMaxScaleOnAxis());
  }
  reeds.boundingSphere=sphere;
  reeds.matrixAutoUpdate=false;
  reeds.userData.cameraOcclusion=false;
  field.add(reeds);reflected.push(reeds);
 }
 const river=field.getObjectByName('清水浅溪');
 river.userData.reflectBlades=low=>{
  for(const patch of reflected)patch.geometry=low?reflectionReed:reed;
 };
 return {root:field,boundaryRadius:reedFieldRadius,update(time,hero,foe){
  if(field.visible)clock.value=time;
  trackContact(0,hero,.72,time);
  trackContact(1,foe,.9,time);
  lastContactTime=time;
  footsteps.update(time,hero,foe);
 }};
}
