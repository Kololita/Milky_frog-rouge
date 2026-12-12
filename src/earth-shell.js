import * as T from 'three';
import {resonance} from './resonance-fx.js';

// Dual of a subdivided icosahedron. Every rock shares its edge with a neighbour.
function carve(){
 const source=new T.IcosahedronGeometry(1,1),vertices=source.attributes.position;
 const cells=new Map(),positions=[],colors=[];
 const paint=new T.Color();
 function triangle(a,b,c,color,shade=1){
  paint.setHex(color).multiplyScalar(shade);
  for(const p of [a,b,c]){
   positions.push(p.x,p.y,p.z);
   colors.push(paint.r,paint.g,paint.b);
  }
 }
 for(let i=0;i<vertices.count;i+=3){
  const face=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(vertices,i+k));
  const corner=face.reduce((v,p)=>v.add(p),new T.Vector3()).normalize();
  for(const axis of face){
   const key=axis.toArray().map(x=>Math.round(x*10000)).join(',');
   if(!cells.has(key))cells.set(key,{axis,corners:[]});
   cells.get(key).corners.push(corner);
  }
 }
 source.dispose();
 let index=0;
 for(const {axis,corners} of cells.values()){
  const tangent=corners[0].clone().cross(axis).normalize(),across=axis.clone().cross(tangent);
  const angle=p=>Math.atan2(p.dot(across),p.dot(tangent));
  corners.sort((a,b)=>angle(a)-angle(b));
  const shade=.86+.17*Math.cos(index++*7.64),major=corners.length===5;
  let last;
  function layer(width,height,color){
   const row=corners.map(p=>axis.clone().lerp(p,width).normalize().multiplyScalar(height));
   if(last)for(let i=0;i<row.length;i++){
    const j=(i+1)%row.length;
    const value=shade*(.94+.1*Math.sin(i*13.41));
    triangle(last[i],last[j],row[i],color,value);
    triangle(row[i],last[j],row[j],color,value);
   }
   last=row;
  }
  layer(1,.773);
  layer(.966,.782,0xffb344);
  layer(.957,.843,0x492c24);
  layer(.843,.885,0xb88255);
  layer(.68,.894,0x835335);
  layer(.63,.891,0x44281e);
  layer(.585,.91,0xffc269);
  layer(.51,.93,0x633728);
  layer(.419,.936,0x39232a);
  layer(.394,.962,0x85503a);
  layer(.235,major?1.057:1.004,0xc99054);
  layer(.214,major?1.07:1.014,0xffda84);
  const tip=axis.clone().multiplyScalar(major?1.177:1.084);
  last.forEach((p,i)=>triangle(p,last[(i+1)%last.length],tip,0xffe0a1,shade));
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 return geo;
}
let shell;
export function earthShell(scene){
 const stone=new T.Group();
 stone.name='earth-spike-ball';stone.userData.cameraOcclusion=false;
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.12});
 const armor=new T.Mesh(shell??=carve(),mat);
 armor.castShadow=true;stone.add(armor);stone.visible=false;scene.add(stone);
 const contact=resonance(scene,'earth');
 let moved=false;
 const axis=new T.Vector3(),rotation=new T.Quaternion();
 return {
  roll(dx,dz,radius){
   const travel=Math.hypot(dx,dz);
   if(travel<1e-8)return;
   axis.set(dz/travel,0,-dx/travel);
   stone.quaternion.premultiply(rotation.setFromAxisAngle(axis,travel/radius)).normalize();
   moved=true;
  },
  update(position,radius,time){
   stone.visible=radius>0;
   if(stone.visible){
    stone.position.set(position.x,radius,position.z);
    stone.scale.setScalar(radius);
    contact.root.position.set(position.x,0,position.z);
   }else stone.quaternion.identity();
   contact.update(stone.visible,time,radius*1.16,radius*.52,.78);
   contact.sparks.visible=moved;
   moved=false;
  }
 };
}
