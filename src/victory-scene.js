import {createRouteGates} from './route-gates.js';
import {ROUTE_HINT} from './coop-route.js';
import {NODE_LABELS} from './run-rules.js';
import {atlas} from './celestial-model.js';
import {treasureChest,coinGeometry} from './victory-models.js';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const ease=t=>T.MathUtils.smoothstep(t,0,1);
const INTERACTION_RADIUS=1.9;
const PORTAL_SCALE=1.54;
const chestFootprint={x:0,z:0,radius:.72,health:1};
const trophyFootprint={x:0,z:0,radius:.98,health:1};

const footprint=kind=>kind==='trophy'?trophyFootprint:chestFootprint;

export function createVictoryScene(scene,prompt,hud,onCoins=()=>{}){
 const root=new T.Group();root.name='胜利场景';root.visible=false;scene.add(root);
 const chest=new T.Group(),lid=new T.Group(),trophy=new T.Group();
 root.add(chest,trophy);
 const material=(color,metalness=0,roughness=.55)=>new T.MeshStandardMaterial({color,metalness,roughness});
 const iron=material('#303848',.7,.47);
 const brass=material('#ca9250',.75,.33),gold=material('#f9bd49',.64,.25);
 const blue=new T.MeshStandardMaterial({color:'#9eeaff',emissive:'#2986dc',emissiveIntensity:1.8,roughness:.3});
 const add=(parent,geometry,mat,x=0,y=0,z=0)=>{
  const mesh=new T.Mesh(geometry,mat);mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;
 };
 const box=(parent,w,h,d,mat,x,y,z,r=.045)=>add(parent,new RoundedBoxGeometry(w,h,d,2,r),mat,x,y,z);
 const textures=atlas();
 const animateChest=treasureChest(chest,lid,textures);
 const gates=createRouteGates(root,textures);
 const coinCount=18;
 const coins=new T.InstancedMesh(coinGeometry(),gold,coinCount);
 coins.frustumCulled=false;chest.add(coins);
 const transform=new T.Object3D();

 const trophyBase=new T.Group(),cup=new T.Group();trophy.add(trophyBase,cup);
 box(trophyBase,1.65,.22,1.41,iron,0,.11,0,.09);
 box(trophyBase,1.36,.12,1.18,brass,0,.27,0,.06);
 box(trophyBase,.74,.16,.063,gold,0,.14,.703,.028);
 cup.position.y=.34;
 const profile=[[0,0],[.34,0],[.39,.08],[.25,.15],[.15,.26],[.15,.43],[.31,.56],[.46,.69],[.57,.91],[.63,1.17],[.66,1.23],[.58,1.23],[.56,1.16],[.50,.91],[.40,.76],[.26,.65],[0,.62]];
 add(cup,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),48),gold);
 for(const side of [-1,1]){
  const curve=new T.CubicBezierCurve3(new T.Vector3(side*.55,1.08,0),new T.Vector3(side*1.06,1.28,0),new T.Vector3(side*1.00,.62,0),new T.Vector3(side*.38,.72,0));
  add(cup,new T.TubeGeometry(curve,20,.053,8,false),brass);
 }
 add(cup,new T.IcosahedronGeometry(.165,1),blue,0,.91,.522).scale.set(.84,1,.35);
 const gem=add(cup,new T.OctahedronGeometry(.19),gold,0,1.51,0);
 let kind,stage,openedAt=-Infinity,closedAt=-Infinity,shownAt=0,droppedGold=0;
 function nearest(position){
  if(!root.visible)return null;
  const near=obj=>Math.hypot(obj.position.x-position.x,obj.position.z-position.z)<INTERACTION_RADIUS;
  if(kind==='trophy')return stage==='unopened'&&near(trophy)?'trophy':null;
  if(stage==='unopened'&&near(chest))return 'chest';
  return gates.nearest(position)??null;
 }
 return {root,ready:textures.ready(),nearest,
  get guideTargets(){return stage==='claimed'?gates.visibleRoots:[chest];},portalClearance:1.15*PORTAL_SCALE,
  get showingExit(){return root.visible&&kind==='chest'&&stage==='claimed';},
  get focusPosition(){
   if(kind==='trophy')return trophy.position;
   return stage==='claimed'?gates.center:chest.position;
  },
  footprint,get obstacle(){return root.visible?footprint(kind):null;},
 show(state,heading,exitRadius,facing=heading,nodes=[],placement,guideId,duo=false){
  kind=state.kind;stage=state.stage;shownAt=performance.now();openedAt=closedAt=-Infinity;droppedGold=0;
  root.visible=true;
  chest.visible=kind==='chest';trophy.visible=kind==='trophy';
  chest.rotation.y=trophy.rotation.y=facing;
  gates.center.set(Math.sin(heading)*exitRadius,0,Math.cos(heading)*exitRadius);
  gates.set(kind==='chest'?nodes:[],i=>({scale:PORTAL_SCALE,...placement(i)}),guideId,duo);
  lid.rotation.x=stage==='opened'?-1.23:0;coins.visible=false;
  hud.hidden=false;hud.classList.toggle('is-trophy',kind==='trophy');
  hud.classList.toggle('reward-claimed',stage==='claimed');
 },animate(next,amount=0){
  stage=next;
  if(next==='opened'){openedAt=performance.now();droppedGold=amount;}
  if(next==='claimed'){closedAt=performance.now();hud.classList.toggle('reward-claimed',true);}
 },clear(){root.visible=false;hud.hidden=true;kind=null;},update(position,route,dt,key,go){
  if(!root.visible)return;
  const now=performance.now(),age=(now-shownAt)/1000,t=(now-openedAt)/1000;
  const entry=.72+.28*ease(age/.35);
  chest.scale.setScalar(entry);trophy.scale.setScalar(entry);
  gem.rotation.y=age*1.4;gem.position.y=1.51+Math.sin(age*2.4)*.07;
  if(kind==='chest'){
   gates.update(age);
   lid.rotation.x=stage==='claimed'?-1.23*(1-ease((now-closedAt)/420)):
    stage==='opened'?-1.23*(Number.isFinite(t)?ease(t/.44):1):0;
   animateChest(age,stage==='claimed');
   const spraying=droppedGold>0&&t>=.33&&t<1.32;
   if(spraying&&!coins.visible)onCoins();
   coins.visible=spraying;
   if(coins.visible){
    const amount=Math.min(coinCount,droppedGold);
    coins.count=amount;
    for(let i=0;i<amount;i++){
     const f=Math.max(0,t-.33-(i%5)*.032),angle=i*2.39996,radius=f*(.8+(i%4)*.31);
     transform.position.set(Math.sin(angle)*radius,.64+Math.max(0,f*(4.1+(i%4)*.39-4.3*f)),Math.cos(angle)*radius*.7+radius*.36);
     transform.rotation.set(.2+f*(5+i%5),angle,f*7);
     transform.scale.setScalar(ease(f/.11)*(1-ease((f-.53)/.28)));
     transform.updateMatrix();coins.setMatrixAt(i,transform.matrix);
    }
    coins.instanceMatrix.needsUpdate=true;
   }
  }
  prompt.firstElementChild.hidden=false;
  if(route&&kind==='chest'&&stage==='claimed'){
   gates.meters(route.update(key,dt,gates.nearest(position,true),go));
   prompt.hidden=false;prompt.firstElementChild.hidden=true;
   prompt.lastElementChild.textContent=ROUTE_HINT;
   return;
  }
  const target=nearest(position);
  const label=target?.id!=null?(route?'放弃奖励后站圈':'前往'+NODE_LABELS[target.type]):{chest:'开启宝箱',trophy:'领取奖杯'}[target];
  prompt.hidden=!label;
  if(label)prompt.lastElementChild.textContent=label;
 }};
}
