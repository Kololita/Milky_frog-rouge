import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GRID,SPAN} from './surge-water.js';
import {createGel} from './surge-gel.js';
import {shelves,seats,stagePose} from './surge-stage.js';
import {TAU} from './surge-shape.js';
import {createSurgeEffects} from './surge-fx.js';
const {sin,cos}=Math;
function texture(file,repeat=1){
 const t=new T.TextureLoader().load('./textures/'+file+'.webp');
 t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(repeat);t.anisotropy=4;
 return t;
}
const sized=(r,h)=>new T.CylinderGeometry(r*.87,r,h,7,2,false);
function build(root,clock){
 const sky=texture('reed-field/valley');
 const dome=new T.Mesh(new T.SphereGeometry(66,64,32),new T.MeshBasicMaterial({map:sky,side:T.BackSide,color:0xc6d6d4,fog:false,depthWrite:false}));
 dome.scale.x=-1;dome.renderOrder=-5;root.add(dome);
 const stone=(file,color,repeat)=>new T.MeshStandardMaterial({map:texture('stone-platform/'+file,repeat),color,roughness:.73});
 const bank=stone('bank-rock',0x6f796f,2),shaft=stone('mountain-slate',0x717d80,1);
 const marble=stone('slate',0x819092,6);marble.roughness=.66;
 const floor=new T.Mesh(new T.CircleGeometry(11.23,144),marble);floor.rotation.x=-Math.PI/2;
 floor.receiveShadow=true;root.add(floor);
 const lake=new T.Mesh(new T.CircleGeometry(57,80),new T.MeshStandardMaterial({map:texture('reed-field/riverbed',17),color:0x5e938c,roughness:.48}));
 lake.rotation.x=-Math.PI/2;lake.position.y=-.19;root.add(lake);
 const batches=new Map(),patina=stone('slate',0x788279,1);
 const gold=new T.MeshStandardMaterial({color:0xbfa369,roughness:.61,metalness:.38});
 const grass=new T.MeshStandardMaterial({color:0x958454,side:T.DoubleSide});
 let seed=4781;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function part(mat,g,x,y,z,ry=0,rz=0,rx=0){
   const h=g.index?g.toNonIndexed():g;
   h.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z);
   if(!batches.has(mat))batches.set(mat,[]);batches.get(mat).push(h);
 }
 // Tilted columnar basalt with wind-cut ledges and a few overhanging rock bridges.
 for(let i=0;i<128;i++){
   const a=TAU*i/128,r=24+rand()*9,h=2+rand()*5+Math.pow(.5+.5*sin(a*5+.3),2)*18;
   const g=sized(1.4+rand()*2.9,h),p=g.attributes.position;
   for(let j=0;j<p.count;j++){
     const x=p.getX(j),z=p.getZ(j),y=p.getY(j);
     p.setY(j,y+.4*x+.36*sin(z*2));p.setX(j,x+.24*sin(3*z+y));
   }
   g.computeVertexNormals();part(shaft,g,r*sin(a),h/2-1,r*cos(a),a,rand()*.39-.2);
 }
 for(let i=0;i<280;i++){
   const a=i*2.4,r=11.34+rand()**2*9.4,L=(r-11)*.28+.14;
   part(bank,new T.DodecahedronGeometry(L,1).scale(1,rand()+.34,1),r*sin(a),-.16,r*cos(a),a,a*.43);
 }
 for(let i=0;i<68;i++){
   const a=rand()*TAU,r=11.6+rand()*3;
   for(let j=0;j<21;j++){
     const h=.27+rand()*.85;
     part(grass,new T.ConeGeometry(.024,h,3),r*sin(a)+rand()*.76,h*.46-.12,r*cos(a)+rand()*.76,a,.1+rand()*.5);
   }
 }
 for(const radius of [10.53,10.63,11.01]){
   part(gold,new T.TorusGeometry(radius,.031,6,124),0,-.021,0,0,0,Math.PI/2);
 }
 for(let j=0;j<48;j++){
   const a=j*TAU/48;
   part(patina,new T.BoxGeometry(1.37,.22,.47),10.87*sin(a),-.1,10.87*cos(a),a);
   if(j%4===0)part(gold,new T.BoxGeometry(.17,.029,.63),10.33*sin(a),-.009,10.33*cos(a),a);
 }
 const fallMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{
   flow:{value:texture('stone-platform/cascade')},froth:{value:texture('stone-platform/waterfall-foam')},clock},
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v;uniform float clock;uniform sampler2D flow,froth;
   void main(){
     float thread=texture2D(flow,vec2(v.x,v.y+.33*clock)).g;
     float mist=texture2D(froth,vec2(v.x*2.,v.y*2.+clock*.52)).g;
     float edge=smoothstep(.0,.21,min(v.x,1.-v.x)+.051*mist);
     gl_FragColor=vec4(mix(vec3(.23,.37,.41),vec3(.83,.92,.87),.12+thread*.86),edge*(.29+.39*thread+.24*mist));
     #include <colorspace_fragment>
   }`});
 for(let i=0;i<6;i++){
   const a=TAU*i/6+.31,r=18.5,x=r*sin(a),z=r*cos(a),h=5+rand()*4;
   const curtain=new T.Mesh(new T.PlaneGeometry(5.7,h),fallMaterial);
   curtain.position.set(x,h/2-.15,z);curtain.rotation.y=a;root.add(curtain);
   part(bank,new T.BoxGeometry(6.7,.73,4),x+sin(a)*2,h-.38,z+cos(a)*2,a);
   for(const side of [-1,1]){
     const b=a+side*.17,top=h+rand()*2;
     part(shaft,sized(1.3,top),r*sin(b),top/2-.19,r*cos(b),b,.12*side);
     const c=a+side*.32,d=14.55,y=1.96+rand()*2.2;
     part(patina,sized(.57,y),d*sin(c),y/2,d*cos(c),c,.04*side);
     part(gold,new T.CylinderGeometry(.56,.58,.096,9),d*sin(c),y-.24,d*cos(c),c);
     part(patina,new T.BoxGeometry(1.3,.34,1.32),d*sin(c),y,d*cos(c),c);
   }
 }
 // The off-court bodies are scenery: never targetable, never extra HP.
 const cast=seats.map((key,i)=>{
   if(shelves[key]){
     const {x,y,z}=shelves[key],r=i?1.43:1.67;
     part(shaft,sized(r,y+.5),x,(y-.5)/2,z,.08*i);
     part(bank,new T.CylinderGeometry(r,r*.9,.31,12),x,y-.16,z);
     part(gold,new T.TorusGeometry(r*.89,.028,5,48),x,y+.004,z,0,0,Math.PI/2);
   }
   const group=new T.Group();root.add(group);
   const view=createGel(group),actor={staged:true,form:key,id:i,massRadius:[1.43,1.1,1.02,1.56][i],
    flash:0,state:'idle',heading:Math.PI,gel:new Float32Array(32)};
   return s=>{
     const pose=stagePose(s,key);
     group.visible=!!pose&&pose.size>.003;if(!group.visible)return;
     const {size,squash}=pose,base=size/Math.sqrt(squash);
     group.scale.set(base,size*squash,base);
     group.position.set(pose.x,pose.y,pose.z);
     group.rotation.y=actor.heading=Math.PI;
     actor.surge=s;view.update(actor);
   };
 });
 for(const [m,items] of batches){
   const mesh=new T.Mesh(mergeGeometries(items),m);mesh.receiveShadow=true;root.add(mesh);
 }
 const drops=new T.BufferGeometry(),dust=[];
 for(let i=0;i<1250;i++){
   const a=TAU*(i%6)/6+.31+(rand()-.5)*.28,r=16.3+rand()*2;
   dust.push(r*sin(a),rand()**3*1.8,r*cos(a));
 }
 drops.setAttribute('position',new T.Float32BufferAttribute(dust,3));
 const spray=new T.Points(drops,new T.PointsMaterial({color:0xe9fffe,size:.063,transparent:true,opacity:.39,depthWrite:false}));
 root.add(spray);
 const layer=waterLayer(root,clock,sky,marble.map),fx=createSurgeEffects(root);
 return (b,hero)=>{spray.position.y=.09*sin(clock.value*4);layer(b.surge.water);for(const show of cast)show(b.surge);fx(b,hero);};
}
function waterLayer(parent,clock,sky,slate){
 const impacts=Array.from({length:8},()=>new T.Vector4(0,0,-10,0));
 const bits=new Float32Array(GRID*GRID*4),mask=new T.DataTexture(bits,GRID,GRID,T.RGBAFormat,T.FloatType);
 mask.needsUpdate=true;
 const ground=new T.Mesh(new T.PlaneGeometry(SPAN,SPAN),new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{mask:{value:mask},clock,sky,slate:{value:slate},impacts:{value:impacts}},
  vertexShader:`varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader:`uniform sampler2D mask,sky,slate;uniform vec4 impacts[8];uniform float clock;varying vec3 w;
   vec4 field(ivec2 p){
     vec4 t=texelFetch(mask,clamp(p,ivec2(0),ivec2(111)),0)-clock;
     return vec4(smoothstep(.0,.42,t.x),max(vec3(0.),t.yzw));
   }
   void main(){
    vec2 cell=(w.xz/22.4+.5)*112.-.5;
    ivec2 p=ivec2(floor(cell));vec2 f=fract(cell);
    vec4 a=field(p),b=field(p+ivec2(1,0)),c=field(p+ivec2(0,1)),d=field(p+ivec2(1,1));
    vec4 v=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
    float charge=max(max(a.y,b.y),max(c.y,d.y));
    float electric=smoothstep(.014,.59,v.y/max(charge,.001));
    vec2 remaining=max(max(a.zw,b.zw),max(c.zw,d.zw));
    vec2 coverage=smoothstep(vec2(.14),vec2(.82),v.zw/max(remaining,vec2(.0001)));
    float fieldTime=remaining.x,heat=remaining.y;
    if(v.x<.07&&charge<.001&&max(fieldTime,heat)<=0.)discard;
    vec2 q=w.xz;
    float t=clock;
    // Thin water over the original slate. Short-lived ring normals cross
    // at overlaps. Evaporation and electric warnings still use the same mask.
    vec2 flow=vec2(.021,-.013)*t;
    vec2 grit=vec2(texture2D(slate,q*.15+flow).g,texture2D(slate,q.yx*.27-flow).r);
    vec2 slope=.022*vec2(sin(q.x*5.1+q.y+1.5*t),cos(q.y*6.7-q.x*.9-1.24*t));
    slope+=.16*(grit-.18);
    for(int i=0;i<8;i++){
      vec4 splash=impacts[i];float age=t-splash.z;
      if(age<0.||age>1.6)continue;
      vec2 delta=q-splash.xy;float r=length(delta);
      float front=r-age*(splash.w+.65);
      slope+=delta/max(r,.03)*sin(front*20.)*.095*exp(-4.8*front*front)*(1.-age/1.6);
    }
    float waves=sin(q.x*7.+sin(3.*q.y+t)+t*2.)*.54+.46*cos(q.y*11.+q.x+t*3.);
    float bank=v.x+.07*waves+.16*(grit.x-.18);
    float edge=smoothstep(.16,.48,bank)*(1.-smoothstep(.48,.85,bank));
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    vec3 view=normalize(cameraPosition-w),ray=reflect(-view,n);
    float fresnel=.035+.965*pow(1.-clamp(dot(view,n),0.,1.),4.);
    vec3 reflection=texture2D(sky,vec2(atan(ray.z,ray.x)/6.283+.5,.5+asin(clamp(ray.y,-1.,1.))/3.142)).rgb;
    float sun=pow(max(dot(ray,normalize(vec3(-.4,.49,.78))),0.),110.);
    vec3 body=vec3(.012,.126,.161)+.035*grit.x;
    vec3 color=mix(body,reflection*1.18+vec3(.043,.088,.105),.22+.68*fresnel);
    color+=sun*vec3(.52,.48,.36)+edge*vec3(.079,.154,.156);
    float alpha=(.49+.26*fresnel+.17*edge)*smoothstep(.10,.56,bank);
    if(charge>0.){
      float jag=abs(fract(q.y*5.2+q.x*2.5+floor(t*12.)*.33)-.5);
      float phase=3.2*q.x+2.7*q.y+1.65*waves+1.26*jag;
      float line=pow(1.-abs(sin(phase)),8.);
      float pulse=step(charge,3.);
      float border=4.*electric*(1.-electric);
      vec3 live=mix(vec3(.162,.061,.52),vec3(.82,.89,1.),min(1.,line+.6*border+.39*pulse));
      color=mix(color,live,electric);
      alpha=mix(alpha,.8+.17*line,electric);
    }
    if(heat>0.&&coverage.y>0.){
      float coal=sin(q.x*16.+waves*4.-t*3.)*sin(q.y*17.+grit.x*14.+t*2.);
      float flame=smoothstep(.28,.94,coal);
      color=mix(color,mix(vec3(.25,.007,.001),vec3(1.,.33,.012),.21+.79*flame),coverage.y);
      alpha=mix(alpha,(.62+.34*flame)*smoothstep(0.,.2,heat)*(1.-smoothstep(2.04,2.5,heat)),coverage.y);
    }
    if(fieldTime>0.){
      float spark=pow(max(0.,1.-abs(sin(5.*q.x+4.*q.y+waves+sin(14.*q.y+t*6.)*.35))),6.);
      float surge=1.-smoothstep(.02,.21,abs(fieldTime-3.));
      float warm=step(3.,fieldTime);
      color=mix(color,vec3(.28,.14,.88)+vec3(.58,.75,.83)*(spark+surge),coverage.x*(.65-.32*electric));
      alpha=max(alpha,coverage.x*(.24+.35*spark+.32*surge+warm*.09+.32*(1.-coverage.x)));
    }
    gl_FragColor=vec4(color,alpha);
    #include <colorspace_fragment>
   }`
 }));
 ground.rotation.x=-Math.PI/2;ground.position.y=.027;ground.renderOrder=1;parent.add(ground);
 let last,rev;
 return water=>{
   if(last===water&&rev===water.version)return;
   last=water;rev=water.version;
   for(let i=0;i<GRID*GRID;i++){bits[4*i]=water.end[i];bits[4*i+1]=water.zap[i];bits[4*i+2]=water.fringe[i];bits[4*i+3]=water.heat[i];}
   let n=0;
   for(let j=water.history.length-1;j>=0&&n<impacts.length;j--){
     const [kind,x,z,r,t]=water.history[j];
     if(clock.value-t>1.6)break;
     if(kind==='water')impacts[n++].set(x,z,t,r);
   }
   while(n<impacts.length)impacts[n++].z=-10;
   mask.needsUpdate=true;
 };
}
export function createBasin(scene){
 const root=new T.Group();root.visible=false;root.userData.cameraOcclusion=false;scene.add(root);
 let update;const clock={value:0};
 return {root,setMode(on){root.visible=on;if(on&&!update)update=build(root,clock);},
  update(b,hero){if(root.visible&&b.surge){clock.value=b.surge.clock;update(b,hero);}}};
}
