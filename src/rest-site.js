import {createHingeWorkshop} from './hinge-workshop.js';
import {createEquipmentReforge} from './equipment-reforge.js';
import {deriveSeed} from './run-random.js';
import {ASSEMBLY_BOARDS,assemblyBoardOffset} from './assembly-board.js';
export const REST_ACTIONS=[{id:'restock',label:'休息'},{id:'upgrade',label:'升级装配台'},{id:'equipment',label:'升级＆改装'}];
const REFORGE_LIMIT=3;
export function createRestSite(doc,{equipment=()=>null}={}){
 const screen=doc.getElementById?.('rest-screen'),options=doc.getElementById?.('rest-options'),count=doc.getElementById?.('rest-potions');
 let opened=false,battle,leave,order,completed,onProgress,reforgeProgress,reforgeSeed;
 const upgradeDialog=doc.getElementById?.('assembly-upgrade-dialog'),upgradeList=doc.getElementById?.('assembly-upgrade-list');
 const finish=()=>{const callback=leave;api.close();callback?.();};
 const reforge=createEquipmentReforge(doc,equipment);
 const workshop=createHingeWorkshop(doc,{equipment,finish:()=>{
  if(order==='lesson'){complete('equipment');return;}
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
  if(order==='lesson'){completed.add(action);renderOptions();return;}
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
  const lesson=order==='lesson',current=REST_ACTIONS.find(a=>!completed.has(a.id));
  const header=screen?.querySelector?.('h1'),leaveButton=doc.getElementById?.('rest-leave');
  if(header)header.textContent=lesson?'实战通常只能选一项':'休息处';
  if(leaveButton)leaveButton.disabled=lesson&&!!current;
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
   if(action.id==='restock')button.textContent=`休息（回满生命，补充 ${battle.restPotionGain} 瓶血瓶）`;
   if(action.id==='equipment')button.disabled=!workshop.canOpen('upgrade');
   if(order==='forge'&&action.id==='upgrade')button.disabled=!equipment()?.upgradeChoices().some(choice=>choice.level<choice.maxLevel);
   if(completed.has(action.id)){button.disabled=true;button.textContent+='（已完成）';}
   if(lesson){
    button.textContent=({restock:'补充血瓶',upgrade:'升级装配台',equipment:'升级装备'})[action.id]+(completed.has(action.id)?' ✓':'');
    button.disabled=current!==action;
   }
   button.addEventListener('click',()=>{
    if(!opened||button.disabled)return;
    if(action.id==='upgrade'){chooseUpgrade();return;}
    if(action.id==='equipment'){workshop.open();return;}
    battle.player.health=battle.maxHealth;
    battle.refillPotions();updateCount();complete('restock');
   });
   options.append(button);
  }
 }
 const api={get opened(){return opened;},open(current,onLeave,{order:nextOrder,actions=[],saveProgress=()=>{},reforgeState,seed}={}){
  battle=current;leave=onLeave;order=nextOrder;completed=new Set(actions);onProgress=saveProgress;
  reforgeProgress={upgraded:false,attempts:0,pending:null,...reforgeState};reforgeSeed=seed;
  opened=true;if(screen)screen.hidden=false;
  renderOptions();updateCount();if(reforgeProgress.pending)openReforge();
 },refresh(){if(opened){renderOptions();updateCount();}},close(){reforge.close();workshop.close();upgradeDialog?.close();opened=false;if(screen)screen.hidden=true;leave=null;}};
 doc.getElementById?.('rest-leave')?.addEventListener('click',finish);return api;
}
