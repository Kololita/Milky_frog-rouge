import {guideKey,prepareGuidedRun,prepareSecondBoard,scrap,spare} from './run-guide-kit.js';
import {createGuideView} from './run-guide-view.js';
import {ENERGY_STATS} from './battle-values.js';

const meters=[
 ['health','这是血条。没血，就没你了。','#player-health'],
 ['pose','这是绷条。挨打太多，真会绷不住。','#player-guard'],
 ['energy','能量越高，打人越疼。还能放技能。','#player-energy']
];
const basics=[
 ['walk','{walk} 移动'],['jump','{Space} 跳跃'],['run','长按 {ShiftLeft} 疾跑'],
 ['roll','轻按 {ShiftLeft} 闪避'],['lock','{KeyQ} 锁定敌人'],['attack','{Mouse0} 攻击']
];
const observeEvents={playerSwing:'attack',energyGained:'absorb',waveReleased:'wave',skillStarted:'skill',potionUsed:'potion'};

export function createRunGuide({battle:b,gear,storage,readSave,writeSave,save,run,pad,bindings,state,release,guard,project,settings,paired}){
 const view=createGuideView(bindings,pad);
 const byId=id=>document.getElementById(id);
 let data,done={},seen={},dirty=false,eligible=true,encounter=null,first=false,jab=false;
 let cue=null,clock=0,gap=0,held=null,slow=1,slowUntil=0,red=null,story=0,boardStep='',boardSince=0;
 let last=performance.now(),lastX=0,lastZ=0,walked=0,ran=0,afterGuard=0;
 const active=()=>!!data?.enabled&&!paired()&&run()?.guide===data;
 const mark=id=>{if(!done[id]){done[id]=true;dirty=true;}};
 // Seeing an optional hint and actually mastering the action are separate records.
 const learned=id=>done[id]||seen[id];
 const seenHint=id=>{if(!seen[id]){seen[id]=true;dirty=true;}};
 const remember=value=>{eligible=value;try{storage.setItem(guideKey,JSON.stringify(value));}catch{}};
 try{
  const saved=storage.getItem(guideKey);
  if(saved!=null)eligible=JSON.parse(saved)===true;
  else if(readSave())remember(false);
 }catch{eligible=!readSave();}
 function clear(){
  cue=null;held=null;slow=1;slowUntil=gap=0;red=null;view.hide();b.guide=null;
  encounter=null;boardStep='';afterGuard=0;
 }
 function detach(){clear();data=null;done={};seen={};dirty=false;}
 function flush(){if(dirty&&active()){dirty=false;save();}}
 function start(progress,isNew,enabled){
  detach();
  if(paired())return;
  let board;
  if(isNew&&enabled)board=prepareGuidedRun(progress);
  if(isNew&&progress.startingUltimate)remember(false);
  data=progress.guide;done=data?.done??{};seen=data?(data.seen??={}):{};
  return board;
 }
 function cleanBoard(){
  const current=run();
  if(!current?.inventory.includes(scrap))return;
  current.inventory=current.inventory.filter(id=>id!==scrap);
  gear.remove(scrap);
  gear.startRun(gear.assembly,current.inventory,{fixedUltimate:current.startingUltimate});
 }
 function command(mode){
  if(paired())return;
  const current=run();
  if(mode==='off'){
   remember(false);
   if(data&&current?.guide===data){
    data.enabled=false;clear();release();cleanBoard();save();
   }else if(!current){
    const existing=readSave();
    if(existing?.run.guide)writeSave({...existing,run:{...existing.run,guide:{...existing.run.guide,enabled:false}}});
   }
  }else if(data&&current?.guide===data){
   if(mode==='reset'){data.done={};seen=data.seen={};}
   done=data.done;data.enabled=true;clear();release();
   if(current.status==='battle')enter(current.selected);
   save();
  }else{
   const existing=!current&&readSave();
   if(existing?.run.guide){
    const saved=existing.run.guide;saved.enabled=true;
    if(mode==='reset'){saved.done={};saved.seen={};}
    writeSave(existing);
   }else remember(true);
  }
  refreshSettings();
 }
 function refreshSettings(){
  byId('guide-skip').hidden=paired()||!(active()||(!run()&&(eligible||readSave()?.run.guide?.enabled)));
  byId('guide-controls').hidden=paired();
 }
 byId('guide-skip').onclick=()=>command('off');
 byId('guide-controls').addEventListener('click',e=>{if(e.target.dataset.guide)command(e.target.dataset.guide);});
 window.naiwaGuide={on:()=>command('on'),off:()=>command('off'),reset:()=>command('reset')};
 function prepare(node){
  if(!active()){if(data)cleanBoard();return false;}
  if(node.layer===0)return true;
  if(node.layer===1&&!data.boardPrepared){
   const current=run();
   const assembly=prepareSecondBoard(current,gear.assembly);
   gear.startRun(assembly,current.inventory,{fixedUltimate:current.startingUltimate});
   save();
  }
  return false;
 }
 function enter(node){
  clear();
  if(data)cleanBoard();
  if(!active())return;
  gap=clock+.18;b.guide=api;encounter=node;first=node.layer===0;jab=first&&!done.guard;
  const s=state();lastX=s.x;lastZ=s.z;walked=ran=0;
  if(first)b.player.energy=Math.max(b.player.energy,(b.skillStats?.energyCost??0)-ENERGY_STATS.gain*b.energyGainMultiplier);
  if(node.layer>=1)seenHint('board');
 }
 function show(id,text,seconds,options={}){
  if(cue)return;
  cue={id,text,start:clock,end:clock+seconds,...options};
  if(options.stop)release();
  if(options.slow){slow=options.slow;slowUntil=clock+options.slowFor;}
 }
 function end(wait=.58){cue=null;gap=clock+wait;view.hide();}
 function deferStrike(attack,origin,type){
  if(!active()||done.guard||held||cue||clock<gap||b.allDefeated||b.breakLaugh||type.delivery!=='melee'||
    attack.unblockable||attack.bladeSweep||origin!==b.enemy||!state().guardable||b.enemies.length!==1)return false;
  held={attack,origin};
  show('guard','现在！{Mouse2} 完美格挡',Infinity,{stop:true,kind:'urgent'});
  return true;
 }
 function consume(code,down,repeat){
  if(!active()||!cue?.stop||settings.opened)return false;
  if(!down||repeat)return true;
  if(cue.id==='guard'&&code==='Mouse2'&&held){
   const {attack,origin}=held;held=null;end(.9);
   if(!origin.alive||b.allDefeated)return true;
   const pose=guard(origin);
   // Replay the same contact before the next simulation tick. The live damage,
   // parry tier, gold, FX and audio are produced by the regular strike handler.
   b.strikePlayer(pose,attack,0,origin);
   return true;
  }
  if(cue.id==='absorb'&&code==='Mouse1'){end(.55);return false;}
  return true;
 }
 function observe(events){
  if(!active()||!encounter||run().status!=='battle')return;
  if(b.allDefeated||b.player.health<=0){clear();return;}
  const s=state();
  const dist=Math.hypot(s.x-lastX,s.z-lastZ);lastX=s.x;lastZ=s.z;
  if(s.moving&&!s.jump&&!s.roll){walked+=dist;if(s.sprint)ran+=dist;}
  if(walked>.19)mark('walk');
  if(s.jump)mark('jump');
  if(s.roll)mark('roll');
  if(ran>.32)mark('run');
  if(s.locked)mark('lock');
  if(b.breakLaugh?.active)mark('laugh');
  for(const event of events){
   if(observeEvents[event.type])mark(observeEvents[event.type]);
   if(event.type==='enemyHit')mark('attack');
   if(event.type==='blocked'&&event.grade==='perfect'){
    mark('guard');afterGuard=clock+.92;
    if(cue?.id==='guard')end(.92);
   }
  }
  if(b.enemy.state==='windup')jab=false;
  if(cue&&(done[cue.id]||cue.basic&&done.attack))end(.34);
  flush();
 }
 function valid(id,s){
  const p=b.player;
  switch(id){
   case 'guard':return held?.origin.alive&&s.guardable;
   case 'wave':case 'absorb':return s.free&&p.counterReady&&p.counterUntil>b.time&&!b.absorption&&!b.counterCharge;
   case 'potion':return s.free&&p.health<b.maxHealth*.5&&b.canUsePotion;
   case 'skill':return s.free&&b.canUseSkill;
   case 'broken':return b.breakLaugh&&!b.breakLaugh.active;
   case 'laugh':return s.free&&p.pose<b.maxPose*.3;
   case 'red':return red?.state==='windup'&&red.move?.unblockable&&!red.hitResolved;
   default:return true;
  }
 }
 function combat(s){
  if(cue){
   const hint=cue;
   if(!valid(hint.id,s)){held=null;end();return;}
   if(clock>=hint.end){
    if(hint.kind==='intro')mark(hint.id);else seenHint(hint.id);
    end(hint.kind==='intro' ? .11 : .76);return;
   }
   if(hint.optional&&hint.id!=='wave'&&clock-hint.start>=.85)seenHint(hint.id);
   return;
  }
  if(clock<gap||clock<afterGuard)return;
  const meter=meters.find(([id])=>!done[id]);
  if(first&&meter){
   show(meter[0],meter[1],2.05,{kind:'intro',stop:true,targets:[meter[2]],dim:.82});return;
  }
  if(!learned('broken')&&valid('broken',s)){
   show('broken','你破绷啦！',2.1,{kind:'urgent',targets:['#player-guard'],optional:true});return;
  }
  if(!done.guard&&s.guardable&&b.enemies.length===1&&b.enemy.state==='windup'&&!b.enemy.hitResolved&&!b.enemy.move?.unblockable&&b.enemy.move?.kind!=='projectile'){
   const left=b.enemy.hitAt-b.enemy.elapsed;
   if(left>0&&left<=.32){slow=.34;slowUntil=clock+.2;}
   return;
  }
  if(!s.free)return;
  if(!done.absorb&&b.canAbsorbGold&&valid('absorb',s)){
   show('absorb','{Mouse1} 汲取格挡的金光，回血、攒能量',Infinity,{stop:true,targets:['#gold-shortcut']});return;
  }
  if(!learned('red')){
   red=b.enemies.find(e=>e.alive&&e.state==='windup'&&e.move?.unblockable&&!e.hitResolved&&e.hitAt-e.elapsed>.18);
   if(red){show('red','红招挡不住！轻按 {ShiftLeft} 闪避',1.95,{slow:.32,slowFor:1.35,optional:true});return;}
  }
  if(!learned('potion')&&valid('potion',s)){show('potion','{KeyH} 喝一口回血',3,{targets:['#potion-use'],optional:true});return;}
  if(learned('broken')&&!learned('laugh')&&valid('laugh',s)){show('laugh','又要绷不住了！找个安全处按 {Laugh} 回绷',3.1,{targets:['#player-guard'],optional:true});return;}
  if(done.absorb&&!learned('wave')&&valid('wave',s)){
   show('wave','金光也能发波。{Mouse0} 发射！',2.7,{targets:['#gold-shortcut'],slow:.55,slowFor:.85,optional:true});return;
  }
  if(!learned('skill')&&valid('skill',s)&&b.skillStats?.energyCost){
   show('skill','能量够了，{KeyE} 试试技能！',2.75,{targets:['#skill-shortcut'],slow:.5,slowFor:1.15,optional:true});return;
  }
  if(first&&!done.attack){
   const next=basics.find(([id])=>!learned(id));
   if(next)show(...next,next[0]==='attack'?Infinity:4.6,{basic:true});
  }
 }
 function board(){
  if(learned('board')||!data.boardPrepared||run().selected?.layer!==1||!byId('equipment-dialog').classList.contains('prebattle'))return view.hide();
  const installed=gear.loadout.installed??[];
  const piece=id=>'#assembly-pieces [data-item-id="'+id+'"]';
  const junk=piece(scrap);
  let key,text,targets;
  if(!installed.includes(scrap)&&installed.some(id=>!data.initial.includes(id))){
   mark('board');flush();return view.hide();
  }
  if(gear.heldItem===scrap){
   key='trash';text=pad()?'移到回收站，确认卸下':'拖到回收站';targets=['#equipment-recycle'];
  }else if(gear.holding){
   key='place';text='放进空格';const p=data.socket;
   targets=p&&gear.heldItem===spare?['.assembly-cell[data-x="'+p.x+'"][data-y="'+p.y+'"]']:['#assembly-board'];
  }else if(!byId('equipment-picker').hidden){
   key='choose';text='换件有用的';targets=['#equipment-list [data-item-id="'+spare+'"]'];
  }else if(installed.includes(scrap)){
   if(!done.boardIntro){key='boardIntro';text='装在这里，才会生效';targets=['#assembly-board'];}
   else if(!done.boardSkill&&gear.loadout.skill){key='boardSkill';text='技能只能装一个';targets=[piece(gear.loadout.skill)];}
   else{key='remove';text=pad()?'{RemovePiece} 卸下「教程专用垃圾」':'「教程专用垃圾」拖进回收站';targets=[junk,'#equipment-recycle'];}
  }else{key='add';text='添加一件新装备';targets=['#equipment-add'];}
  if(boardStep!==key){boardStep=key;boardSince=clock;}
  if((key==='boardIntro'||key==='boardSkill')&&clock-boardSince>2.15)mark(key);
  view.draw(key,text,targets,(key==='boardIntro'||key==='boardSkill') ? .46 : .18,'board');
 }
 function reward(){
  const stage=run().aftermath.stage;
  if(encounter)clear();
  if(boardStep!==stage){story=clock;boardStep=stage;}
  if(run().selected?.layer!==0||stage==='opened'||document.querySelector('dialog[open]'))return view.hide();
  const chest=stage==='unopened',id=chest?'chest':'gates';

  const targets=project(chest);
  if(!chest)targets.push('#victory-minimap');
  // Near an interactable the game already supplies its live key icon and action.
  const close=!byId('victory-interaction').hidden;
  if(close)targets.push('#victory-interaction');
  view.draw(id,close?'':chest?'靠近宝箱':'请选择你的路线',targets,clock-story<2 ? .63 : .26,'reward');
 }
 function tick(time){
  const dt=Math.min(.1,Math.max(0,(time-last)/1000));last=time;
  if(!active()){if(encounter||cue||boardStep)clear();return false;}
  if(settings.opened||document.hidden){view.hide();return !!cue?.stop;}
  clock+=dt;
  if(clock>=slowUntil)slow=1;
  if(gear.opened){
   if(byId('equipment-detail')?.open)view.hide();else board();
   flush();return false;
  }
  if(run().aftermath){reward();return false;}
  if(!encounter||run().status!=='battle'||b.allDefeated||b.player.health<=0){clear();return false;}
  combat(state());flush();
  if(cue){
   view.draw(cue.id,cue.text,cue.targets,cue.dim,cue.kind);
  }else view.hide();
  return !!cue?.stop;
 }
 const api={start,enter,prepare,detach,refreshSettings,consume,observe,tick,deferStrike,
  get active(){return active();},get next(){return eligible&&!paired();},
  get scale(){return active()?slow:1;},get frozen(){return active()&&!!cue?.stop;},
  get waitingForAttack(){return active()&&first&&!done.attack;},get openingJab(){return active()&&jab;}
 };
 return api;
}
