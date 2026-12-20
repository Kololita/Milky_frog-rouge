import * as T from 'three';
import {sample,contour,TAU,PI,ease} from './surge-shape.js';
export const tints={water:0x0fbdcf,fire:0xff501a,electric:0x8981ff,prism:0x49c6b3,normal:0xffde9e,
 parry:0xffecb6,rock:0xcfc6b2,rain:0x99edff,steam:0xdef5ff,break:0xffce82};
let grain;
function gel(){
 if(!grain){
   grain=new T.TextureLoader().load('./textures/stone-platform/bank-rock.webp');
   grain.wrapS=grain.wrapT=T.MirroredRepeatWrapping;
 }
 return new T.ShaderMaterial({
   uniforms:{grain:{value:grain},tint:{value:new T.Color()},fire:{value:0},bolt:{value:0},timer:{value:0},
     charge:{value:0},hit:{value:0},face:{value:1},blink:{value:1},prism:{value:0}},
   vertexShader:`
     varying vec3 norm,w;varying vec2 skin;
     void main(){
       vec4 p=modelMatrix*vec4(position,1.);
       norm=mat3(modelMatrix)*normal;w=p.xyz;skin=uv;
       gl_Position=projectionMatrix*viewMatrix*p;
     }`,
   fragmentShader:`
     uniform vec3 tint;uniform sampler2D grain;
     uniform float timer,charge,hit,face,blink,fire,bolt,prism;
     varying vec3 norm,w;varying vec2 skin;
     float sat(float v){return clamp(v,0.,1.);}
     void main(){
       vec3 n=normalize(norm),eye=normalize(cameraPosition-w);
       vec3 key=normalize(vec3(-.58,.88,.42));
       vec3 ref=reflect(-eye,n);
       float h=.5-.5*cos(skin.y*3.14159),a=(skin.x-.5)*6.283185;
       float edge=1.-sat(dot(n,eye)),top=sat(dot(n,key)*.5+.5);
       float t=timer*.94;
       // Scattered light in the skirt, with a dense, dark centre and a cool skylight.
       float skirt=exp(-28.*pow(abs(h-.22+.027*sin(5.*a+t)),2.));
       vec2 st=vec2(a*.159155,h);
       float fleck=texture2D(grain,st*vec2(2.,.63)+vec2(.36+.04*sin(t),-t*.043)).r;
       float flow=sin(3.*a+9.*h+1.3*sin(2.*a-4.*h+t)+t);
       vec3 hue=mix(tint,mix(vec3(.65,.14,.026),vec3(.23,.11,.68),.5+.5*flow),prism*.64);
       float veil=.5+.5*sin(17.*h+flow*1.6+.9*sin(4.*a+2.*t)-2.*t);
       float hot=fire*(.14+.48*skirt+.3*veil*veil);
       float field=abs(veil-.57+.07*sin(29.*a+5.*t));
       float arcs=bolt*(1.-smoothstep(.0,.077,field))*(1.-h)*(.09+.55*charge);
       float density=.61+.63*fleck+.18*flow;
       vec3 color=hue*(.072+.17*top+.45*skirt+.22*veil*skirt+.47*edge+charge*(.15+skirt))*density;
       color+=hue*(.1+.45*skirt)*smoothstep(.47,.65,fleck);
       color+=vec3(1.,.27,.02)*hot*(.23+charge)+vec3(.46,.63,1.)*arcs;
       color+=vec3(.27,.37,.48)*pow(sat(ref.y),3.)*.22;
       color+=mix(hue,vec3(.72,.92,1.),.53)*pow(edge,2.7)*.61;
       // Broad satin highlight with a small reflected break in the clouds.
       float sun=sat(dot(ref,key));
       color+=vec3(1.,.93,.82)*(.18*pow(sun,9.)+.96*pow(sun,160.));
       color+=vec3(.65,.83,.99)*.33*pow(sat(dot(ref,normalize(vec3(.94,.34,-.29)))),55.);
       color*=.026+.974*smoothstep(.045,.31,h);
       if(face>.001){
         float x=abs(a)-.34,y=(h-.50)*1.52-.31*x;
         float d=length(vec2(x*6.3,y*11.0/max(.12,blink)));
         float socket=1.-smoothstep(.9,1.63,d);
         float iris=1.-smoothstep(.47,.84,d);
         vec3 gold=vec3(1.,.58,.128);
         color=mix(color,vec3(.012,.009,.02),socket*face);
         color+=face*(iris*gold*2.9+vec3(1.8,1.72,1.31)*(1.-smoothstep(.11,.51,d))+
           .23*gold*exp(-.83*d*d));
         // Suspended golden lozenge in the forehead.
         float gem=abs(a)*16.+abs(h-.701)*13.;
         color+=gold*face*(1.-smoothstep(.64,1.,gem)+.75*(1.-smoothstep(.08,.23,abs(gem-1.53))));
       }
       float opacity=face==0.?mix(.16,1.,smoothstep(1.15,3.85,distance(w,cameraPosition))):1.;
       gl_FragColor=vec4(mix(color,vec3(1.82,1.36,.88),hit),opacity);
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
     if(i===0||i===H)for(let j=l;j<=r;j++)n.setXYZ(j,0,i?1:-1,0);
   }
 }};
}
export function createGel(parent){
 const root=new T.Group();parent.add(root);
 const mat=gel(),u=mat.uniforms,body=surface(root,mat,64,36);
 const orbGeo=new T.SphereGeometry(1,32,20),orbMat=gel();
 orbMat.transparent=true;orbMat.uniforms={...u,face:{value:0}};
 const buds=Array.from({length:3},()=>{
   const mesh=new T.Mesh(orbGeo,orbMat);mesh.renderOrder=4;mesh.castShadow=true;root.add(mesh);
   return mesh;
 });
 const shadow=new T.Mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:0x071826,opacity:.48,transparent:true,depthWrite:false}));
 shadow.rotation.x=-PI/2;root.add(shadow);
 const palette={water:0x03979e,fire:0xc62c0c,electric:0x564aba,prism:0x088b88};
 const target=new T.Color();
 return {root,update(e){
   const s=sample(e),t=e.surge.clock,a=s.a;
   const fade=e.state==='dead'?1-ease(e.elapsed/.72):1;
   root.visible=fade>0;root.rotation.y=-e.heading;root.scale.y=fade;
   const mode=e.move?.element,active=e.state==='windup',element=active&&mode!=='normal'?mode:e.form;
   const mix=active?ease(e.elapsed/.34):0;
   u.tint.value.set(palette[e.form]).lerp(target.set(palette[element]),mix);
   u.fire.value=element==='fire'?1:0;u.bolt.value=element==='electric'?1:0;
   u.timer.value=t;u.charge.value=active?s.load*.53+s.surge:.02;
   u.hit.value=Math.min(.78,e.flash*5);
   const r=s.r,h=s.height,y0=s.y;
   u.prism.value=e.form==='prism'&&mode!=='normal'?1-mix:+(e.form==='prism');
   u.face.value=ease(h/r*1.8);
   u.blink.value=e.state==='dazed'?.17:1-.95*Math.pow(Math.max(0,Math.cos(t*1.55+e.id)),260);
   const ca=Math.cos(a),sa=Math.sin(a);
   const sway=.033*h*Math.sin(3*t+e.id);
   body.write((p,k,ang,v)=>{
     const w=.5-.5*Math.cos(PI*v),theta=ang-PI;
     // Round the foot into a broad bell. Only impacts disturb its silhouette.
     const waist=(w-.21)/(w<.21?.21:.79);
     const bell=Math.sqrt(Math.max(0,1-waist*waist))*(1-.22*Math.max(0,w-.27)**2);
     const radius=r*bell*contour(e,theta+a);
     const side=Math.sin(theta)*radius+sway*w*w;
     const forward=Math.cos(theta)*radius*s.stretchZ+s.lean*w*w;
     p.setXYZ(k,ca*side+sa*forward,y0+.009+h*w,ca*forward-sa*side);
   });
   shadow.scale.setScalar(r*(.91+.04*y0));shadow.position.y=.016;
   shadow.material.opacity=.37/(1+y0);
   for(const [i,mesh] of buds.entries()){
     const q=s.orbs[i];mesh.visible=!!q&&q.r>.015;
     if(!mesh.visible)continue;
     mesh.position.set(q.x-e.x,q.y,q.z-e.z);mesh.scale.set(q.r,q.r*(s.k==='divide'?.94:1),q.r);
   }
 }};
}
