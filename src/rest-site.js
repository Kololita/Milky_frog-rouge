import {createHingeWorkshop} from './hinge-workshop.js';
import {createEquipmentReforge} from './equipment-reforge.js';
import {deriveSeed} from './run-random.js';
import * as THREE from 'three';
import {ASSEMBLY_BOARDS,assemblyBoardOffset} from './assembly-board.js';
export const REST_ACTIONS=[{id:'restock',label:'休息'},{id:'upgrade',label:'升级装配台'},{id:'equipment',label:'升级＆改装'}];
const REFORGE_LIMIT=3;
export function createRestSite(scene,doc,{equipment=()=>null}={}){
 const group=new THREE.Group();group.name='林间休息处';group.visible=false;scene.add(group);
 const wood=new THREE.MeshStandardMaterial({color:'#88603d',roughness:.9}),dark=new THREE.MeshStandardMaterial({color:'#4d3929',roughness:1});
 const add=(geometry,material,x,y,z)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;};
 const seat=add(new THREE.BoxGeometry(1.05,.12,.50),wood,0,.38,-.14);seat.name='休息凳';
 for(const x of [-.40,.40])for(const z of [-.31,.04])add(new THREE.BoxGeometry(.10,.32,.10),dark,x,.16,z);
 for(const x of [-2.7,2.8,-3.8,3.9]){
  add(new THREE.CylinderGeometry(.13,.20,2,7),dark,x,1,-2.7);
  const leaves=new THREE.MeshStandardMaterial({color:x<0?'#3b6249':'#456a4d',roughness:1});
  add(new THREE.ConeGeometry(.85,1.8,7),leaves,x,2.1,-2.7);add(new THREE.ConeGeometry(.62,1.4,7),leaves,x,3.0,-2.7);
 }
 const stone=new THREE.MeshStandardMaterial({color:'#777d73',roughness:1});
 for(let i=0;i<8;i++){const a=i*Math.PI/4;add(new THREE.DodecahedronGeometry(.13),stone,1.6+Math.sin(a)*.35,.10,.1+Math.cos(a)*.35);}
 const ember=add(new THREE.OctahedronGeometry(.15),new THREE.MeshStandardMaterial({color:'#e7a34f',emissive:'#e47a29',emissiveIntensity:1.2}),1.6,.18,.1);
 const emberClock={value:0};
 ember.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
 ember.customDistanceMaterial=new THREE.MeshDistanceMaterial();
 for(const material of [ember.material,ember.customDepthMaterial,ember.customDistanceMaterial]){
  material.onBeforeCompile=shader=>{
   shader.uniforms.emberClock=emberClock;
   shader.vertexShader=`
    uniform float emberClock;
    vec3 rotateEmber(vec3 p){
     float a=emberClock*.4,c=cos(a),s=sin(a);
     return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
    }
   `+shader.vertexShader
    .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=rotateEmber(objectNormal);')
    .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=rotateEmber(transformed);');
  };
 }
 const glow=new THREE.PointLight('#ffd3a0',1.8,5,2);glow.position.set(1.6,.5,.1);group.add(glow);
 const screen=doc.getElementById?.('rest-screen'),options=doc.getElementById?.('rest-options'),count=doc.getElementById?.('rest-potions');
 let opened=false,battle,leave,order,completed,onProgress,reforgeProgress,reforgeSeed;
 const upgradeDialog=doc.getElementById?.('assembly-upgrade-dialog'),upgradeList=doc.getElementById?.('assembly-upgrade-list');
 const finish=()=>{const callback=leave;api.close();callback?.();};
 const reforge=createEquipmentReforge(doc,equipment);
 const workshop=createHingeWorkshop(doc,{equipment,finish:()=>{
  reforgeProgress.upgraded=true;save();renderOptions();
 }});
 const save=()=>onProgress([...completed],{...reforgeProgress});
 function openReforge(){
  const {pending,attempts}=reforgeProgress;
  if(!pending&&attempts>=REFORGE_LIMIT)return;
  reforge.open({
   pending,seed:deriveSeed(reforgeSeed,`attempt:${pending?attempts-1:attempts}`),
   onReveal(id){reforgeProgress.pending=id;reforgeProgress.attempts++;save();},
   onDone(){reforgeProgress.pending=null;save();renderOptions();},
  });
 }
 function complete(action){
  if(order!=='forge'){finish();return;}
  completed.add(action);
  renderOptions();
  if(!options||[...options.children].every(button=>button.disabled))finish();
  else save();
 }
 function chooseUpgrade(){
  const menu=equipment();if(!menu||!upgradeDialog||!upgradeList)return;
  upgradeList.replaceChildren();for(const choice of menu.upgradeChoices()){
   const button=doc.createElement('button');button.type='button';button.disabled=choice.level>=choice.maxLevel;
   const name=doc.createElement('strong');name.textContent=button.disabled?`${choice.name}（满级）`:`${choice.name} → ${choice.item.name}+${choice.level+1}`;
   const preview=doc.createElement('span');
   preview.className='upgrade-board-preview';
   const masks=ASSEMBLY_BOARDS.get(choice.item.id).levels;
   const current=masks[choice.level],next=masks[Math.min(choice.level+1,choice.maxLevel)];
   preview.style.gridTemplateColumns=`repeat(${next[0].length},18px)`;
   const offset=assemblyBoardOffset(current,next);
   for(let y=0;y<next.length;y++)for(let x=0;x<next[y].length;x++){
    const cell=doc.createElement('i');
    const previouslyOpen=current[y-offset.y]?.[x-offset.x]==='#';
    cell.className=previouslyOpen?'is-open':next[y][x]==='#'?'is-new':'is-closed';
    preview.append(cell);
   }
   button.append(name,preview);button.addEventListener('click',()=>{if(opened&&!button.disabled&&menu.upgrade(choice.item.id)){upgradeDialog.close();complete('upgrade');}});upgradeList.append(button);
  }upgradeDialog.showModal();
 }
 doc.getElementById?.('assembly-upgrade-close')?.addEventListener('click',()=>upgradeDialog.close());
 upgradeDialog?.addEventListener('keydown',event=>event.stopPropagation?.());
 const updateCount=()=>{if(count)count.textContent=`血瓶 ${battle.player.potions} / ${battle.potionCapacity}`;};
 function renderOptions(){
  if(!options)return;
  options.replaceChildren();
  if(reforgeProgress.upgraded&&!completed.has('equipment')){
   const add=(label,action)=>{
    const button=doc.createElement('button');button.type='button';button.textContent=label;
    button.addEventListener('click',action);options.append(button);return button;
   };
   const remaining=REFORGE_LIMIT-reforgeProgress.attempts;
   add(`改装（剩余 ${remaining} 次）`,openReforge).disabled=remaining<=0||!reforge.canOpen();
   add('完成',()=>complete('equipment'));
   return;
  }
  for(const action of REST_ACTIONS){
   if((order==='forge'&&action.id==='restock')||(order==='restock'&&action.id!=='restock'))continue;
   const button=doc.createElement('button');button.type='button';button.textContent=action.label;
   if(action.id==='restock')button.textContent=`休息（补充 ${battle.restPotionGain} 瓶血瓶）`;
   if(action.id==='equipment')button.disabled=!workshop.canOpen('upgrade');
   if(order==='forge'&&action.id==='upgrade')button.disabled=!equipment()?.upgradeChoices().some(choice=>choice.level<choice.maxLevel);
   if(completed.has(action.id)){button.disabled=true;button.textContent+='（已完成）';}
   button.addEventListener('click',()=>{
    if(!opened||button.disabled)return;
    if(action.id==='upgrade'){chooseUpgrade();return;}
    if(action.id==='equipment'){workshop.open();return;}
    battle.refillPotions();updateCount();complete('restock');
   });
   options.append(button);
  }
 }
 const api={group,seat,get opened(){return opened;},open(current,onLeave,{order:nextOrder,actions=[],saveProgress=()=>{},reforgeState,seed}={}){
  battle=current;leave=onLeave;order=nextOrder;completed=new Set(actions);onProgress=saveProgress;
  reforgeProgress={upgraded:false,attempts:0,pending:null,...reforgeState};reforgeSeed=seed;
  opened=true;group.visible=true;if(screen)screen.hidden=false;
  renderOptions();updateCount();if(reforgeProgress.pending)openReforge();
 },refresh(){if(opened){renderOptions();updateCount();}},close(){reforge.close();workshop.close();upgradeDialog?.close();opened=false;group.visible=false;if(screen)screen.hidden=true;leave=null;},update(camera,time){
  camera.position.set(2.5,1.9,4.3);camera.lookAt(0,.9,0);camera.updateMatrixWorld(true);glow.intensity=1.8+Math.sin(time*4)*.12;emberClock.value=time;
 }};
 doc.getElementById?.('rest-leave')?.addEventListener('click',finish);return api;
}

