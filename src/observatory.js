import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {atlas,lathe,modelParts,surface} from './celestial-model.js';

const tau=2*Math.PI;
export function mountainSky(map){
 // Mirrored longitude and a feathered zenith keep both ends of the panorama closed.
 const sky=new T.Mesh(new T.SphereGeometry(76,80,48),new T.ShaderMaterial({
  uniforms:{panorama:{value:map},tint:{value:new T.Color()}},side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;uniform sampler2D panorama;uniform vec3 tint;
   void main(){
    vec2 p=vec2(1.-abs(2.*v.x-1.),(v.y-.5)*2.75+.65);
    vec3 col=texture2D(panorama,p).rgb;
    col=mix(col,vec3(.006,.028,.065),smoothstep(.92,1.05,p.y));
    col=mix(vec3(.43,.53,.62),col,smoothstep(-.08,.17,p.y));
    gl_FragColor=vec4(col*tint,1.);
    #include <colorspace_fragment>
   }`
 }));
 sky.name='万峰云海';sky.rotation.y=-.34;sky.renderOrder=-20;return sky;
}

export function createObservatory(scene){
 const group=new T.Group(),masonry=new T.Group(),textures=atlas();
 group.name='云阙观星台';group.visible=false;scene.add(group);group.add(masonry);
 masonry.userData.cameraOcclusion=false;
 masonry.add(mountainSky(textures.load('peaks')));
 const dial=textures.load('dial');
 const floor=new T.Mesh(new T.CircleGeometry(11.1,192),surface('#c3cddd',.16,.62,{map:dial,bumpMap:dial,bumpScale:.033}));
 floor.name='二十八宿石盘';floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;masonry.add(floor);
 const slate=surface('#454654',.21,.69),stone=surface('#92867b',.09,.82);
 const bronze=surface('#835636',.51,.42),brass=surface('#e4aa57',.48,.33),ink=surface('#213439',.36,.51);
 const red=surface('#8d2e20'),glow=surface('#ffd691',0,.55,{emissive:0xff882b,emissiveIntensity:2.6});
 for(const [mat,tint] of [[stone,'#ddd9cd'],[slate,'#686c7d']]){
  mat.color.set(tint);mat.map=dial;mat.bumpMap=dial;mat.bumpScale=.028;
 }
 const deck=modelParts();
 deck.part(slate,lathe([[0,-1.6],[10.5,-1.6],[11.45,-.65],[13.15,-.56],[13.15,-.37],[12.95,-.25],[11,-.25],[11,-.025],[0,-.025]],192));
 for(const [r,y,t] of [[11.09,.002,.024],[11.18,-.016,.024],[12.93,-.23,.035],[13.14,-.46,.065]]){
  deck.part(brass,new T.TorusGeometry(r,t,6,192).rotateX(Math.PI/2),0,y,0);
 }
 for(let i=0;i<72;i++){
  const a=i*tau/72;
  for(const [radius,height,y,m] of [[11.63,.19,-.108,stone],[12.54,.12,-.193,slate]]){
   deck.part(m,new T.BoxGeometry(2*radius*Math.tan(Math.PI/72)-.018,height,.89).translate(0,y,radius).rotateY(a));
  }
  deck.part(brass,new T.BoxGeometry(.035,.012,i%3?.14:.41).translate(0,-.006,11.52).rotateY(a));
 }
 // Four roofed gateways stand beyond the playable terrace.
 for(let i=0;i<4;i++){
  const angle=i*Math.PI/2;
  const place=(m,g,x,y,z=20)=>deck.part(m,g.translate(x,y,z).rotateY(angle));
  const bar=(m,w,h,d,x,y)=>place(m,new T.BoxGeometry(w,h,d),x,y);
  place(slate,new T.BoxGeometry(8.5,.7,4.1),0,-.98);
  place(stone,new T.BoxGeometry(8.8,.24,4.4),0,-.56);
  place(slate,lathe([[0,-22],[2.1,-22],[2.9,-9],[3.65,-2],[4.1,-1.12],[0,-1.12]],10),0,0);
  for(const side of [-1,1]){
   const x=side*2.52;
   for(let j=0;j<6;j++){
    const z=13+j*1.7,h=-.19-Math.min(3,j)*.06;
    place(slate,new T.BoxGeometry(.29,.93,.29),x,h+.39,z);
    place(brass,new T.BoxGeometry(.325,.054,.325),x,h+.82,z);
    place(stone,new T.OctahedronGeometry(.197).scale(1,1.52,1),x,h+1.01,z);
   }
   for(const h of [.045,.345])place(red,new T.BoxGeometry(.13,.105,8.52).rotateX(.027),x,h,17.26);
   place(bronze,new T.BoxGeometry(.15,.12,4.2),side*3.95,-.42,20);
  }
  for(let j=0;j<11;j++){
   place(stone,new T.BoxGeometry(5,.32,.55),0,-.4-j*.02,12.68+j*.51);
  }
  for(const side of [-1,1]){
   place(slate,new T.BoxGeometry(.28,.46,5.9),side*2.52,-.37,15.34);
   const x=side*3.25;
   place(slate,lathe([[0,-5],[.6,-5],[.6,.4],[.46,.55],[.42,.94],[.32,1],[0,1]],8),x,0);
   place(red,new T.CylinderGeometry(.21,.31,4.3,12),x,2.71);
   for(const h of [.97,1.24,3.69,4.26])place(brass,new T.CylinderGeometry(.32,.32,.095,12),x,h);
   for(let j=0;j<3;j++)bar(ink,1+j*.5,.18,.84+j*.44,x,4.43+j*.2);
   const lamp=side*4.48;
   place(bronze,new T.CylinderGeometry(.014,.014,.7,5),lamp,4.22);
   place(glow,new T.SphereGeometry(.21,12,9).scale(1,1.55,1),lamp,3.83);
   for(const h of [3.53,4.13])place(bronze,new T.CylinderGeometry(.13,.13,.09,8),lamp,h);
   place(red,new T.CylinderGeometry(.042,.073,.5,8),lamp,3.26);
  }
  bar(red,10,.25,.48,0,4.25);bar(brass,10.1,.055,.52,0,4.12);
  bar(ink,7,.22,.43,0,3.66);bar(ink,1.26,1.22,.67,0,4.17);
  place(brass,new T.TorusGeometry(.43,.035,6,36),0,4.19,19.65);
  place(brass,new T.OctahedronGeometry(.34).scale(.7,1,.2),0,4.19,19.64);
  for(const side of [-1,1]){
   const g=new T.PlaneGeometry(11,1,48,10),attr=g.attributes.position;
   for(let j=0;j<attr.count;j++){
    const x=attr.getX(j),v=attr.getY(j)+.5;
    attr.setXYZ(j,x*(1-.13*v),4.9+v*v*1.46+Math.pow(x/5.5,6)*(.97-.57*v),side*1.7*(1-v));
   }
   g.computeVertexNormals();ink.side=T.DoubleSide;place(ink,g,0,0);
   for(let j=0;j<=48;j++){
    const x=11*(j/48-.5),lift=Math.pow(x/5.5,6);
    const pts=[0,.33,.66,1].map(v=>new T.Vector3(x*(1-.13*v),4.9+v*v*1.46+lift*(.97-.57*v),side*1.7*(1-v)));
    place(j%12===0?bronze:slate,new T.TubeGeometry(new T.CatmullRomCurve3(pts),4,.044,4),0,0);
   }
  }
  bar(bronze,9.85,.20,.24,0,6.44);
  for(const s of [-1,1])place(brass,new T.OctahedronGeometry(.24).scale(.8,2,.8),s*4.9,6.7);
 }
 deck.build(masonry,'云阶与四方天门');
 for(const child of masonry.children){
  child.castShadow=false;
  if(child.material!==slate&&child.material!==stone)continue;
  const {position:p,uv,normal:n}=child.geometry.attributes;
  for(let i=0;i<p.count;i++){
   const horizontal=Math.abs(n.getY(i))>.6;
   const x=horizontal||Math.abs(n.getZ(i))>.6?p.getX(i):p.getZ(i);
   const y=horizontal?p.getZ(i):p.getY(i);
   uv.setXY(i,.5+x/58,.5+y/58);
  }
 }
 const ropes=modelParts();
 for(let i=0;i<12;i++){
  const rot=i*tau/12;
  const local=(mat,g,x,y,z)=>ropes.part(mat,g.translate(x,y,z).rotateY(rot));
  const cord=t=>new T.Vector3(2.98*t,.42+.56*t*t,11.85);
  const path=new T.CatmullRomCurve3([-1,-.5,0,.5,1].map(cord));
  ropes.part(red,new T.TubeGeometry(path,32,.033,6).rotateY(rot));
  for(const t of [-.83,-.61,-.38,0,.38,.61,.83]){
   const point=cord(t),x=point.x,y=point.y,z=point.z;
   local(brass,new T.SphereGeometry(.055,8,5),x,y,z);
   if(Math.abs(t)===.38||!t){
    local(bronze,new T.TorusGeometry(.084,.015,5,16),x,y-.101,z);
    local(red,new T.CylinderGeometry(.034,.061,.21,8),x,y-.28,z);
   }
  }
 }
 ropes.build(masonry,'朱绳垂穗');
 const columnParts=[];
 function repeat(name,m,parts,collision=false){
  const geo=mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g));
  if(m===stone||m===slate){
   const uv=geo.attributes.uv;
   for(let i=0;i<uv.count;i++)uv.setXY(i,.23+.1*uv.getX(i),.27+.06*uv.getY(i));
  }
  const mesh=new T.InstancedMesh(geo,m,12);mesh.name=name;
  mesh.userData.cameraFadeGroup='arena-pillars';mesh.userData.cameraCollision=collision;
  for(let i=0;i<12;i++){
   const angle=(i+.5)*tau/12;
   mesh.setMatrixAt(i,new T.Matrix4().makeRotationY(angle).multiply(new T.Matrix4().makeTranslation(0,0,12.26)));
  }
  mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);columnParts.push(mesh);
 }
 const radial=(n,make)=>Array.from({length:n},(_,i)=>make(i).rotateY(i*tau/n));
 const band=(r,y,t)=>new T.TorusGeometry(r,t,6,32).rotateX(Math.PI/2).translate(0,y,0);
 repeat('玉阶须弥座',slate,[lathe([[0,-.23],[.57,-.23],[.57,.01],[.5,.09],[.49,.18],[.38,.31],[.49,.37],[.49,.46],[0,.46]],8)],true);
 repeat('云纹圆角石柱',stone,[lathe([[0,.41],[.38,.41],[.38,.56],[.28,.68],[.24,1.34],[.3,1.48],[.37,1.5],[.37,1.6],[0,1.6]],12)],true);
 repeat('鎏金束腰',brass,[band(.385,.5,.021),band(.303,.66,.024),band(.276,1.39,.025),band(.38,1.55,.028)]);
 repeat('铜叶',bronze,radial(8,()=>new T.OctahedronGeometry(.12).scale(.56,2.8,.27).translate(0,1,.264)));
 repeat('莲台',ink,[lathe([[0,1.58],[.38,1.58],[.46,1.67],[.46,1.75],[.36,1.79],[.32,1.87],[0,1.87]],8)]);
 repeat('琥珀灯芯',glow,[lathe([[0,1.86],[.235,1.86],[.295,2.34],[0,2.34]],8)]);
 repeat('灯窗棂',bronze,radial(8,()=>new T.BoxGeometry(.032,.54,.047).rotateX(.12).translate(0,2.1,.27)));
 repeat('灯罩金边',brass,[band(.248,1.9,.02),band(.292,2.29,.02),band(.406,2.425,.021)]);
 repeat('八角飞檐',ink,[lathe([[0,2.32],[.36,2.32],[.52,2.415],[.5,2.47],[.29,2.53],[.11,2.69],[0,2.69]],8)]);
 repeat('宝顶',brass,[lathe([[0,2.64],[.109,2.64],[.09,2.71],[.12,2.79],[.08,2.87],[0,3.04]],12)]);
 const halo=new T.InstancedMesh(new T.PlaneGeometry(2.7,2.7),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`varying vec2 p;void main(){
   p=uv*2.-1.;vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
   c.xy+=position.xy;c.z+=.31;gl_Position=projectionMatrix*c;
  }`,
  fragmentShader:`varying vec2 p;void main(){
   float r=length(p);
   gl_FragColor=vec4(1.,.52,.12,.4*exp(-r*4.)*(1.-smoothstep(.6,1.,r)));
   #include <tonemapping_fragment>
  }`
 }),12);
 for(let i=0;i<12;i++){
  const a=(i+.5)*tau/12;
  halo.setMatrixAt(i,new T.Matrix4().makeTranslation(12.26*Math.sin(a),2.1,12.26*Math.cos(a)));
 }
 halo.userData.cameraFadeGroup='arena-pillars';halo.userData.cameraHull=[];group.add(halo);
 return {group,columnParts,ready:textures.ready()};
}
