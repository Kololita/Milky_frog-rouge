import {AttackMove} from './enemy-move.js';
import {updateTrainingDummy} from './training-dummy.js';
import {rollBattleLoot,createLootProtection} from './loot.js';
import {rollSeededEquipment} from './equipment-rolls.js';
import {equipmentDefinition} from './equipment-catalog.js';
import {equipmentIconUrl} from './equipment.js';
import {keyLabel} from './settings.js';
import './first-journey.css';

// Only the current drill's actions enter the ordinary combat input pipeline.
const allowed={
 lock:['KeyQ'],punch:['Mouse0'],guard:['Mouse2'],absorb:['Mouse1'],skill:['KeyE'],
 wave:['Mouse0'],roll:['ShiftLeft'],laugh:['Laugh'],drink:['KeyH'],ultimate:['KeyF'],
 jump:['Space'],grab:['Mouse0'],run:['ShiftLeft','Mouse0']
};
const focus={absorb:'gold-shortcut',skill:'skill-shortcut',heal:'player-energy',drain:'player-guard',
 broken:'player-guard',laugh:'player-guard',regen:'player-guard',drink:'potion-use',ultimate:'ultimate-shortcut'};
const walking=new Set(['roll','run','rock','free','finish']);
const freeFight=id=>id==='free'||id==='finish';
const drills=new Set(['guard','roll','drain','jump']);
const codes=new Set(['KeyW','KeyA','KeyS','KeyD']);
export function lessonAllows(step,action){
 if(!step)return true;
 if(freeFight(step))return !['KeyI','Home','KeyR','KeyK'].includes(action);
 if(codes.has(action))return walking.has(step);
 return allowed[step]?.includes(action)??false;
}

