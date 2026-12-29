import * as T from 'three';
import {DIVIDE_RADIUS,PI,LANDING,FLIGHT,clamp,angle,dist,offset,waterRadius,blastRadius,sample,contour} from './surge-shape.js';
import {arcRibbon} from './arc-effects.js';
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
 const flight=e.move.plan.flight,start=back?flight+.34:0,end=k==='divide'&&!back?flight:e.move.span;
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
// A curling lip spans the whole moving fan. Its crest follows the collision samples.
function waveFront(root){
 const geo=new T.BufferGeometry(),idx=[],uv=[];
 const p=new T.BufferAttribute(new Float32Array(5*61*3),3);
 for(let row=0;row<5;row++)for(let j=0;j<=60;j++){
   const i=row*61+j;
   if(row<4&&j<60)idx.push(i,i+1,i+61,i+1,i+62,i+61);
   uv.push(j/60,row/4);
 }
 geo.setIndex(idx);geo.setAttribute('position',p);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const mesh=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v;void main(){
    float foam=.034*sin(v.x*152.+sin(v.y*6.))+.052*sin(v.x*95.);
    float line=smoothstep(.73,.97,v.y+foam);
    gl_FragColor=vec4(mix(vec3(.006,.14,.21),vec3(.65,.94,1.),line),(.71+foam)*smoothstep(0.,.52,v.y));
    #include <colorspace_fragment>
   }`}));
 mesh.frustumCulled=false;mesh.renderOrder=5;root.add(mesh);
 return {mesh,draw(pts,t,dust){
   mesh.visible=true;
   if(!pts.length){mesh.visible=false;return;}
   const height=.96*Math.max(0,Math.sin(PI*t/.36))**.44;
   for(let j=0;j<=60;j++){
     const a=pts[Math.floor(j/3)],b=pts[Math.min(20,Math.floor(j/3)+1)],f=j%3/3;
     const x=a.x*(1-f)+b.x*f,z=a.z*(1-f)+b.z*f;
     const y=height*(.82+.043*Math.sin(j*.7+7*t)+.086*Math.sin(j*.32-14*t));
     const dx=x-mesh.position.x,dz=z-mesh.position.z,length=Math.hypot(dx,dz);
     for(let row=0;row<5;row++){
       const scale=1+[-.88,-.35,.06,.14,.3][row]/length;
       p.setXYZ(row*61+j,dx*scale,.041+y*[0,.33,.81,1,.9][row],dz*scale);
     }
     dust(x,y+.06,z,.031,.026,0xdfedff);
     dust(x+.32*dx/length,y*(1.12+.26*Math.cos(j*7)),z+.32*dz/length,.016,.031,0xb9ffff);
   }
   p.needsUpdate=true;
 }};
}
// Pooled camera-facing wisps: several water patches can evaporate on the
// same frame, but only one transparent draw is needed for all of them.
function steamCloud(root){
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   vertexShader:`varying vec2 v;varying float opacity;
     void main(){
       v=uv*2.-1.;
       vec4 p=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
       p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
       opacity=instanceMatrix[2].z;gl_Position=projectionMatrix*p;
     }`,
   fragmentShader:`varying vec2 v;varying float opacity;
     void main(){
       float edge=length(v)+.06*sin(v.y*7.+v.x*3.)*sin(11.*v.x);
       gl_FragColor=vec4(.79,.92,1.,opacity*(1.-smoothstep(.13,.98,edge)));
       #include <colorspace_fragment>
     }`
 }),128);
 mesh.frustumCulled=false;mesh.renderOrder=4;root.add(mesh);
 const mat=new T.Matrix4();
 return (effects,clock)=>{
   mesh.count=0;
   for(const f of effects)if(f.kind==='steam'){
     const u=clamp((clock-f.t)/f.life);
     for(let j=0;j<19&&mesh.count<128;j++){
       const a=j*2.4+u*.34,r=f.r*(.21+.5*Math.sin(3.8*j)**2);
       const size=(.39+1.09*u)*Math.min(1.32,f.r);
       mat.makeScale(size,size*1.36,.38*(1-u)**1.45);
       mat.setPosition(f.x+Math.cos(a)*r,.08+u*(.9+.24*(j%6)),f.z+Math.sin(a)*r);
       mesh.setMatrixAt(mesh.count++,mat);
     }
   }
   mesh.visible=mesh.count>0;
   if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
 };
}
export function createSurgeEffects(root){
 const mist=steamCloud(root);
 // All five possible streams share one draw. Gloss and a thin bright rim
 // separate harmless water from the opaque attack markers.
 const drops=new T.InstancedMesh(new T.SphereGeometry(1,16,12),new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   vertexShader:`
     varying vec3 N,V;
     void main(){
       vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
       N=normalMatrix*mat3(instanceMatrix)*normal;
       V=-p.xyz;
       gl_Position=projectionMatrix*p;
     }`,
   fragmentShader:`
     varying vec3 N,V;
     void main(){
       vec3 n=normalize(N),v=normalize(V),ref=reflect(-v,n);
       float rim=pow(1.-max(dot(n,v),0.),2.);
       float sky=smoothstep(.20,.64,ref.y);
       float shine=pow(max(0.,dot(ref,normalize(vec3(-.48,.8,.37)))),24.);
       vec3 rgb=mix(vec3(.007,.14,.25),vec3(.07,.60,.82),sky+.55*max(0.,-n.y));
       gl_FragColor=vec4(rgb+vec3(.66,.97,1.)*rim+shine,.78+.22*rim);
       #include <colorspace_fragment>
     }`
 }),50);
 drops.frustumCulled=false;root.add(drops);
 const beadMatrix=new T.Matrix4();
 const front=waveFront(root);
 const lightning=arcRibbon(root,36,i=>i<12||i>=24?.54:1);
 const arcs=new Float32Array(36*6);
 const halos=arcRibbon(root,48),haloData=new Float32Array(48*6);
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
   drops.count=0;
   n=count=0;front.mesh.visible=false;lightning.visible=false;
   const s=b.surge,e=s.active,t=s.clock;
   halos.visible=false;
   for(const actor of b.enemies)if(actor.cores&&s.hp>0){
     const a=hero?angle(actor,hero):actor.heading;
     for(let i=0;i<actor.cores;i++){
       const side=i?1:-1,c=offset(actor,a+side*PI/2,actor.massRadius*1.13);
       const y=actor.height+Math.min(actor.bodyHeight*.81,actor.massRadius*1.28)+.13+.09*Math.sin(t*4+i*PI);
       dust(c.x,y,c.z,.142,.166,0xe3fcff);
       let prev;
       for(let j=0;j<=24;j++){
         const u=j*2*PI/24+t*2.7,r=.226+.029*Math.sin(u*7+t*12);
         const dx=Math.cos(u)*r;
         const q=[c.x+Math.cos(a)*dx,y+Math.sin(u)*r,c.z-Math.sin(a)*dx];
         if(j)haloData.set([...prev,...q],(24*i+j-1)*6);
         prev=q;
       }
     }
     halos.userData.draw(haloData,actor.cores*24,0x7950ff,.143,1.21);
   }
   if(s.spray&&t>=(s.spray.launch??-Infinity)){
     const {from,launch,land,perch}=s.spray;

     const height=perch?from.y+1.12:.97;
     for(const [i,dest] of s.spray.sites.entries()){
       const lag=perch?s.spray.delays[i]:0;
       const u=perch?(t-launch-lag)/(land-launch-.36):1-(land-t)/.79;
       if(u<0||u>=1)continue;
       // A few detached flecks on independent arcs, never a beaded line.
       for(let j=0;j<=2+(i%2);j++){
         const phase=i*3.17+j*2.39;
         const f=u-j*.034;
         if(f<0)continue;
         const lift=4*f*(1-f),drift=j?lift*(.16+.095*j):0;
         const r=j?.026+.016*Math.cos(phase):perch?.191:.15;
         const travel=perch?f*(1.42-.42*f):f;
         beadMatrix.makeScale(r,r*(1.08+.18*f),r).setPosition(
           from.x+(dest.x-from.x)*travel+drift*Math.cos(phase),
           (1-f)*(height+(perch?4.7+.45*Math.sin(i*4):6.6)*f)+.055+drift*Math.sin(phase),
           from.z+(dest.z-from.z)*travel+drift*Math.sin(phase));
         drops.setMatrixAt(drops.count++,beadMatrix);
       }
     }
   }
   drops.visible=drops.count>0;
   if(drops.visible)drops.instanceMatrix.needsUpdate=true;
   if(e?.move?.plan){
     const m=e.move,k=m.key,{start,sites,a,tip}=m.plan,left=e.hitAt-e.elapsed;
     if(left<=(k==='drop'?FLIGHT:1.06)){
       const back=k==='divide'&&left< -m.plan.flight;
       const arrival=left+travel(e,hero,back);
       if(k==='divide'){
         for(const site of sites){
           mark(site,DIVIDE_RADIUS,Math.max(0,left+m.plan.flight),back?0xc4f8ff:0xffffff,0,0,PI,.61);
           if(left>0)for(let j=1;j<dist(start,site)-.55;j+=.77){
             const dot=offset(start,angle(start,site),j);
             dust(dot.x,.055,dot.z,.064,.022,0xbde8ef);
           }
         }
       }else if(arrival>=0){
         if(k==='seed')for(const p of sites)mark(p,1.76,left);
         if(k==='tide')mark(start,waterRadius(e),arrival);
         if(k==='drop')mark(tip,LANDING,left,0xff3030);
         if(k==='wash')mark(start,3.36,arrival,0xffffff,a,0,1.38);
         if(k==='burst')mark(start,blastRadius(e),left);
         if(k==='cleave'&&!m.echo)mark(start,.85,arrival,0xffffff,a,4.32);
         if(k==='ram'||k==='rail')mark(start,e.massRadius,arrival,0xffffff,a,dist(start,tip));
       }
     }
     if(k==='wash'&&left<=0&&left>-.36){
       front.mesh.position.set(start.x,0,start.z);
       front.draw(sample(e).contacts,-left,dust);
     }
     if(m.element==='electric'){
       if(k==='rail'&&left<0){
         const body=sample(e),length=body.r*body.stretchZ;
         for(let side=0;side<2;side++){
           let from;
           for(let j=0;j<=18;j++){
             const u=j/9-1,p=offset(body.base,a,length*u);
             const q=offset(p,a+PI/2,(side?1:-1)*body.r*Math.sqrt(1-u*u)*1.14);
             const y=body.height*(.43+.22*Math.sin(39*t+j*3.8));
             if(j)arcs.set([from.x,from.y,from.z,q.x,y,q.z],6*(side*18+j-1));
             from={...q,y};
           }
         }
         lightning.userData.draw(arcs,36,0x9785ff,.12,1.16);
       }
       if(k==='cleave'&&m.echo){
         const center=offset(start,a,2.35);
         for(const sign of [-1,1]){
           const dir=a+sign*PI/2;
           if(left>0)mark(center,.64,left,0xc2aeff,dir,4.2);
           else{
             const front=offset(center,dir,4.2*clamp(-left/m.span));
             mark(front,.64,0,0xb699ff);
             let prev;
             for(let j=0;j<=18;j++){
               const q=offset(front,a,(j/9-1)*.61);
               const pt=[q.x,.095+.17*Math.sin(j*11+t*18)**2,q.z];
               if(j)arcs.set([...prev,...pt],((sign===1?18:0)+j-1)*6);
               prev=pt;
             }
             if(sign===1)lightning.userData.draw(arcs,36,0x9682ff,.17,1.22);
             for(let j=0;j<18;j++){
               const p=offset(front,a,.63*Math.cos(j*PI/17));
               dust(p.x,.11+.21*Math.sin(j*5+t*29)**2,p.z,.064,.11,j%3?0xb19eff:0xf8f5ff);
             }
           }
         }
       }
       if(k==='cleave'&&!m.echo&&left<.065&&left>-.22){
         // Branches terminate on the same lane as the hit volumes.
         const phase=Math.floor(t*24);
         for(let j=0;j<3;j++){
           const target=offset(start,a,1.35+j*1.45);
           const top=offset(offset(start,a,.84),a+PI*.5,(j-1)*.77);
           let x=top.x,y=3.62,z=top.z;
           for(let i=1;i<=12;i++){
             const f=i/12,d=.29*Math.sin(f*PI)*Math.sin(i*36+j*52+phase);
             const X=top.x+(target.x-top.x)*f+Math.cos(a)*d;
             const Y=3.56*(1-f)+.06+.16*Math.sin(f*PI)*Math.cos(i*5+phase);
             const Z=top.z+(target.z-top.z)*f-Math.sin(a)*d;
             const at=(j*12+i-1)*6;
             arcs[at]=x;arcs[at+1]=y;arcs[at+2]=z;
             arcs[at+3]=X;arcs[at+4]=Y;arcs[at+5]=Z;
             x=X;y=Y;z=Z;
           }
           if(left<=0)mark(target,.84,0,0xbaacff,0,0,PI,.69*(1+4*left),1);
         }
         lightning.userData.draw(arcs,36,0x9972ff,left>0?.064:.24,left>0?.59:1.62*(1+4*left));
       }
     }
     if(m.element!=='normal')for(let i=0;i<24;i++){
       const f=(t*(.87+.29*Math.cos(i*7))+i*.381)%1,v=i*2.4+t*.84,r=e.massRadius*(1.14-.32*f);
       const electric=m.element==='electric',fire=m.element==='fire';
       dust(e.x+r*Math.sin(v),e.height+.18+f*e.bodyHeight,e.z+r*Math.cos(v),.018,
         electric?.078:fire?.044:.019,i%4?tints[m.element]:0xffefc6);
     }
   }
   mist(s.fx,t);
   for(const fx of s.fx){
     const q=clamp((t-fx.t)/fx.life),c=tints[fx.kind],hot=fx.kind==='fire',steam=fx.kind==='steam';
     const radius=fx.r*(hot?.87+.17*q:.24+.81*Math.sqrt(q));
     if(fx.kind!=='break')mark(fx,radius,0,c,0,0,PI,(1-q)**1.45,1);
     if(steam)continue;
     for(let i=0;i<(fx.kind==='rain'?21:64);i++){
       const a=i*2.4,r=radius*(.38+.64*Math.sin(i*7)**2);
       const y=.04+(i%7+1)*(fx.kind==='rain'?.081:.18)*Math.sin(q*PI);
       const l=(1-q)*(hot?.081:.04);
       dust(fx.x+r*Math.sin(a),y,fx.z+r*Math.cos(a),l,l*(hot?2.9:1.68),i%4?c:0xffefcf);
     }
   }
   for(let i=n;i<pool.length;i++)pool[i].mesh.visible=false;
   beads.count=count;beads.instanceMatrix.needsUpdate=true;
   if(beads.instanceColor)beads.instanceColor.needsUpdate=true;
 };
}
