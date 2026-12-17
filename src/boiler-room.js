import * as T from 'three';
import {createGpuHealthBar} from './gpu-health-bar.js';
import {createSteam} from './boiler-fire.js';
import {buildRoom} from './warden-room.js';
import {createCoolingWater} from './warden-water.js';
import {BOILER_VALVES} from './cooling.js';

function valveView(room,{x,z},buildValve){
 const mount=new T.Group();
 mount.name='Cooling valve';mount.position.set(x,0,z);room.add(mount);
 const {intact,broken}=buildValve(mount);
 const base=[new T.BoxGeometry(.70,.16,.64).translate(0,.08,0),
  new T.BoxGeometry(.56,.56,.10).translate(0,.46,.4),
  new T.CylinderGeometry(.20,.23,.67,8).translate(0,.46,0)];
 const full=[...base,new T.BoxGeometry(.45,.44,.44).translate(.1,1.09,0)];
 mount.userData.cameraHull=full;
 const bar=createGpuHealthBar({width:.72,height:.09,fillWidth:.68,fillHeight:.05,
  background:'#253a3b',color:'#75b7bb',depth:.005});
 bar.group.position.set(x,1.55,z);bar.group.userData.cameraOcclusion=false;
 bar.group.visible=false;room.add(bar.group);
 function showCap(on){
  intact.visible=on;broken.visible=!on;mount.userData.cameraHull=on?full:base;
 }
 return {showCap,update(v,p,now){
  showCap(!v||v.health>0);
  bar.group.visible=Boolean(v&&v.health>0&&(v.health<v.maxHealth||(p.x-x)**2+(p.z-z)**2<16));
  if(!bar.group.visible)return;
  bar.setFraction(v.health/v.maxHealth);
  bar.fill.color.set(now<v.flashUntil?'#ffe6aa':'#75b7bb');
 }};
}
export function createBoilerRoom(scene,load){
 const root=new T.Group(),clock={value:0};
 root.name='锅炉房';root.visible=false;scene.add(root);
 const water=createCoolingWater(root),room=buildRoom(root,clock,water,load);
 const steam=createSteam(root);
 const warmth=new T.PointLight(0xff761d,0,4.6,2);
 root.add(warmth);
 let furnacePower=17;
 const valves=[];
 const ready=room.ready.then(buildValve=>{
  for(const v of BOILER_VALVES)valves.push(valveView(root,v,buildValve));
 });
 const lights=new Map();
 function setMode(on){
  if(on){
   for(const light of scene.children){
    if(!light.isDirectionalLight&&!light.isHemisphereLight)continue;
    if(!lights.has(light))lights.set(light,{intensity:light.intensity,castShadow:light.castShadow});
    light.intensity=light.isDirectionalLight ? .18 : 1.4;
    if(light.isDirectionalLight)light.castShadow=false;
   }
   scene.userData.cameraBoundary={radius:11.45,margin:.3};
  }else if(root.visible){
   // ArenaView has already selected the outdoor intensities for the next room.
   for(const [light,state] of lights)light.castShadow=state.castShadow;
   lights.clear();delete scene.userData.cameraBoundary;
  }
  if(!on&&root.visible)water.fluid.reset();
  root.visible=on;
 }
 function hide(){
  for(const [light,state] of lights)Object.assign(light,state);
  setMode(false);
 }
 async function warmup(draw,onWater){
  try{
   await draw(false);onWater();
   for(const valve of valves)valve.showCap(false);
   water.update(1,BOILER_VALVES.map(()=>({brokenAt:0,until:5})));
   await draw(true);
  }finally{
   water.update(0,[]);
   for(const valve of valves)valve.showCap(true);
  }
 }
 return {root,ready,setMode,hide,warmup,fluid:water.fluid,
  setQuality(values){
   water.uniforms.inspect.value=values.fluidDebug?1:0;
   water.detail(values.waterQuality==='high');
   room.glow.intensity=furnacePower=({low:10,medium:14,high:17})[values.lightingQuality]??17;
   room.lamp.intensity=values.postQuality==='off'?310:330;
   room.setSheen(values.reflectionQuality);
   room.lamp.shadow.radius=values.shadowQuality==='high'?2:1;
  },
  setWaterDetail:water.detail,
  update(battle,p,onSteam){
   if(!root.visible)return 0;
   const now=clock.value=battle.enemyTime;
   room.glow.intensity=furnacePower*(1+.034*Math.sin(4.3*now)+.023*Math.cos(9.2*now));
   for(let i=0;i<valves.length;i++)valves[i].update(battle.coolingValves[i],p,now);
   const count=water.update(now,battle.coolingValves,p,battle.enemy);
   const {burner,fireDir}=water.uniforms,e=battle.enemy;
   const shooting=burner.value.w>0;
   warmth.position.set(e.x+fireDir.value.x*2.2*burner.value.w,.94,e.z+fireDir.value.y*2.2*burner.value.w);
   warmth.intensity=burner.value.z*4+burner.value.w*8;
   if(steam.update(e,battle.coolingValves,now,shooting)&&typeof onSteam==='function')onSteam();
   return count;
  }};
}