export function createFirstJourney(doc,{battle:b,gear,enter,stand,home,rest,bindings,pad,release,stopLaugh,sound}){
 const el=id=>doc.getElementById(id);
 const tip=el('lesson-tip'),modal=el('lesson-page');
 let step='',at=0,next=0,lastDodge=-10,failed=false,gold=0,stage=1,restore,ring;
 const key=action=>keyLabel(bindings()[action]??action);
 const text=(tag,str,cls='')=>{const t=doc.createElement(tag);t.textContent=str;t.className=cls;return t;};
 const hints={
  lock:'锁定人偶',punch:'出拳',guard:'按住格挡',absorb:'汲取金光',heal:'回血 · 蓄能',
  skill:'释放长臂',wave:'金光也能发波',rank:'进阶 2 起，完美格挡才有金光',
  roll:'红招不可挡 · 点按翻滚',drain:'注意绷住条',broken:'绷住归零 · 长时间硬直',
  laugh:'主动大笑回绷',regen:'脱战也能回绷',drink:'喝血瓶',free:'击败人偶',
  ultimate:'能量增伤 · 满能量开大',rock:'撞向人偶',jump:'跳过低扫',grab:'背后出拳 · 背摔',
  run:'按住疾跑 · 近身出拳',finish:'击败人偶'
 };
 function showHint(){
  const show=!!hints[step]&&!modal.open;
  tip.hidden=!show;
  if(!show)return;
  const dir=pad()?'左摇杆':key('KeyW');
  const action=allowed[step]?.[0];
  let keys=action?key(action):'';
  if(step==='run')keys=dir+' + '+key('ShiftLeft')+' → '+key('Mouse0');
  if(step==='roll')keys=(pad()?'左摇杆':key('KeyA'))+' + '+keys;
  if(step==='rock')keys=dir;
  const hint=failed?'再试一次 · '+hints[step]:hints[step];
  if(tip.firstElementChild.textContent!==keys)tip.firstElementChild.textContent=keys;
  if(tip.lastElementChild.textContent!==hint)tip.lastElementChild.textContent=hint;
 }
 function go(id){
  step=id;at=b.time;next=at+.46;failed=false;lastDodge=-10;
  ring?.classList.remove('lesson-ring');ring=focus[id]?el(focus[id]):null;ring?.classList.add('lesson-ring');
  tip.dataset.lesson=id;
  const p=b.player;
  if(id==='absorb'||id==='wave'){p.counterReady=true;p.counterUntil=b.time+3600;}
  if(id==='skill')p.energy=Math.max(30,p.energy);
  if(id==='drain'){p.pose=b.maxPose;p.nextPoseRegenAt=Infinity;}
  if(id==='laugh'){p.pose=b.maxPose*.44;p.nextPoseRegenAt=Infinity;}
  if(id==='regen')p.nextPoseRegenAt=b.time+.65;
  if(id==='drink'){p.health=Math.min(p.health,b.maxHealth*.64);p.potions=Math.max(1,p.potions);}
  if(id==='ultimate')p.energy=100;
  // Shorten the demo only. Keep the normal collision and exit animation.
  if(id==='rock')b.earthRoll.until=Math.min(b.earthRoll.until,b.time+5);
  if(freeFight(id)){
   const e=b.enemy;
   e.stats=b.enemyStats={...e.stats,speed:e.encounter.stats.speed};
   e.health=e.maxHealth=stage===1?76:120;e.attackPower=3.5;
  }
  showHint();
 }
 function lineUp(id,d=1.24){
  const e=b.enemy;
  Object.assign(e,{x:0,z:d,heading:id==='grab'?0:Math.PI,knockX:0,knockZ:0,
   state:'idle',move:null,elapsed:0,dazeUntil:0,turnVelocity:0,backThrowImmuneUntil:0});
  stand(id!=='lock');
  go(id);
 }
 function startFight(number){
  stage=number;
  enter(gold);
  const e=b.enemy,p=b.player;
  // Changes belong only to this particular practice actor.
  e.encounter={...e.encounter,update:drive};
  e.stats=b.enemyStats={...e.stats,speed:0,respawn:Infinity};
  e.maxHealth=e.health=stage===1?190:420;
  e.attackPower=3;
  if(stage===1){p.health=.62*b.maxHealth;p.energy=5;lineUp('lock');}
  else lineUp('ultimate',4);
 }
 function drive(battle,dt,p){
  if(freeFight(step))return updateTrainingDummy(battle,dt,p);
  const e=b.enemy;
  if(e.state==='hurt'&&e.elapsed>=e.stun){e.elapsed=0;e.state='idle';}
  if(!drills.has(step))return;
  const flurry=step==='drain',low=step==='jump',red=step==='roll';
  if(e.state==='windup'){
   if(e.elapsed<e.hitAt)return;
   const lag=Math.max(0,e.elapsed-e.hitAt);
   b.emit('monsterSwing',{motion:'jab',label:e.move.label,x:e.x,z:e.z});
   b.strikePlayer(p,e.move,lag);
   if(e.state==='windup'){e.state='recover';e.elapsed=0;}
   next=b.time+(flurry?.33:1.12);
   return;
  }
  if(b.time<next)return;
  if(!flurry&&failed){lineUp(step,low?1.6:1.24);return;}
  const delay=flurry?.34:low?1.25:1.12;
  e.heading=Math.atan2(p.x-e.x,p.z-e.z);
  e.move=new AttackMove({label:low?'低扫':red?'重拳':'出拳',prepare:delay,swing:0,motion:'jab',
   unblockable:red,lessonSweep:low,reach:low?2.8:1.85,halfAngle:low?Math.PI:1.05,
   heightMin:0,heightMax:low?.39:1.14,impactLevel:flurry?0:1,
   motionMultiplier:1.25,poseDamage:flurry?Math.ceil(b.maxPose/3):4});
  e.elapsed=0;e.hitAt=e.telegraph=delay;e.swingDuration=0;e.state='windup';
 }
 function update(s,events){
  if(!step||modal.open)return;
  const age=b.time-at,p=b.player,e=b.enemy;
  const has=type=>events.some(v=>v.type===type);
  if(s.dodgeName)lastDodge=b.time;
  if(p.health<b.maxHealth*.27)p.health=b.maxHealth*.48;
  if(['ultimate','rock','grab','run'].includes(step)&&e.health<80)e.health=e.maxHealth;
  if(drills.has(step)&&step!=='drain'&&(has('playerHit')||has('miss')))failed=true;
  switch(step){
   case 'lock':if(s.locked)go('punch');break;
   case 'punch':if(has('enemyHit')){go('recoil');tip.hidden=true;}break;
   case 'recoil':if(age>.52)lineUp('guard');break;
   case 'guard':if(has('blocked')){stand(true);go('absorb');}break;
   case 'absorb':if(has('energyGained'))go('heal');break;
   case 'heal':if(age>1.25)go('skill');break;
   case 'skill':if(has('skillStarted'))lineUp('wave',3.6);break;
   case 'wave':if(has('waveReleased'))go('rank');break;
   case 'rank':if(age>3.2)lineUp('roll');break;
   case 'roll':if(has('miss')&&b.time-lastDodge<.4){release();go('rolled');}break;
   case 'rolled':if(age>.9)lineUp('drain');break;
   case 'drain':if(has('breakLaughStarted'))go('broken');break;
   case 'broken':if(!b.breakLaugh)go('laugh');break;
   case 'laugh':
    if((!b.breakLaugh&&p.pose>=b.maxPose*.63)||(b.breakLaugh?.active&&p.pose>=b.maxPose*.72)){stopLaugh();go('regen');}
    break;
   case 'regen':if(age>2.15)go('drink');break;
   case 'drink':if(has('potionUsed'))go('free');break;
   case 'ultimate':if(b.earthRoll)go('rock');break;
   case 'rock':if(!b.earthRoll&&!b.earthExit)lineUp('jump',1.6);break;
   case 'jump':if(has('miss')&&s.jumpName)go('land');break;
   case 'land':if(!s.jumpName&&age>.38)lineUp('grab',1.1);break;
   case 'grab':if(has('backThrowCompleted'))go('rise');break;
   case 'rise':if(!['down','rising','thrown'].includes(e.state))lineUp('run',5);break;
   case 'run':
    if(events.some(v=>v.type==='enemyHit'&&v.attackName==='RunAttack'))go('finish');
    else if(has('enemyHit')||(!b.attack&&!b.backThrow&&!s.sprint&&s.speed<.2&&Math.hypot(s.x-e.x,s.z-e.z)<1.25&&age>1))go('runRetry');
    break;
   case 'runRetry':if(age>.7){lineUp('run',5);failed=true;}break;
   case 'free':case 'finish':if(b.allDefeated&&!b.backThrow)go('victory');break;
   case 'victory':if(age>.95)reward();break;
  }
  showHint();
 }
 function page(title){
  release();
  modal.replaceChildren(text('h2',title));
  if(!modal.open)modal.showModal();
  tip.hidden=true;
 }
 function button(label,fn,cls=''){
  const btn=text('button',label,cls);
  btn.type='button';btn.onclick=fn;
  return btn;
 }
 function item(id){
  const def=equipmentDefinition(id),card=text('span','','lesson-item');
  const img=doc.createElement('img');img.src=equipmentIconUrl(def.icon);img.alt='';
  card.append(img,text('span',def.name));return card;
 }
 function reward(){
  go('reward');
  const coins=10+Math.floor(Math.random()*11);gold+=coins;b.runGold=gold;sound();
  page('金币 +'+coins+'　·　选一件');
  const list=text('div','','lesson-items');
  const {choices}=rollBattleLoot('monster',Math.random,Math.random,gear.ownedIds,createLootProtection(),{ascension:0,reserved:['armor-light']});
  for(const id of choices){
   const btn=button('',()=>{
    gear.grant(id);
    if(stage===1)route(1);
    else{page('初试告捷');modal.append(button('返回主菜单',home));}
   });
   btn.append(item(id));list.append(btn);
  }
  modal.append(list);list.firstChild.focus();
 }
 function route(n){
  go('route');
  page(['','选择左路','前往火堆','准备战斗'][n]);
  const map=text('div','','lesson-map');
  map.innerHTML='<svg viewBox="0 0 320 288" preserveAspectRatio="none" aria-hidden="true"><path d="M160 252L248 180V108L160 36M160 252L72 180V108L160 36"/><path class="trail" d="'+['','M160 252L72 180','M160 252L72 180V108','M160 252L72 180V108L160 36'][n]+'"/></svg>';
  let chosen;
  for(const [i,label] of ['人偶','?','火堆','实战','精英','精英'].entries()){
   const node=button(label,()=>{
    if(i!==n)return;
    if(n===1)eventRoom();
    if(n===2)camp();
    if(n===3)board();
   },'lesson-node n'+i);
   node.disabled=i!==n;if(i<n)node.classList.add('passed');
   if(i===n)chosen=node;
   map.append(node);
  }
  modal.append(map);chosen.focus();
 }
 function eventRoom(){
  go('event');page('？ · 随机事件');
  const list=text('div','','lesson-items');
  for(const id of ['shield','armor-light'])list.append(item(id));
  modal.append(list,button('收下两件',()=>{
    for(const id of ['shield','armor-light'])gear.grant(id,rollSeededEquipment(id,134));
    sound();route(2);
  }));
  modal.lastChild.focus();
 }
 function camp(){
  go('camp');modal.close();
  rest(()=>{
   if(step!=='camp')return;
   route(3);
  },{order:'lesson',seed:134});
 }
 function board(){
  go('board');modal.close();
  el('equipment-dialog').classList.add('lesson-board');
  gear.open({beforeBattle:true,onStart(){
   resetBoard();startFight(2);
  },onCancel(){resetBoard();if(step==='board')route(3);}});
  el('arena-rank').hidden=true;
  boardHint();
 }
 function resetBoard(){
  el('equipment-dialog').classList.remove('lesson-board');
  el('equipment-start').disabled=false;
  el('equipment-title').textContent='装备';
 }
 function boardHint(){
  if(step!=='board'||!gear.opened)return;
  const ready=gear.assembly.boards.earth.placements.some(p=>p.id!=='longarm')&&!gear.holding;
  const title=ready?'装配完成':gear.holding?(pad()?'移动到空格 · A 放下':'点击空格放下'):'添加装备 · 试试轻型护甲';
  if(el('equipment-title').textContent!==title)el('equipment-title').textContent=title;
  el('equipment-start').disabled=!ready;
 }
 function stop(){
  if(!step)return;
  const boardOpen=step==='board';
  go('');modal.close();
  if(boardOpen){if(gear.opened)gear.close();resetBoard();}
  if(restore){gear.startRun(restore.assembly,restore.inventory);b.ascension=restore.rank;restore=null;}
 }
 modal?.addEventListener('cancel',event=>{event.preventDefault();home();});
 return {
  get active(){return !!step;},get modal(){return modal.open;},get step(){return step;},
  allows(action){return lessonAllows(step,action);},
  get canWalk(){return !step||walking.has(step);},
  start(){
   restore={assembly:gear.assembly,inventory:gear.ownedIds,rank:b.ascension};
   gold=0;gear.startRun({},['earth'],{fixedUltimate:'earth'});
   gear.grant('longarm',rollSeededEquipment('longarm',134));
   gear.place('longarm',2,3);
   startFight(1);
  },
  update,boardHint,stop
 };
}
