import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {foundryFloor} from './foundry-art.js';
import * as T from 'three';
export const DRAIN={spacing:4,halfWidth:.15,bottom:-.25,water:-.18,radius:11.4};
export function drainHeight(x,z){return Math.hypot(x,z)>10.75||Math.min(Math.abs(x-Math.round(x/4)*4),Math.abs(z-Math.round(z/4)*4))<DRAIN.halfWidth?DRAIN.water:.04;}
export function createDrainFloor(root){
 // Draw actors and props first, then slabs, then the mostly hidden drain bed.
 const floor=foundryFloor();const side=new T.MeshStandardMaterial({color:'#303939',roughness:.5,metalness:.5});
 const baseMaterial=new T.MeshStandardMaterial({color:'#101719',roughness:.95,metalness:.05});baseMaterial.userData.reflectionIntensity=.04;side.userData.reflectionIntensity=.2;const base=new T.Mesh(new T.CylinderGeometry(11.4,11.4,.08,128),baseMaterial);base.position.y=-.29;base.receiveShadow=true;base.renderOrder=3;root.add(base);
 const outerWalk=new T.Shape();outerWalk.absarc(0,0,11.4,0,Math.PI*2,false);const hole=new T.Path();hole.absarc(0,0,11.25,0,Math.PI*2,true);outerWalk.holes.push(hole);const edgeWalk=new T.Mesh(new T.ExtrudeGeometry(outerWalk,{depth:.2,bevelEnabled:false,curveSegments:96}),side);edgeWalk.rotation.x=-Math.PI/2;edgeWalk.position.y=-.2;edgeWalk.receiveShadow=true;root.add(edgeWalk);
 for(const radius of [10.75,11.25]){const rail=new T.Mesh(new T.TorusGeometry(radius,.028,8,192),side);rail.rotation.x=Math.PI/2;rail.position.y=-.015;root.add(rail);}
 const tile=new T.Mesh(createSlabGeometry(),[floor,side]);tile.rotation.x=-Math.PI/2;tile.position.y=-.23;tile.castShadow=tile.receiveShadow=true;tile.name='raised-floor-slab';tile.renderOrder=2;root.add(tile);
}

// ExtrudeGeometry emits unindexed caps and bevels for each slab. Reorder
// indices only, so the two materials cover all slabs in two draws per pass.
export function createSlabGeometry(){
 const tiles=[];
 const circle=Array.from({length:128},(_,i)=>[10.75*Math.cos(i*Math.PI/64),10.75*Math.sin(i*Math.PI/64)]);
 const clip=(points,axis,limit,sign)=>{const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],ia=(a[axis]-limit)*sign>=0,ib=(b[axis]-limit)*sign>=0;if(ia)out.push(a);if(ia!==ib){const t=(limit-a[axis])/(b[axis]-a[axis]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}return out;};
 for(let x=-3;x<3;x++)for(let z=-3;z<3;z++){let poly=circle;for(const [axis,limit,sign]of [[0,x*4+.15,1],[0,(x+1)*4-.15,-1],[1,z*4+.15,1],[1,(z+1)*4-.15,-1]])poly=clip(poly,axis,limit,sign);if(poly.length<3)continue;
  const shape=new T.Shape(poly.map(p=>new T.Vector2(...p)));
  tiles.push(new T.ExtrudeGeometry(shape,{depth:.21,bevelEnabled:true,bevelThickness:.02,bevelSize:.018,bevelSegments:2}));}
 const joined=mergeGeometries(tiles);
 const indices=[];
 for(const material of [0,1]){
  const start=indices.length;
  let base=0;
  for(const tile of tiles){
   for(const group of tile.groups){
    if(group.materialIndex!==material)continue;
    for(let i=0;i<group.count;i++)indices.push(base+group.start+i);
   }
   base+=tile.attributes.position.count;
  }
  joined.addGroup(start,indices.length-start,material);
 }
 joined.setIndex(indices);
 for(const tile of tiles)tile.dispose();
 return joined;
}
