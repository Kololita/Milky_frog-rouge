import * as T from 'three';
import {sample,contour,TAU,PI,ease,angle,dist} from './surge-shape.js';
export const tints={water:0x0fbdcf,fire:0xff501a,electric:0x8981ff,prism:0x49c6b3,normal:0xffde9e,
 parry:0xffecb6,rock:0xcfc6b2,rain:0x99edff,steam:0xdef5ff,break:0x96ffff};
let sky,noise;
function gel(){
 if(!sky){
   const loader=new T.TextureLoader();
   sky=loader.load('./textures/reed-field/valley.webp');sky.colorSpace=T.SRGBColorSpace;
   noise=loader.load('./textures/stone-platform/bank-rock.webp');
   noise.wrapS=noise.wrapT=T.RepeatWrapping;
 }
 return new T.ShaderMaterial({
   transparent:true,depthWrite:true,uniforms:{
     prism:{value:0},center:{value:new T.Vector3()},radius:{value:1},
     sky:{value:sky},noiseMap:{value:noise},tint:{value:new T.Color()},fire:{value:0},bolt:{value:0},
     timer:{value:0},charge:{value:0},hit:{value:0},opacity:{value:1}},
   vertexShader:`
     varying vec3 norm,w;varying vec2 skin;
     void main(){
       vec4 p=modelMatrix*vec4(position,1.);
       norm=normalize(mat3(modelMatrix)*normal);w=p.xyz;skin=uv;
       gl_Position=projectionMatrix*viewMatrix*p;
     }`,
   fragmentShader:`
     uniform vec3 tint,center;uniform float radius,prism;
     uniform sampler2D sky,noiseMap;
     uniform float timer,charge,hit,fire,bolt,opacity;
     varying vec3 norm,w;varying vec2 skin;
     void main(){
       vec3 eye=normalize(cameraPosition-w);
       float u=skin.x*6.283185,v=skin.y;
       vec2 st=vec2(sin(u)+.48*cos(u)+.24*sin(v*4.+timer),v+.07*timer);
       vec2 g=texture2D(noiseMap,st*.83).rg-.45;
       float fleck=texture2D(noiseMap,st*3.+g*.08).r;
       vec3 N=normalize(norm+.115*vec3(g.x,g.y,fleck-.45));
       vec3 refl=reflect(-eye,N);
       float f=clamp(dot(N,eye),0.,1.);
       float rim=pow(1.-f,2.65);
       vec3 env=texture2D(sky,vec2(atan(refl.z,refl.x)/6.283185+.5,.5+asin(clamp(refl.y,-1.,1.))/3.141593)).rgb;
       float veins=abs(sin(6.*u+sin(4.*v+timer)*2.+v*2.+2.4*g.y+bolt*3.2*g.x));
       float filament=pow(1.-veins,10.)*(.55+.45*sin(7.*v+timer));
       float channels=sin(7.*u+v*3.+timer+g.x*3.);
       float depth=exp(-10.*abs(v-.47-.09*sin(3.*u+timer)-.12*g.x));
       float core=pow(f,5.)*(.44+.56*depth);
       float caustic=pow(max(0.,sin(v*28.+sin(4.*u+timer)*2.+g.x*5.+timer)),6.)*.06;
       vec3 col=vec3(.004,.013,.023)+tint*(.076+.08*fleck+.13*depth+.1*caustic+.22*rim);
       col+=tint*(.4+charge*1.34)*core;
       col+=(.28+.63*bolt+.35*charge)*filament*tint*(.35+depth);
       col+=vec3(1.,.22,.008)*fire*(.19+charge*.79)*(depth+filament+.18*channels);
       col+=vec3(.43,.22,1.)*bolt*pow(max(0.,channels),11.)*(.12+.21*charge);
       col+=vec3(.36,.61,1.)*bolt*filament*(.55+charge);
       col+=env*(.16+.75*rim)+vec3(.29,.6,.74)*rim*.57;
       col+=vec3(1.,.92,.78)*pow(max(0.,dot(refl,normalize(vec3(.65,.45,-.39)))),66.)*2.35;
       col+=vec3(.57,.84,1.)*pow(max(0.,dot(refl,normalize(vec3(-.5,.23,.55)))),38.)*1.86;
       // Scatter light from three submerged inclusions along the view ray.
       if(prism>.0){
         for(int i=0;i<3;i++){
           float a=2.094395*float(i)+.84*timer;
           vec3 pos=center+vec3(.48*sin(a),.14*sin(1.65*a+timer),.48*cos(a))*radius;
           vec3 d=(w-pos)/radius;
           float behind=dot(d,eye);
           d-=eye*max(.0,behind);
           float rr=dot(d,d);
           vec3 glow=i==0?vec3(.02,.82,.97):i==1?vec3(1.,.19,.015):vec3(.54,.22,1.);
           col+=prism*glow*(.43*exp(-12.*rr)+.93*exp(-57.*rr))*smoothstep(.0,.52,behind);
         }
       }
       col+=vec3(.95,.72,.42)*hit;
       gl_FragColor=vec4(col,opacity*min(1.,.75+.2*f+.24*rim));
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
 });
}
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
   }
 }};
}
export function createGel(parent){
 const root=new T.Group();parent.add(root);
 const mat=gel(),u=mat.uniforms,body=surface(root,mat,64,28),arm=surface(root,mat,18,16);
 const orbGeo=new T.SphereGeometry(1,22,16);
 const buds=Array.from({length:3},()=>{
   const mesh=new T.Mesh(orbGeo,mat);mesh.renderOrder=4;mesh.castShadow=true;root.add(mesh);
   const link=surface(root,mat,9,24);
   return {mesh,link};
 });
 const glass=new T.MeshPhysicalMaterial({color:0x9feef3,metalness:.18,roughness:.21,emissiveIntensity:.3});
 const motes=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),glass,88);
 const tmp=new T.Object3D();
 motes.frustumCulled=false;root.add(motes);
 const shadow=new T.Mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:0x071826,opacity:.48,transparent:true,depthWrite:false}));
 shadow.rotation.x=-PI/2;root.add(shadow);
 const target=new T.Color();
 return {root,update(e){
   const s=sample(e),t=e.surge.clock,a=s.a;
   const fade=e.state==='dead'?1-ease(e.elapsed/.72):1;
   root.visible=fade>0;root.rotation.y=-e.heading;root.scale.y=fade;
   const mode=e.move?.element,active=e.state==='windup',element=active&&mode!=='normal'?mode:e.form;
   const mix=active?ease(e.elapsed/.34):0;
   u.tint.value.set(tints[e.form]).lerp(target.set(tints[element]),mix);
   u.fire.value=element==='fire'?1:0;u.bolt.value=element==='electric'?1:0;
   u.timer.value=t;u.charge.value=active?s.load*.53+s.surge:.02;
   u.hit.value=Math.min(.78,e.flash*5);u.opacity.value=fade;
   const r=s.r,h=s.height,y0=s.y;
   u.center.value.set(e.x,y0+h*.48,e.z);u.radius.value=Math.min(r,h);
   u.prism.value=e.form==='prism'?1-.87*mix:0;
   const hump=(angle,v)=>1+.063*Math.cos(3*angle+t*1.88+3*v)+.034*Math.sin(7*angle+v*5-3*t);
   const shape=(ang,v)=>{
     const f=Math.sqrt(Math.max(0,1-(2*v-1)**2));
     const waist=(1.23-.53*v)*f**.75;
     const wave=(1-v)**3*(.052*Math.sin(11*ang+t*2)+.052*Math.cos(5*ang-2*t));
     const belt=Math.min(1,Math.abs(v-.39)*3.8);
     const volume=waist+wave*f;
     return Math.min(1,volume*(1+(hump(ang,v)-1)*belt))*contour(e,ang);
   };
   body.write((p,k,ang,v)=>{
     const w=.5-.5*Math.cos(PI*v);
     const radius=r*shape(ang,w);
     const crest=element==='fire'?.16*Math.sin(5*ang+5*w-t*3):element==='electric'?.13*Math.cos(3*ang+4*w+t):.045*Math.sin(4*ang+t);
     const crestHeight=element==='electric'?.23*Math.pow(Math.max(0,Math.cos(3*(ang-a)+.4)),5):
       element==='fire'?.18*Math.pow(Math.max(0,Math.cos(5*ang+2*t)),3):0;
     const height=h*w*(1+crest*Math.sin(w*PI)+crestHeight*Math.sin(w*PI)**.52)+.07*r*(1-w)*Math.sin(PI*w)**3;
     const bend=h*w*w*.13*Math.sin(t*3.1+e.id);
     p.setXYZ(k,Math.sin(ang)*radius+bend,Math.max(.016,height)+y0,Math.cos(ang)*radius+.1*h*w*Math.sin(t*2.76));
   });
   shadow.scale.setScalar(r*(1+.11*y0));shadow.position.y=.016;
   shadow.material.opacity=.47/(1+y0);
   arm.mesh.visible=s.arms.length>0;
   if(s.arms.length)arm.write((p,k,b,v,i)=>{
     const pts=s.arms,j=Math.min(i,pts.length-1),q=pts[j],dir=angle(pts[Math.max(0,j-1)],pts[Math.min(pts.length-1,j+1)]);
     const rad=q.r*(i===16?.015:1)*(1+.056*Math.sin(5*b+15*v+5*t));
     p.setXYZ(k,q.x-e.x+rad*Math.cos(b)*Math.cos(dir),q.y+rad*Math.sin(b),q.z-e.z-rad*Math.cos(b)*Math.sin(dir));
   });
   for(const [i,{mesh,link}] of buds.entries()){
     const q=s.orbs[i];mesh.visible=!!q&&q.r>.015;link.mesh.visible=mesh.visible&&q.thread;
     if(!mesh.visible)continue;
     mesh.position.set(q.x-e.x,q.y,q.z-e.z);mesh.scale.set(q.r,q.r*(q.thread?.86:1),q.r);
     if(link.mesh.visible){
       // A stretched neck loses cross-section and bows under its own weight.
       const length=dist(e,q),dir=angle(e,q),dx=Math.cos(dir),dz=-Math.sin(dir);
       link.write((p,k,b,u)=>{
         const sag=Math.sin(PI*u),neck=.36/Math.sqrt(1+length*13*sag*sag);
         const side=neck*Math.cos(b)+.094*sag*Math.sin(8*u+3*t+i);
         const y=.46-.29*sag+.046*sag*Math.cos(t*4+u*14)+neck*Math.sin(b);
         p.setXYZ(k,mesh.position.x*u+dx*side,y,mesh.position.z*u+dz*side);
       });
     }
   }
   glass.color.copy(u.tint.value).lerp(target.set(0xffffff),.53);glass.emissive.copy(u.tint.value);
   for(let i=0;i<88;i++){
     const b=i*2.4+t*.23,v=.47+.37*Math.sin(t*.82+i*1.735),d=r*shape(b,v)*(.97+.07*Math.sin(i*71+t));
     tmp.position.set(d*Math.sin(b),y0+h*v,d*Math.cos(b));
     const l=(.007+.018*Math.sin(i*26)**4)*r;
     tmp.scale.set(l,l*(element==='electric'?2.6:1),l);
     tmp.updateMatrix();motes.setMatrixAt(i,tmp.matrix);
   }
   motes.instanceMatrix.needsUpdate=true;
 }};
}
