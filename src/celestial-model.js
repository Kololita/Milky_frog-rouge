import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function surface(color,metalness=.12,roughness=.62,options={}){
 return new T.MeshStandardMaterial({color,metalness,roughness,...options});
}

export function atlas(){
 const jobs=[];
 function load(name){
  if(typeof document==='undefined')return null;
  let texture;
  jobs.push(new Promise((resolve,reject)=>{
   texture=new T.TextureLoader().load('./textures/observatory/'+name+'.png',resolve,undefined,reject);
  }));
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=8;
  return texture;
 }
 return {load,ready:()=>Promise.all(jobs)};
}

export function lathe(points,n=32){
 return new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),n);
}

// Bake the local transforms once. Only moving parts need separate draw calls.
export function modelParts(){
 const sets=new Map();
 function part(mat,g,x=0,y=0,z=0){
  g.translate(x,y,z);
  if(!sets.has(mat))sets.set(mat,[]);
  sets.get(mat).push(g);
  return g;
 }
 const box=(m,w,h,d,x,y,z,r=0)=>part(m,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z);
 const ring=(m,r,t,x,y,z,n=48)=>part(m,new T.TorusGeometry(r,t,8,n),x,y,z);
 function build(parent,name){
  for(const [mat,list] of sets){
   const geometry=mergeGeometries(list.map(g=>g.index?g.toNonIndexed():g));
   const mesh=new T.Mesh(geometry,mat);
   mesh.name=name;mesh.castShadow=!mat.transparent;mesh.receiveShadow=true;parent.add(mesh);
  }
  sets.clear();
 }
 return {part,box,ring,build};
}
