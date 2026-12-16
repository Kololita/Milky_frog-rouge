import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {MOLTEN_POOL,FOUNDRY_CONTROL_ANGLES} from './cooling.js';

// Bake the local transforms and colours once. One opaque draw per assembly;
// camera fading never changes a shared material belonging to another valve.
function assembly(parent,name,lit=true){
 const parts=[];
 function add(g,color,x,y,z,rx=0,ry=0,rz=0){
  g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z);
  const count=g.getAttribute('position').count;
  const rgb=new Float32Array(count*3),tint=new T.Color(color);
  for(let i=0;i<count;i++)tint.toArray(rgb,i*3);
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  parts.push(g);
 }
 function box(c,x,y,z,w,h,d,ry=0,rz=0){add(new T.BoxGeometry(w,h,d),c,x,y,z,0,ry,rz);}
 function tube(c,x,y,z,r,h,rx=0,rz=0,n=16){add(new T.CylinderGeometry(r,r,h,n),c,x,y,z,rx,0,rz);}
 function ring(c,x,y,z,r,th,rx=0,ry=0,n=32){add(new T.TorusGeometry(r,th,6,n),c,x,y,z,rx,ry);}
 function finish(){
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  const material=lit?new T.MeshPhongMaterial({vertexColors:true,specular:0x382e22,shininess:24}):
   new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const mesh=new T.Mesh(geometry,material);mesh.name=name;
  mesh.receiveShadow=lit;parent.add(mesh);
  return mesh;
 }
 return {add,box,tube,ring,finish};
}
const steel=0x555658,bronze=0x784325,brass=0x9b6941,iron=0x383736,red=0xb43320;
const pi=Math.PI;
function fasteners(batch,y,r,n,size,c){
 for(let i=0;i<n;i++){
  const a=i*2*pi/n;
  batch.tube(c,Math.sin(a)*r,y,Math.cos(a)*r,size,.032,0,0,6);
 }
}
export function buildValve(group){
 const body=assembly(group,'ValveBody'),cap=assembly(group,'ValveIntact'),crack=assembly(group,'ValveBroken');
 body.box(steel,0,.065,0,.7,.13,.64);
 for(const x of [-.27,.27])for(const z of [-.24,.24])body.tube(brass,x,.142,z,.038,.035,0,0,6);
 body.tube(bronze,0,.47,0,.192,.7);
 for(const y of [.18,.27,.74,.8])body.tube(y===.74?steel:brass,0,y,0,.23,.045);
 for(const y of [.21,.835])fasteners(body,y,.208,8,.021,iron);
 body.tube(iron,0,.47,.27,.066,.35,pi/2);
 body.ring(red,0,.47,.404,.246,.028);
 for(let i=0;i<3;i++)body.box(red,0,.47,.404,.47,.027,.031,0,i*pi/3);
 body.tube(brass,0,.47,.427,.065,.087,pi/2);
 cap.tube(bronze,0,.955,0,.194,.30);
 cap.add(new T.SphereGeometry(.198,16,8),bronze,0,1.079,0);
 cap.tube(bronze,.155,1.09,0,.194,.325,0,pi/2);
 cap.tube(brass,.31,1.09,0,.222,.075,0,pi/2);
 cap.tube(steel,.36,1.09,0,.19,.04,0,pi/2);
 for(let i=0;i<6;i++){
  const a=i*pi/3;
  cap.tube(iron,.385,1.09+.156*Math.sin(a),.156*Math.cos(a),.021,.02,0,pi/2,6);
 }
 crack.tube(0x111f22,0,.833,0,.175,.04);
 crack.ring(steel,0,.86,0,.168,.021,pi/2);
 const base=body.finish(),intact=cap.finish(),broken=crack.finish();
 // A dull contact patch keeps the flange grounded even with shadows off.
 const contact=new T.Mesh(new T.PlaneGeometry(1.4,1.36).rotateX(-pi/2),
  new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`
   varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v;void main(){
    vec2 d=max(abs(v-.5)-.2,vec2(0.));
    gl_FragColor=vec4(.02,.011,.006,.56*exp(-dot(d,d)*68.));
   }`}));
 contact.position.y=.013;contact.userData.cameraOcclusion=false;group.add(contact);
 for(const part of [base,intact,broken]){
  part.userData.cameraFadeGroup='cooling-valve-'+group.id;part.castShadow=true;
 }
 broken.visible=false;
 return {intact,broken};
}

