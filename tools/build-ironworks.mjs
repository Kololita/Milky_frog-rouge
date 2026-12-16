// Compile authored fittings and the room shell into rigid, vertex-lit batches.
// Usage: node tools/build-ironworks.mjs  (Node 22+, no DOM, no WebGL).
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {readFile,writeFile} from 'node:fs/promises';
import {BOILER_VALVES,MOLTEN_POOL} from '../src/cooling.js';
const folder=new URL('../public/models/environment/',import.meta.url);
const pi=Math.PI;
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
};
const color={
 Bronze:0x9f6235,Iron:0x58514c,Machined:0x938a78,SafetyGold:0xcc902c,
 Recess:0x1a1f21,EnamelRed:0x9a2215,GaugePaper:0xf8e6bf,LampGlass:0xffe4a5,Firebrick:0x864530
};
const groups=new Map();
function batch(key,geometry,tint,transform,light){
 const g=geometry.clone();
 if(transform)g.applyMatrix4(transform);
 if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
 for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
 const pos=g.attributes.position,n=g.attributes.normal;
 const colors=new Float32Array(pos.count*3);
 if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.count*2),2));
 const c=new T.Color(tint),out=new T.Color();
 for(let i=0;i<pos.count;i++){
  out.copy(c);
  if(light)light(out,pos.getX(i),pos.getY(i),pos.getZ(i),n.getY(i));
  out.toArray(colors,i*3);
 }
 g.setAttribute('color',new T.BufferAttribute(colors,3));
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(g);
}
const tmp=new T.Object3D();
function place(x,y,z,ry=0,rx=0,rz=0){
 tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,rz,'YXZ');tmp.updateMatrix();return tmp.matrix;
}
// Positions are baked into the stationary batches. Interactables retain local space.
const loader=new GLTFLoader();
const templates=new Map();
for(const id of ['pendant','window','control','wall-lantern','feed','reservoir','valve']){
 const bytes=await readFile(new URL('foundry-'+id+'.glb',folder));
 const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 scene.updateMatrixWorld(true);templates.set(id,scene);
}
function fixture(id,key,transform,light=patina){
 const matrix=new T.Matrix4();
 templates.get(id).traverse(part=>{
  if(!part.isMesh)return;
  const label=part.material.name.replace('Foundry_','');
  const group=label==='LampGlass'?'Lenses':id==='valve'?part.name.split('_')[0]:key;
  if(color[label]===undefined)throw Error(label);
  batch(group,part.geometry,color[label],matrix.multiplyMatrices(transform,part.matrixWorld),light);
 });
}
function patina(c,x,y,z,ny){
 const granular=.5+.5*Math.sin(87*x+69*z)*Math.cos(53*y+13*x);
 c.multiplyScalar((.86+.2*granular)*(.8+.2*ny)*(.62+.38*T.MathUtils.smoothstep(y,.02,.55)));
}
function rimLight(c,x,y,z,ny){
 const a=Math.atan2(x,z),s=Math.sin(a*4);
 const hot=Math.exp(-.084*((x+7)**2+(z-3)**2)-.17*(y-1.5)**2);
 const window=Math.exp(-8*s*s-.34*(y-3.6)**2);
 const lantern=Math.exp(-16*Math.sin((a-pi/12)*4)**2-1.1*(y-3.1)**2);
 const ao=.55+.45*T.MathUtils.smoothstep(y,0,.68);
 const level=(1.48-.18*Math.abs(y-3.35)+.28*ny)*ao;
 c.r*=level+1.3*window+3.1*lantern+4*hot;
 c.g*=level+1.55*window+1.85*lantern+1.08*hot;
 c.b*=level+2*window+.58*lantern+.2*hot;
}
function floorLight(c,x,y,z,ny){
 let occlusion=1;
 for(const valve of BOILER_VALVES){
  const dx=x-valve.x,dz=z-valve.z;
  occlusion-=.67*Math.exp(-2.6*(dx*dx+dz*dz));
 }
 const d=Math.hypot(x+7,z-3);
 const glow=Math.exp(-1.4*Math.abs(d-2.7));
 const base=occlusion*(.65+.35*T.MathUtils.smoothstep(ny,0,1))*(1-.39*T.MathUtils.smoothstep(Math.hypot(x,z),9.3,11.4));
 c.r*=base+glow*.65;c.g*=base+glow*.13;c.b*=base;
}
const iron=0x575047,band=0x423f39,pipe=0x65301a,yellow=0x916124;
function frame(g,col,m){batch('Framework',g,col,m,rimLight);}
function bolt(x,y,z,a){
 frame(new T.CylinderGeometry(.05,.05,.035,6),0x77563f,place(x,y,z,a,pi/2));
}
const bay=pi/12,width=2*11.45*Math.tan(bay/2)+.025;
for(let i=0;i<24;i++){
 const a=i*bay,s=Math.sin(a),c=Math.cos(a);
 const at=(r,h,u=0)=>[s*r+c*u,h,c*r-s*u,a];
 function beam(r,h,u,w,t,d,tint){
  frame(new T.BoxGeometry(w,t,d,2,2,1),tint,place(...at(r,h,u)));
 }
 function plate(w,h,u,y){
  const g=new T.BoxGeometry(w,h,.35,8,10,1);
  const uv=g.attributes.uv;
  for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*w*.48+i*.43,uv.getY(j)*h*.48);
  batch('Wall',g,0xf5eee2,place(...at(11.45,y,u)),rimLight);
 }
 if(i%3===0){
  const hole=width*.38;
  plate(width,2.55,0,1.025);plate(width,1.6,0,5.9);
  for(const side of [-1,1])plate((width-hole)/2,2.8,side*(width+hole)/4,3.7);
  fixture('window','Framework',place(...at(11.27,3.7)),rimLight);
 }else plate(width,6.95,0,3.225);
 if(i%3===1)fixture('wall-lantern','Framework',place(...at(11.03,3.1)),rimLight);
 // Riveted I beams, skirt, service rail, return pipes and overhead trusses.
 const edge=width*.5-.048;
 beam(11.2,3.26,edge,.19,6.52,.07,band);
 beam(11.09,3.26,edge,.06,6.52,.19,iron);
 beam(10.99,3.26,edge,.13,6.52,.045,iron);
 for(let j=0;j<9;j++)bolt(...at(10.956,.33+.715*j,edge));
 beam(11.1,.12,0,width,.24,.2,band);
 beam(10.98,.55,0,width,.065,.095,yellow);
 beam(11.12,5.55,0,width,.31,.16,iron);
 beam(11.05,5.45,0,width,.055,.32,band);
 for(const h of [1.98,2.13,5.92]){
  const p=at(11.04,h);
  frame(new T.CylinderGeometry(.052,.052,width,8),h>4?iron:pipe,place(...p,0,pi/2));
 }
 for(const dx of [-.74,.74])beam(11.028,2.055,dx,.047,.32,.15,band);
 frame(new T.BoxGeometry(.12,.2,11.85),band,place(...at(5.75,7.44),.18));
 if(i%6===2){
  const points=[new T.Vector3(.82,5.93,11),new T.Vector3(.82,5.65,10.76),new T.Vector3(.82,2.4,10.76),new T.Vector3(.82,2.03,11)];
  const tube=new T.TubeGeometry(new T.CatmullRomCurve3(points),20,.085,10,false);
  frame(tube,pipe,place(0,0,0,a));
  for(const h of [2.44,3.8,5.53])frame(new T.CylinderGeometry(.14,.14,.13,10),iron,place(...at(10.75,h,.82)));
 }
 if([2,11,20].includes(i)){
  const flag=new T.PlaneGeometry(1.16,2.32,20,16),v=flag.attributes.position;
  for(let j=0;j<v.count;j++){
   const x=v.getX(j),y=v.getY(j);
   v.setZ(j,.042*Math.cos(x*13)+.013*Math.sin(y*5+x*4));
   if(y<-1)v.setY(j,y+.17*(1-Math.abs(x)/.58));
  }
  flag.computeVertexNormals();
  batch('Banners',flag,0xe4c39b,place(...at(10.82,3.6).slice(0,3),a+pi));
  beam(10.83,4.78,0,1.36,.045,.055,yellow);
 }
}
const roof=new T.ConeGeometry(11.76,2.1,24,1,true).rotateY(pi/24);
const faces=roof.index.array;
for(let i=0;i<faces.length;i+=3)[faces[i],faces[i+1]]=[faces[i+1],faces[i]];
roof.attributes.normal.array.forEach((v,i,a)=>{a[i]=-v;});
frame(roof,0x211c17,place(0,7.55,0));
fixture('pendant','Framework',place(0,5.65,0));
fixture('feed','Crucible',place(0,0,0));
fixture('reservoir','Crucible',place(0,0,0));
fixture('control','Switchgear',place(0,0,0));
fixture('valve',null,place(0,0,0));
const outline=Array.from({length:144},(_,i)=>new T.Vector2(10.75*Math.cos(i*pi/72),10.75*Math.sin(i*pi/72)));
function half(poly,key,sign,edge){
 const out=[];let p=poly.at(-1);
 for(const q of poly){
  const u=sign*(p[key]-edge),v=sign*(q[key]-edge);
  if((u>=0)!==(v>=0))out.push(p.clone().lerp(q,u/(u-v)));
  if(v>=0)out.push(q);
  p=q;
 }
 return out;
}
for(let i=-12;i<12;i+=4)for(let j=-12;j<12;j+=4){
 let poly=outline;
 for(const [k,b] of [['x',i],['y',j]])poly=half(half(poly,k,1,b+.15),k,-1,b+3.85);
 if(poly.length<3)continue;
 const g=new T.ExtrudeGeometry(new T.Shape(poly),{depth:.219,bevelSize:.015,bevelThickness:.015,bevelSegments:2});
 g.rotateX(-pi/2).translate(0,-.234,0);
 const uv=g.attributes.uv,pos=g.attributes.position;
 for(let k=0;k<pos.count;k++)uv.setXY(k,pos.getX(k)*.25,pos.getZ(k)*.25);
 batch('Deck',g,0xaaa8a5,null,floorLight);
 for(const x of [i+.34,i+3.66])for(const z of [j+.34,j+3.66]){
  if(Math.hypot(x,z)>10.59)continue;
  batch('Fasteners',new T.CylinderGeometry(.066,.075,.012,8),0x514a42,place(x,.003,z));
  batch('Fasteners',new T.CylinderGeometry(.047,.047,.018,6),0xb8a898,place(x,.013,z));
 }
}
const result=new T.Scene();
for(const [name,list] of groups){
 const merged=mergeGeometries(list);
 const mesh=new T.Mesh(merged,new T.MeshBasicMaterial({vertexColors:true}));
 mesh.name=name;result.add(mesh);
 console.log(name,merged.index.count/3);
}
const glb=await new GLTFExporter().parseAsync(result,{binary:true,onlyVisible:false});
await writeFile(new URL('ironworks.glb',folder),new Uint8Array(glb));
