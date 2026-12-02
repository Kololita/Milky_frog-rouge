import * as T from 'three';
const DURATION=.45;
const FLOOR_CLEARANCE=.04;
export function createImpactRing(){
 const material=new T.MeshBasicMaterial({color:'#d9bd70',transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide});
 const mesh=new T.Mesh(new T.RingGeometry(.86,1,48),material);
 mesh.rotation.x=-Math.PI/2;
 mesh.visible=false;
 let elapsed=Infinity;
 return {mesh,
  clear(){elapsed=Infinity;mesh.visible=false;},
  trigger(x,z){elapsed=0;mesh.position.set(x,FLOOR_CLEARANCE,z);mesh.scale.setScalar(.55);material.opacity=.42;mesh.visible=true;},
  update(dt){
   if(!mesh.visible)return;
   elapsed+=dt;
   const progress=Math.min(1,elapsed/DURATION);
   mesh.visible=progress<1;
   mesh.scale.setScalar(.55+1.4*progress);
   material.opacity=.42*(1-progress);
  },
 };
}
