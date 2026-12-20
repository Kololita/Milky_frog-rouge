import * as T from 'three';
import {PI,clamp,angle,dist,offset,waterRadius,blastRadius,sample,contour} from './surge-shape.js';
import {tints} from './surge-gel.js';
import {PLAYER_STATS} from './battle-values.js';
import {warningPulseGLSL} from './attack-warning.js';

function warning(parent){
 const u={size:{value:new T.Vector2()},color:{value:new T.Color()},left:{value:0},aperture:{value:PI},strength:{value:1},effect:{value:0}};
 const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,
   uniforms:u,side:T.DoubleSide,
   vertexShader:`varying vec2 q;void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 q;uniform vec2 size;uniform vec3 color;uniform float left,aperture,strength,effect;
    ${warningPulseGLSL}
    void main(){
      float r=size.x,L=size.y;
      vec2 p=vec2(q.x*2.*r,-q.y*(L+2.*r));
      float d=length(vec2(p.x,max(0.,abs(p.y)-L*.5)))/r;
      if(d>1.||abs(atan(p.x,p.y))>aperture)discard;
      float line=smoothstep(.93,.982,d),f=warningPulse(left);
      float fill=step(d,1.-clamp(left,0.,1.));
      float alpha=effect>0.?smoothstep(.58,.97,d):.075+.48*line+.1*fill+.32*f;
      gl_FragColor=vec4(color,strength*alpha);
      #include <colorspace_fragment>
    }`
 }));

 mesh.renderOrder=3;parent.add(mesh);
 return {mesh,draw(p,r,left,color,dir,len,half,opacity,effect){
   const center=offset(p,dir,len*.5);
   mesh.visible=true;mesh.position.set(center.x,.047,center.z);
   mesh.rotation.set(-PI/2,dir,0,'YXZ');mesh.scale.set(2*r,len+2*r,1);
   u.size.value.set(r,len);u.left.value=left;u.color.value.set(color);u.aperture.value=half;
   u.strength.value=opacity;u.effect.value=effect;
 }};
}
// Pulse before contact with this player's current position, not at release.
// Include movement of the leading edge and both passes of a water bud.
function travel(e,p,back){
 const k=e.move.key;
 if(!p||['seed','burst','drop'].includes(k))return 0;
 const start=back?.94:0,end=k==='divide'?(back?1.58:.66):e.move.span;
 for(let j=0;j<=24;j++){
   const t=start+(end-start)*j/24;
   const shape=sample(e,e.hitAt+t);
   for(const z of shape.contacts){
     const radius=k==='tide'||k==='ram'?z.r*contour(e,angle(z,p)):z.r;
     if(dist(p,z)<=radius+PLAYER_STATS.radius)return t;
   }
 }
 return start;
}
export function createSurgeEffects(root){
 const pool=[],beads=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial(),1100);
 root.add(beads);beads.frustumCulled=false;
 let n=0,count=0;
 const dummy=new T.Object3D(),color=new T.Color();
 function dust(x,y,z,r,h,c){
   if(count>=1100)return;
   dummy.position.set(x,y,z);dummy.scale.set(r,h,r);dummy.updateMatrix();
   beads.setMatrixAt(count,dummy.matrix);beads.setColorAt(count++,color.set(c));
 }
 function mark(p,r,left,color=0xffffff,dir=0,len=0,half=PI,opacity=1,effect=0){
   (pool[n++]??=warning(root)).draw(p,r,left,color,dir,len,half,opacity,effect);
 }
 return (b,hero)=>{
   n=count=0;
   const s=b.surge,e=s.active,t=s.clock;
   if(e?.move?.plan){
     const m=e.move,k=m.key,{start,sites,a,tip}=m.plan,left=e.hitAt-e.elapsed;
     if(left<=1.06){
       const back=k==='divide'&&left<-.65;
       const arrival=left+travel(e,hero,back);
       if(k==='divide'){
         for(const site of sites){
           if(left> -1.54)mark(start,.61,arrival,back?0xc4f8ff:0xffffff,angle(start,site),dist(start,site),PI,.86);
         }
       }else if(arrival>=0){
         if(k==='seed')for(const p of sites)mark(p,1.76,left);
         if(k==='tide')mark(start,waterRadius(e),arrival);
         if(k==='drop')mark(tip,2.55,left,0xff3030);
         if(k==='sweep')mark(start,3.25,arrival,0xffffff,a,0,1.94);
         if(k==='burst')mark(start,blastRadius(e),left);
         if(k==='lance')mark(start,.42,arrival,0xffffff,a,5.04);
         if(k==='ram'||k==='rail')mark(start,e.massRadius,arrival,0xffffff,a,dist(start,tip));
       }
     }
     if(m.element==='electric'){
       if(k==='lance'&&left<.02){
         const arm=sample(e).arms;
         for(let j=0;j<arm.length-1;j++){
           const v=arm[j],w=arm[j+1];
           for(let i=0;i<6;i++){
             const d=i/6,l=.04*Math.sin((j*6+i)*1.74+Math.floor(t*18));
             dust(v.x+(w.x-v.x)*d+Math.cos(a)*l,v.y+v.r+.044+l,v.z+(w.z-v.z)*d-Math.sin(a)*l,.041,.033,i%4?0xdbe5ff:0x9f83ff);
           }
         }
       }
       for(let j=0;j<2;j++){
         const base=a+(j?1:-1)*1.28;
         for(let i=0;i<28;i++){
           const u=i/27,phi=base+.56*Math.sin(5*u+3*t)+.09*Math.sin(i*13.7+Math.floor(19*t));
           const r=e.massRadius*(.41+.58*Math.sin(PI*u));
           dust(e.x+r*Math.sin(phi),.12+u*e.bodyHeight*.92,e.z+r*Math.cos(phi),.025,.044,i%4?0xd1c8ff:0x9063ee);
         }
       }
     }
     if(m.element!=='normal')for(let i=0;i<42;i++){
       const f=(t*1.27+i*.381)%1,v=i*2.4+t*.84,r=e.massRadius*(1.22-.32*f);
       const electric=m.element==='electric',fire=m.element==='fire';
       dust(e.x+r*Math.sin(v),e.height+.18+f*e.bodyHeight,e.z+r*Math.cos(v),.018,
         electric?.078:fire?.044:.019,i%4?tints[m.element]:0xffefc6);
     }
   }
   for(const fx of s.fx){
     const q=clamp((t-fx.t)/fx.life),c=tints[fx.kind],hot=fx.kind==='fire',steam=fx.kind==='steam';
     const radius=fx.r*(hot?.87+.17*q:.24+.81*Math.sqrt(q));
     mark(fx,radius,0,c,0,0,PI,(1-q)**1.45,1);
     for(let i=0;i<64;i++){
       const a=i*2.4,r=radius*(.38+.64*Math.sin(i*7)**2);
       const y=fx.kind==='rain'?3*(1-q):steam?q*2.35:.04+(i%7+1)*.18*Math.sin(q*PI);
       const l=(1-q)*(steam?.103:hot?.081:.04);
       dust(fx.x+r*Math.sin(a),y,fx.z+r*Math.cos(a),l,l*(hot?2.9:1.68),i%4?c:0xffefcf);
     }
   }
   for(let i=n;i<pool.length;i++)pool[i].mesh.visible=false;
   beads.count=count;beads.instanceMatrix.needsUpdate=true;
   if(beads.instanceColor)beads.instanceColor.needsUpdate=true;
 };
}
