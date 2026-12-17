import * as T from 'three';
import {loadModel} from './model-loading.js';
import {MOLTEN_POOL,FOUNDRY_CONTROL_ANGLES} from './cooling.js';
import {wetSteel,drainWater} from './warden-water.js';

function molten(clock,vertical){
 return new T.ShaderMaterial({
  uniforms:{clock,vertical:{value:vertical}},
  vertexShader:`
   varying vec2 v;
   void main(){
    v=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 v;
   uniform float clock,vertical;
   void main(){
    vec2 p=(v-.5)*vec2(24.,30.);
    float r=length(p);
    p+=vertical*vec2(0.,14.*clock);
    float current=sin(p.x*.93+sin(p.y+clock)*.86)+cos(p.y*.78+sin(.7*p.x-clock));
    float crust=smoothstep(-1.1,1.65,current+.3*sin(3.*r-clock*4.));
    float heat=mix(crust,.92,vertical*.66+(1.-vertical)*.75*exp(-r*.48));
    gl_FragColor=vec4(mix(vec3(.38,.025,.002),vec3(1.,.56,.058),heat),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
}
function crucible(root,shell,clock){
 const {x,z}=MOLTEN_POOL;
 const tank=new T.Group();root.add(tank);tank.position.set(x,0,z);
 tank.userData.cameraHull=[
  new T.CylinderGeometry(2.55,2.57,.8,16).translate(0,.4,0),
  new T.BoxGeometry(4.05,.61,.61).translate(-2.1,5.75,0),
  new T.BoxGeometry(.65,2.18,.61).translate(-.10,4.69,0)
 ];
 for(let i=0;i<3;i++){
  const a=Math.PI*(.85+i*.1);
  tank.userData.cameraHull.push(new T.BoxGeometry(.93,.52,.14).rotateY(a+Math.PI/2)
   .translate(2.716*Math.cos(a),.74,-2.716*Math.sin(a)));
 }
 const pool=new T.Mesh(new T.CircleGeometry(2.24,64).rotateX(-Math.PI/2),molten(clock,0));
 pool.position.y=.68;pool.name='low-molten-reservoir';
 const feed=new T.Mesh(new T.CylinderGeometry(.19,.24,2.92,20),molten(clock,1));
 feed.position.y=2.14;feed.name='continuous-molten-inflow';
 tank.add(shell,pool,feed);
 for(const part of tank.children)part.userData.cameraFadeGroup='molten-reservoir';
}
function lightRig(root){
 const lamp=new T.SpotLight(0xffefdb,330,25,1.36,.35,2);
 lamp.position.set(0,5.3,0);lamp.castShadow=true;lamp.shadow.mapSize.set(1024,1024);
 lamp.shadow.camera.near=.1;lamp.shadow.camera.far=25;lamp.shadow.normalBias=.018;lamp.shadow.bias=-.0001;
 const glow=new T.PointLight(0xff7025,17,7);
 glow.position.set(MOLTEN_POOL.x,1.65,MOLTEN_POOL.z);
 root.add(lamp,lamp.target,glow);
 return {lamp,glow};
}
async function texture(name,wrap=true){
 const map=await new T.TextureLoader().loadAsync('/textures/foundry/'+name+'.png');
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 if(wrap)map.wrapS=map.wrapT=T.RepeatWrapping;
 return map;
}
// All transforms for the shell are baked by tools/build-ironworks.mjs.
// Only interactables need independent fade and shadow state.
async function mountRoom(root,clock,water,load=loadModel){
 const [{scene},floor,iron,sky,flag]=await Promise.all([
  load('/models/environment/ironworks.glb'),texture('worn-steel-floor'),
  texture('aged-iron-albedo'),texture('steelworks-panorama'),texture('furnace-banner',false)
 ]);
 const parts=new Map(scene.children.map(m=>[m.name,m.geometry]));
 function part(parent,name,material){
  if(!parts.has(name))throw Error('Missing ironworks part '+name);
  const mesh=new T.Mesh(parts.get(name),material);
  parent?.add(mesh);mesh.name=name;
  return mesh;
 }
 function lit(parent,name,shadow=false){
  const mesh=part(parent,name,new T.MeshPhongMaterial({vertexColors:true,specular:0x493a28,shininess:28}));
  mesh.receiveShadow=true;mesh.castShadow=shadow;
  return mesh;
 }
 const shell=new T.Group();shell.userData.cameraOcclusion=false;root.add(shell);
 function baked(name,opts={}){
  return part(shell,name,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,...opts}));
 }
 sky.repeat.set(3,1);
 const panorama=new T.Mesh(new T.CylinderGeometry(14,14,13,64,1,true),
  new T.MeshBasicMaterial({side:T.BackSide,map:sky,color:0xabbacf}));
 // Draw opaque actors and props first. Hidden floor and panorama
 // fragments then fail the early depth test before sampling light maps.
 panorama.renderOrder=4;panorama.position.y=3;shell.add(panorama);
 baked('Wall',{map:iron});baked('Banners',{map:flag});baked('Framework');
 baked('Lenses',{vertexColors:false,color:0xffe6ad});
 lit(shell,'Fasteners');
 const deck=part(shell,'Deck',wetSteel(floor,water.uniforms,sky));
 deck.renderOrder=1;deck.receiveShadow=true;
 shell.add(drainWater(water.uniforms));
 crucible(root,lit(null,'Crucible'),clock);
 for(const a of FOUNDRY_CONTROL_ANGLES){
  const panel=lit(root,'Switchgear',true);
  panel.position.set(Math.sin(a)*10.65,0,Math.cos(a)*10.65);panel.rotation.y=a;
  panel.userData.cameraFadeGroup='foundry-control-'+panel.id;
  panel.userData.cameraHull=[new T.BoxGeometry(.95,1.27,.72).translate(0,.635,.04)];
 }
 function buildValve(group){
  const base=lit(group,'ValveStatic',true),intact=lit(group,'ValveIntact',true),broken=lit(group,'ValveBroken',true);
  for(const m of [base,intact,broken])m.userData.cameraFadeGroup='cooling-valve-'+group.id;
  broken.visible=false;
  return {intact,broken};
 }
 return {buildValve,deck};
}
export function buildRoom(root,clock,water,load){
 const lighting=lightRig(root);
 const specular=new T.Color(0x131416);
 function setSheen(quality){
  specular.set(0x131416).multiplyScalar(({low:.36,medium:.65,high:1})[quality]??1);
 }
 const ready=mountRoom(root,clock,water,load).then(({deck,buildValve})=>{
  deck.material.specular=specular;
  return buildValve;
 });
 return {...lighting,ready,setSheen};
}