function clip(vertices,axis,dir,edge){
 const inside=v=>dir*(v[axis]-edge)>=0,result=[];
 let a=vertices.at(-1);
 for(const b of vertices){
  if(inside(a)!==inside(b))result.push(a.clone().lerp(b,(edge-a[axis])/(b[axis]-a[axis])));
  if(inside(b))result.push(b);
  a=b;
 }
 return result;
}
function deck(parent,map){
 const circle=Array.from({length:120},(_,i)=>new T.Vector2(10.75*Math.cos(i*pi/60),10.75*Math.sin(i*pi/60)));
 const plates=[],pins=assembly(parent,'沉头螺栓');
 for(let x=-12;x<12;x+=4)for(let z=-12;z<12;z+=4){
  let v=circle;
  for(const [axis,base] of [['x',x],['y',z]]){
   v=clip(clip(v,axis,1,base+.15),axis,-1,base+3.85);
  }
  if(v.length<3)continue;
  const plate=new T.ExtrudeGeometry(new T.Shape(v),{depth:.225,bevelSegments:1,bevelThickness:.012,bevelSize:.012});
  plate.rotateX(-pi/2).translate(0,-.237,0);
  plates.push(plate);
  for(const a of [.34,3.66])for(const b of [.34,3.66]){
   if(Math.hypot(x+a,z+b)<10.67)pins.tube(0x988672,x+a,.003,z+b,.061,.012,0,0,6);
  }
 }
 pins.finish();
 const metal=mergeGeometries(plates);
 plates.forEach(g=>g.dispose());
 const tex=metal.attributes.uv,pos=metal.attributes.position;
 for(let i=0;i<tex.count;i++)tex.setXY(i,pos.getX(i)*.25,pos.getZ(i)*.25);
 const mat=new T.MeshPhongMaterial({map,color:0x939698,specular:0x131416,shininess:17});
 mat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 tile=fract(vMapUv);
   float rim=min(min(tile.x,tile.y),min(1.-tile.x,1.-tile.y));
   diffuseColor.rgb*=.62+.38*smoothstep(.035,.09,rim);
   float worn=texture2D(map,vMapUv*4.3).r;
   diffuseColor.rgb*=.83+.48*worn;
  `);
 };
 const tiles=new T.Mesh(metal,mat);tiles.receiveShadow=true;tiles.name='raised-floor-slab';parent.add(tiles);
 const sump=new T.Mesh(new T.CircleGeometry(11.6,96).rotateX(-pi/2),new T.MeshBasicMaterial({color:0x162125}));
 sump.position.y=-.19;parent.add(sump);
}
function shell(root,maps){
 const walls=[],flags=[],fixtures=assembly(root,'窗格、环管和检修走道'),glass=assembly(root,'铸铁壁灯',false);
 const wallWidth=22.9*Math.tan(pi/24)+.025;
 for(let i=0;i<24;i++){
  const a=i*pi/12,s=Math.sin(a),c=Math.cos(a);
  const at=(r,x,y)=>[s*r+c*x,y,c*r-s*x];
  const panel=(w,h,x,y)=>walls.push(new T.BoxGeometry(w,h,.35,4,5,1).rotateY(a).translate(...at(11.45,x,y)));
  if(i%3===0){
   const w=wallWidth*.38;
   panel(wallWidth,2.55,0,1.025);panel(wallWidth,1.6,0,5.9);
   for(const sign of [-1,1]){
    panel((wallWidth-w)/2,2.8,sign*(wallWidth+w)/4,3.7);
    fixtures.box(iron,...at(11.21,sign*w/2,3.7),.075,2.91,.13,a);
    fixtures.box(steel,...at(11.21,0,3.7+sign*1.4),w+.12,.08,.18,a);
   }
   for(const x of [-.21,.21])fixtures.box(iron,...at(11.24,x,3.7),.036,2.8,.045,a);
   for(const y of [3.06,4.27])fixtures.box(iron,...at(11.24,0,y),w,.043,.045,a);
  }else panel(wallWidth,6.95,0,3.225);
  if(i%3===1){
   fixtures.box(iron,...at(11.12,0,3.1),.35,.83,.13,a);
   glass.box(0xffedbd,...at(11.015,0,3.1),.225,.56,.11,a);
   for(const dy of [-.29,0,.29])fixtures.box(brass,...at(10.94,0,3.1+dy),.28,.04,.05,a);
   for(const dx of [-.1,.1])fixtures.box(iron,...at(10.94,dx,3.1),.026,.59,.04,a);
  }
  fixtures.box(steel,...at(11.21,wallWidth/2-.02,3.25),.10,6.5,.14,a);
  for(const [r,y,h,col] of [[11.12,.61,.058,brass],[11.18,.13,.085,steel],[11.19,2.04,.05,bronze],[11.19,2.17,.05,bronze],[11.18,5.53,.16,iron]]){
   fixtures.box(col,...at(r,0,y),wallWidth,h,.07,a);
  }
  for(const y of [.33,1.04,1.8,2.66,3.55,4.38,5.12]){
   fixtures.box(iron,...at(11.12,wallWidth/2-.02,y),.06,.06,.05,a);
  }
  if([2,11,20].includes(i)){
   const flag=new T.PlaneGeometry(1.16,2.32,12,8),v=flag.attributes.position;
   for(let j=0;j<v.count;j++){
    v.setZ(j,.037*Math.cos(v.getX(j)*13));
    if(v.getY(j)<-1)v.setY(j,v.getY(j)+.18*(1-Math.abs(v.getX(j))/.58));
   }
   flags.push(flag.rotateY(a+pi).translate(...at(11,0,3.6)));
   fixtures.box(brass,...at(11,0,4.78),1.37,.05,.06,a);
  }
 }
 // Bake the lamp washes into the wall vertices instead of eight area lights.
 const wallGeo=mergeGeometries(walls),pos=wallGeo.attributes.position;
 const light=new Float32Array(pos.count*3);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i),a=Math.atan2(x,z);
  const window=.5+.5*Math.cos(8*a),lamp=.5+.5*Math.cos(8*(a-pi/12));
  const heat=Math.exp(-.083*((x+7)**2+(z-3)**2));
  const level=.96+.54*Math.sin(y*.49)+.6*window+.42*lamp;
  light.set([level+2.1*heat,level+.68*heat,level+.17*window],3*i);
 }
 wallGeo.setAttribute('color',new T.BufferAttribute(light,3));
 const wall=new T.Mesh(wallGeo,new T.MeshBasicMaterial({map:maps.iron,vertexColors:true,toneMapped:false}));
 wall.name='foundry-wall-section';root.add(wall);
 root.add(new T.Mesh(mergeGeometries(flags),new T.MeshBasicMaterial({map:maps.flag,color:0xbfb5a6,toneMapped:false})));
 const outside=new T.Mesh(new T.CylinderGeometry(14,14,13,48,1,true),new T.MeshBasicMaterial({map:maps.sky,side:T.BackSide,fog:false,color:0xabbacf}));
 outside.position.y=3;root.add(outside);
 const roof=new T.Mesh(new T.ConeGeometry(11.75,2.1,24,1,true),new T.MeshBasicMaterial({color:0x251e1b,side:T.BackSide}));
 roof.position.y=7.55;root.add(roof);
 fixtures.tube(iron,0,7,0,.08,2.6);
 fixtures.add(new T.CylinderGeometry(.26,.71,.4,24),bronze,0,5.82,0);
 glass.tube(0xffedc3,0,5.59,0,.61,.09);
 fixtures.finish();glass.finish();
}
function controls(root){
 for(const a of FOUNDRY_CONTROL_ANGLES){
  const g=new T.Group();root.add(g);g.position.set(Math.sin(a)*10.65,0,Math.cos(a)*10.65);g.rotation.y=a;
  const b=assembly(g,'双表控制柜');
  b.box(0x654630,0,.65,0,.96,1.3,.64);
  b.box(iron,0,.92,-.335,.85,.53,.05);
  for(const x of [-.22,.22]){
   b.tube(brass,x,.93,-.39,.17,.07,pi/2);
   b.tube(0xe6dbb6,x,.93,-.433,.144,.019,pi/2);
   b.box(iron,x,.935,-.449,.017,.2,.014,0,.53+x);
  }
  for(const x of [-.25,0,.25])b.tube(x===0?red:iron,x,.37,-.352,.055,.06,pi/2);
  const m=b.finish();m.userData.cameraFadeGroup='foundry-control-'+g.id;
  g.userData.cameraHull=[new T.BoxGeometry(.95,1.27,.72).translate(0,.635,.04)];
 }
}
function furnace(root,clock){
 const {x,z}=MOLTEN_POOL;
 const g=new T.Group();root.add(g);g.position.set(x,0,z);
 const b=assembly(g,'蓄熔池及进料管');
 b.tube(iron,0,.29,0,2.55,.58,0,0,56);
 for(const y of [.13,.63])b.ring(bronze,0,y,0,2.48,.09,pi/2,0,64);
 for(let i=0;i<40;i++){
  const a=i*pi/20;
  b.box(i%2?0x934a2f:0x85432a,Math.sin(a)*2.355,.588,Math.cos(a)*2.355,.36,.26,.34,a);
  if(i%3===0)b.box(steel,Math.sin(a)*2.55,.37,Math.cos(a)*2.55,.084,.49,.11,a);
 }
 const hull=[new T.CylinderGeometry(2.55,2.57,.8,16).translate(0,.4,0),
  new T.BoxGeometry(4.05,.61,.61).translate(-2.1,5.75,0),new T.BoxGeometry(.65,2.18,.61).translate(-.10,4.69,0)];
 for(let i=0;i<=3;i++){
  const a=pi*(.8+i*.1);
  b.tube(steel,2.75*Math.cos(a),.51,-2.75*Math.sin(a),.045,1);
  if(i<3){
   const u=a+.05*pi,px=2.716*Math.cos(u),pz=-2.716*Math.sin(u);
   b.box(brass,px,1,pz,.93,.06,.08,u+pi/2);
   hull.push(new T.BoxGeometry(.93,.52,.14).rotateY(u+pi/2).translate(px,.74,pz));
  }
 }
 g.userData.cameraHull=hull;
 b.tube(steel,-2.1,5.75,0,.27,4.2,0,pi/2);
 b.tube(bronze,0,4.69,0,.285,2.2);
 for(const y of [3.63,3.82,5.43,5.82])b.tube(iron,0,y,0,.34,.085);
 const parts=b.finish();parts.userData.cameraFadeGroup='molten-reservoir';
 function molten(name,geo,y,vertical){
  const mat=new T.ShaderMaterial({uniforms:{clock,flow:{value:vertical}},vertexShader:`
   varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v; uniform float clock,flow;
   void main(){
    vec2 p=v*vec2(35.,31.);p.y+=clock*flow*14.;
    float n=sin(p.x+sin(p.y*.7+clock)*2.)+cos(p.y+sin(p.x*.62-clock)*2.);
    float light=mix(smoothstep(-.78,1.65,n),.92,flow*.66);
    gl_FragColor=vec4(mix(vec3(.45,.047,.004),vec3(1.,.53,.046),light),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  const part=new T.Mesh(geo,mat);part.name=name;part.position.y=y;part.userData.cameraFadeGroup='molten-reservoir';g.add(part);
 }
 molten('low-molten-reservoir',new T.CircleGeometry(2.24,64).rotateX(-pi/2),.68,0);
 molten('continuous-molten-inflow',new T.CylinderGeometry(.19,.24,2.92,16),2.14,1);
 const glow=new T.PointLight(0xff7025,17,7);glow.position.set(x,1.65,z);root.add(glow);
 return glow;
}
export function buildRoom(root,clock){
 const staticGroup=new T.Group();staticGroup.userData.cameraOcclusion=false;root.add(staticGroup);
 const loader=new T.TextureLoader(),maps={};
 let sheen=1;
 function setSheen(quality){
  sheen=({low:.36,medium:.65,high:1})[quality]??1;
  const floor=staticGroup.getObjectByName('raised-floor-slab');
  if(floor)floor.material.specular.set(0x131416).multiplyScalar(sheen);
 }
 const ready=Promise.all(Object.entries({floor:'worn-steel-floor',iron:'aged-iron-albedo',sky:'steelworks-panorama',flag:'furnace-banner'}).map(async([key,file])=>{
  const map=await loader.loadAsync('/textures/foundry/'+file+'.png');
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  if(key!=='flag')map.wrapS=map.wrapT=T.RepeatWrapping;
  if(key==='sky')map.repeat.set(3,1);
  maps[key]=map;
 })).then(()=>{deck(staticGroup,maps.floor);shell(staticGroup,maps);
  staticGroup.getObjectByName('raised-floor-slab').material.specular.multiplyScalar(sheen);});
 const glow=furnace(root,clock);controls(root);
 const lamp=new T.SpotLight(0xffefdb,330,25,1.36,.35,2);
 lamp.position.set(0,5.3,0);lamp.castShadow=true;lamp.shadow.mapSize.set(1024,1024);
 lamp.shadow.camera.near=.1;lamp.shadow.camera.far=25;lamp.shadow.normalBias=.018;lamp.shadow.bias=-.0001;
 root.add(lamp,lamp.target);
 return {ready,glow,lamp,setSheen};
}
