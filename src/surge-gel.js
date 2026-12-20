import * as T from 'three';
import {sample,contour,TAU,PI,ease} from './surge-shape.js';
import {gel,footLight} from './surge-material.js';
import {arcRibbon} from './arc-effects.js';
export const tints={water:0x0fbdcf,fire:0xff501a,electric:0x8981ff,prism:0x49c6b3,normal:0xffde9e,
 parry:0xffecb6,rock:0xcfc6b2,rain:0x99edff,steam:0xdef5ff,break:0xffce82};

const affinities={
 water:new T.Vector3(1,0,0),fire:new T.Vector3(0,1,0),
 electric:new T.Vector3(0,0,1),prism:new T.Vector3(.45,.21,.34)
};
function surface(parent,mat,N,H){
 const g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array((H+1)*(N+1)*3),3),uv=[],idx=[];
 for(let i=0;i<=H;i++)for(let j=0;j<=N;j++){
   const a=i*(N+1)+j;
   uv.push(j/N,i/H);
   if(i<H&&j<N)idx.push(a,a+1,a+N+1,a+1,a+N+2,a+N+1);
 }
 g.setIndex(idx);g.setAttribute('position',p);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const mesh=new T.Mesh(g,mat);parent.add(mesh);mesh.frustumCulled=false;mesh.castShadow=true;mesh.renderOrder=4;
 return {mesh,write(fn){
   for(let i=0;i<=H;i++)for(let j=0;j<=N;j++)fn(p,i*(N+1)+j,j*TAU/N,i/H,i);
   p.needsUpdate=true;g.computeVertexNormals();
   const n=g.attributes.normal;
   for(let i=0;i<=H;i++){
     const l=i*(N+1),r=l+N;
     const x=n.getX(l)+n.getX(r),y=n.getY(l)+n.getY(r),z=n.getZ(l)+n.getZ(r);
     n.setXYZ(l,x,y,z);n.setXYZ(r,x,y,z);
     if(i===0||i===H)for(let j=l;j<=r;j++)n.setXYZ(j,0,i?1:-1,0);
   }
 }};
}
// A short discharge on the flank. Keep the arc inside the immediate rim
// so it cannot be confused with the delayed attack on conductive water.
function corona(root){
 const strand=arcRibbon(root,14),path=new Float32Array(14*6);
 return (s,t,power)=>{
   const fade=power*Math.max(0,Math.sin(5.6*t+.9));
   strand.visible=false;
   if(fade<.04||s.y>.03||s.stretchZ>1.2)return;
   const dir=s.a+(Math.floor(t*.89)%2?1:-1)*1.29;
   const tick=Math.floor(t*17);
   let x,z,y;
   for(let j=0;j<=14;j++){
     const f=j/14,d=f*(1-f),r=s.r*(.84+f*.45+d*.14*Math.sin(j*17+tick));
     const a=dir+.068*f+.22*d*Math.cos(j*73+tick);
     const X=Math.sin(a)*r,Z=Math.cos(a)*r,Y=.031+s.height*.34*(1-f)+d*.27*Math.sin(j*5+tick);
     if(j){
       const i=(j-1)*6;
       path[i]=x;path[i+1]=y;path[i+2]=z;path[i+3]=X;path[i+4]=Y;path[i+5]=Z;
     }
     x=X;y=Y;z=Z;
   }
   strand.userData.draw(path,14,0xa376ff,.076,fade*1.14);
 };
}
export function createGel(parent){
 const root=new T.Group();parent.add(root);
 const mat=gel(),u=mat.uniforms,body=surface(root,mat,64,36);
 const orbGeo=new T.SphereGeometry(1,32,20),orbMat=gel();
 orbMat.transparent=true;orbMat.uniforms={...u,bud:{value:1}};
 const buds=Array.from({length:3},()=>{
   const mesh=new T.Mesh(orbGeo,orbMat);mesh.renderOrder=4;mesh.castShadow=true;root.add(mesh);
   return mesh;
 });
 const shadow=new T.Mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:0x071826,opacity:.48,transparent:true,depthWrite:false}));
 shadow.rotation.x=-PI/2;root.add(shadow);
 const light=footLight(u),discharge=corona(root);root.add(light);
 return {root,update(e){
   if(e.surge.scene&&!e.staged){root.visible=false;return;}
   const s=sample(e),t=e.surge.clock,a=s.a;
   const fade=e.state==='dead'?1-ease(e.elapsed/.72):1;
   root.visible=fade>0;root.rotation.y=-e.heading;root.scale.y=fade;
   const active=e.state==='windup',mode=e.move?.element;
   const blend=active?ease(e.elapsed/.34):e.state==='recover'?1-ease(e.elapsed/.49):0;
   u.weights.value.copy(affinities[e.form]);
   if(e.form==='prism'&&affinities[mode])u.weights.value.lerp(affinities[mode],blend);
   u.timer.value=t;u.charge.value=active?s.load*.55+s.surge*.66:0;
   u.hit.value=Math.min(.78,e.flash*5);
   const r=s.r,h=s.height,y0=s.y;
   light.scale.set(3.22*r,3.22*r*s.stretchZ,1);light.rotation.y=a;
   light.material.uniforms.strength.value=fade/(1+6*y0);
   if(!e.staged)discharge(s,t,u.weights.value.z*fade);
   const ca=Math.cos(a),sa=Math.sin(a);
   const sway=h*(.036*Math.sin(3*t+e.id)+.18*u.weights.value.z);
   body.write((p,k,ang,v)=>{
     const w=.5-.5*Math.cos(PI*v),theta=ang-PI;
     // Round the foot into a broad bell. Only impacts disturb its silhouette.
     const waist=(w-.147)/(w<.147?.147:.853);
     const bell=Math.sqrt(Math.max(0,1-waist*waist))*(1-.09*Math.max(0,w-.27)**2);
     const radius=r*bell*contour(e,theta+a);
     const side=Math.sin(theta)*radius+sway*w*w;
     const forward=Math.cos(theta)*radius*s.stretchZ+s.lean*w*w;
     p.setXYZ(k,ca*side+sa*forward,y0+.009+h*w*(1-.095*u.weights.value.x*(1-s.load)),ca*forward-sa*side);
   });
   shadow.rotation.order='YXZ';shadow.rotation.y=a;
   shadow.scale.set(r*(.91+.04*y0),r*(.91+.04*y0)*s.stretchZ,1);shadow.position.y=.016;
   shadow.material.opacity=.37/(1+y0);
   for(const [i,mesh] of buds.entries()){
     const q=s.orbs[i];mesh.visible=!!q&&q.r>.015;
     if(!mesh.visible)continue;
     mesh.rotation.set(.23*(i-1),a+i*.43+t*.39,(i-1)*.37);
     mesh.position.set(q.x-e.x,q.y,q.z-e.z);mesh.scale.set(q.r,q.r*(s.k==='divide'?.94:1),q.r);
   }
 }};
}
