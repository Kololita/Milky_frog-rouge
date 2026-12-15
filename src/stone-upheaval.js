import * as T from 'three';
import {stoneTerraceScale,STONE_TERRACE_RADIUS} from './stone-terrace.js';

// Irregular concentric fractures, baked once. Each slab follows its own ballistic arc.
export function createUpheaval(group,map){
 const pos=[],uv=[],motion=[],colors=[];
 const point=(ring,i)=>{
  const a=i*Math.PI/10+.085*Math.sin(i*7.21+ring*3.2)+ring*.077;
  const r=ring===4?1:ring===0?.028:ring*.245+.051*Math.sin(i*11.19+ring*25.6);
  return [r*Math.sin(a),r*Math.cos(a)];
 };
 for(let k=0;k<4;k++)for(let i=0;i<20;i++){
  const j=(i+1)%20;
  const corners=[point(k,i),point(k+1,i),point(k+1,j),point(k,j)];
  const cx=corners.reduce((v,p)=>v+p[0]/4,0),cz=corners.reduce((v,p)=>v+p[1]/4,0);
  const seed=Math.sin(k*78+i*34.56),radius=Math.hypot(cx,cz);
  function vertex(index,level){
   const [x,z]=corners[index];
   pos.push(x*.94+.06*cx,level,z*.94+.06*cz);
   uv.push(x*.74+.5+level*.39,z*.74+.5+level*.73);
   motion.push(cx,cz,radius,seed);
   const v=(level<0?.28:.88)+seed*.095;colors.push(v,v*.97,v*.93);
  }
  for(const index of [0,1,2,0,2,3])vertex(index,0);
  for(let a=0;a<4;a++){
   const b=(a+1)%4;
   vertex(a,0);vertex(b,0);vertex(a,-.24);
   vertex(a,-.24);vertex(b,0);vertex(b,-.24);
  }
 }
 const geo=new T.BufferGeometry();
 for(const [name,data,size] of [['position',pos,3],['color',colors,3],['uv',uv,2],['slab',motion,4]])geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
 geo.computeVertexNormals();
 const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.87,side:T.DoubleSide,flatShading:true});
 const age={value:-1};
 material.onBeforeCompile=shader=>{
  shader.uniforms.age=age;
  shader.vertexShader='attribute vec4 slab;uniform float age;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   vec3 transformed=position;
   float t=clamp((age-.21*slab.z-.032*slab.w)/(.54+.11*slab.w),0.,1.);
   float arc=4.*t*(1.-t);
   float tilt=dot(position.xz-slab.xy,normalize(slab.xy));
   transformed.y+=arc*(.93-.58*slab.z+.14*slab.w+tilt*1.18)-.019;
   transformed.xz+=normalize(slab.xy)*arc*.038;
  `);
 };
 const mesh=new T.Mesh(geo,material);
 mesh.visible=false;mesh.userData.cameraOcclusion=false;group.add(mesh);
 let start=Infinity;
 return {
  trigger({x,z,radius,at}){
   start=at;mesh.position.set(x,0,z);mesh.scale.set(radius,1,radius);
   const attr=geo.attributes.slab,positions=geo.attributes.position;
   for(let i=0;i<attr.count;i+=30){
    const px=x+radius*attr.getX(i),pz=z+radius*attr.getY(i);
    const out=Math.hypot(px,pz)>STONE_TERRACE_RADIUS*stoneTerraceScale(Math.atan2(pz,px));
    for(let n=0;n<30;n++)positions.setY(i+n,(out?-2:0)+(n<6||[0,1,4].includes((n-6)%6)?0:-.24));
   }
   positions.needsUpdate=true;
  },
  clear(){start=Infinity;mesh.visible=false;},
  update(time){age.value=time-start;mesh.visible=age.value>=0&&age.value<.92;}
 };
}
