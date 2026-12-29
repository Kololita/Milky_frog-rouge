import {guideKey,prepareGuidedRun,prepareSecondBoard,scrap,spare} from './run-guide-kit.js';
import {createGuideView} from './run-guide-view.js';
import {ENERGY_STATS} from './battle-values.js';

// Two fully connected punch chains deal 2 × 86 × .85 × .9 ≈ 132 damage.
const shellMax=51;
const meters=[
 ['health','这是血条。没血，就没你了。','#player-health'],
 ['pose','这是绷条。挨打太多，真会绷不住。','#player-guard'],
 ['energy','这是能量条。攒能量，放技能。','#player-energy']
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
 let cue=null,clock=0,gap=0,held=null,slow=1,slowUntil=0,red=null,story=0,boardStep='',shopIdle=0;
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
 function detach(){clear();shopIdle=0;data=null;done={};seen={};dirty=false;}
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
   if(mode==='reset'){data.done={};seen=data.seen={};delete data.shellHP;}
   done=data.done;data.enabled=true;clear();release();
   if(current.status==='battle')enter(current.selected);
   save();
  }else{
   const existing=!current&&readSave();
   if(existing?.run.guide){
    const saved=existing.run.guide;saved.enabled=true;
    if(mode==='reset'){saved.done={};saved.seen={};delete saved.shellHP;}
    writeSave(existing);
   }else remember(true);
  }
  refreshSettings();
 }
 function refreshSettings(){
  byId('guide-skip').hidden=paired()||!(active()||(!run()&&(eligible||readSave()?.run.guide?.enabled)));
  byId('guide-restart').hidden=paired();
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
  // Old checkpoints past the opening attack must not trap the enemy again.
  if(first)data.shellHP=Math.min(shellMax,data.shellHP??(done.attack?0:shellMax));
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
 // Only fresh button presses turn pages. Ignore axes, pointer motion and key repeats.
 const pageId=()=>cue?.kind==='intro'?cue.id:gear.opened&&['boardIntro','boardSkill'].includes(boardStep)?boardStep:null;
 function advance(repeat=false){
  if(!active()||settings.opened||document.hidden||byId('equipment-detail')?.open)return false;
  const id=pageId();
  if(!id)return false;
  if(!repeat&&!done[id]){
   mark(id);
   if(cue)end(0);else{boardStep='';view.hide();}
   flush();
  }
  return true;
 }
 let pagePointer=false;
 function swallow(e){e.preventDefault();e.stopImmediatePropagation();}
 window.addEventListener('keydown',e=>{
  if(!['Escape','F5','F11','F12'].includes(e.code)&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&advance(e.repeat))swallow(e);
 },true);
 window.addEventListener('pointerdown',e=>{
  pagePointer=advance();
  if(pagePointer)swallow(e);
 },true);
 for(const type of ['mousedown','click','contextmenu'])window.addEventListener(type,e=>{
  if(pagePointer&&e.detail!==0){swallow(e);if(type==='click')pagePointer=false;}
 },true);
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
   case 'practice':return api.shellFraction>0;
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
   if(!valid(hint.id,s)||hint.optional&&hint.id!=='broken'&&valid('broken',s)&&!learned('broken')){held=null;end();return;}
   if(clock>=hint.end){
    if(hint.kind==='intro')mark(hint.id);else seenHint(hint.id);
    end(hint.kind==='intro' ? .11 : .76);return;
   }
   if(hint.optional&&['broken','red'].includes(hint.id)&&clock-hint.start>=.85)seenHint(hint.id);
   return;
  }
  if(clock<gap||clock<afterGuard)return;
  if(b.surge?.phase===2&&!b.surge.scene&&s.locked&&!done.duoTip){
   if(!done.duoLock){
    const tip=settings.values.manualLock?'点按 {KeyQ} 换目标，长按解除':'按朝向切换目标，再按 {KeyQ} 解除锁定';
    show('duoLock',tip+'　按任意键继续',Infinity,{kind:'intro',stop:true});
   }else show('duoTip','设置里可切换手动锁敌模式　按任意键继续',Infinity,{kind:'intro',stop:true});
   return;
  }
  const meter=meters.find(([id])=>!done[id]);
  if(first&&meter){
   show(meter[0],meter[1]+'　按任意键继续',Infinity,{kind:'intro',stop:true,targets:[meter[2]],dim:.82});return;
  }
  if(!learned('broken')&&valid('broken',s)){
   show('broken','你破绷啦！',2.1,{kind:'urgent',targets:['#player-guard'],dim:.54,optional:true});return;
  }
  if(!seen.practice&&api.shellFraction>0){
   show('practice','试试连续攻击，击碎定身壳',6);return;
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
  if(!learned('potion')&&valid('potion',s)){show('potion','{KeyH} 喝一口回血',8,{targets:['#potion-use'],optional:true});return;}
  if(learned('broken')&&!learned('laugh')&&valid('laugh',s)){show('laugh','又要绷不住了！找个安全处按 {Laugh} 回绷',8,{targets:['#player-guard'],optional:true});return;}
  if(done.absorb&&!learned('wave')&&valid('wave',s)){
   show('wave','金光也能发波。{Mouse0} 发射！',5,{targets:['#gold-shortcut'],slow:.55,slowFor:.85,optional:true});return;
  }
  if(!learned('skill')&&valid('skill',s)&&b.skillStats?.energyCost){
   show('skill','能量够了，{KeyE} 试试技能！',6,{targets:['#skill-shortcut'],slow:.5,slowFor:1.15,optional:true});return;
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
   key='trash';text='拆卸掉的护符会回到背包内';targets=['#equipment-recycle'];
  }else if(gear.holding){
   key='place';text='放进空格';const p=data.socket;
   targets=p&&gear.heldItem===spare?['.assembly-cell[data-x="'+p.x+'"][data-y="'+p.y+'"]']:['#assembly-board'];
  }else if(!byId('equipment-picker').hidden){
   key='choose';text='换件有用的';targets=['#equipment-list [data-item-id="'+spare+'"]'];
  }else if(installed.includes(scrap)){
   if(!done.boardIntro){key='boardIntro';text='装在这里，才会生效';targets=['#assembly-board'];}
   else if(!done.boardSkill&&gear.loadout.skill){key='boardSkill';text='技能只能装一个';targets=[piece(gear.loadout.skill)];}
   else{key='remove';text=(pad()?'{RemovePiece} 拆卸「教程专用垃圾」':'将「教程专用垃圾」拖到回收站')+'\n拆卸掉的护符会回到背包内';targets=[junk,'#equipment-recycle'];}
  }else{key='add';text='添加一件新装备';targets=['#equipment-add'];}
  boardStep=key;
  if(key==='boardIntro'||key==='boardSkill')text+='　按任意键继续';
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
 function shop(dt){
  const current=run(),leave=byId('shop-leave');
  if(!leave?.closest('dialog[open]')||done.shop)return view.hide();
  if(!data.shopId){data.shopId=current.selected.id;dirty=true;}
  if(current.selected.id!==data.shopId||current.shopEquipmentBought||Object.values(current.shopPurchases).some(Boolean)){
   mark('shop');return view.hide();
  }
  if(document.querySelectorAll('dialog[open]').length!==1)return view.hide();
  shopIdle+=dt;
  if(shopIdle<18)return view.hide();
  if(shopIdle>=26){mark('shop');return view.hide();}
  if(!seen.shop){seenHint('shop');leave.scrollIntoView({block:'nearest'});}
  view.draw('shop','', ['#shop-leave'],.28,'shop');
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
  if(run().status==='shop'){shop(dt);flush();return false;}
  if(run().aftermath){reward();return false;}
  if(!encounter||run().status!=='battle'||b.allDefeated||b.player.health<=0){clear();return false;}
  combat(state());flush();
  if(cue){
   view.draw(cue.id,cue.text,cue.targets,cue.dim,cue.kind);
  }else view.hide();
  return !!cue?.stop;
 }
 const api={advance,start,enter,prepare,detach,refreshSettings,consume,observe,tick,deferStrike,
  get active(){return active();},get next(){return eligible&&!paired();},
  get scale(){return active()?slow:1;},get frozen(){return active()&&!!cue?.stop;},
  get waitingForAttack(){return active()&&first&&data.shellHP>0&&!b.allDefeated;},
  get shellFraction(){return api.waitingForAttack&&done.attack?data.shellHP/shellMax:0;},
  hitShell(damage){
   mark('attack');
   data.shellHP=Math.max(0,Math.round((data.shellHP-damage*.7)*100)/100);
   dirty=true;
   if(data.shellHP===0){
    if(cue?.id==='practice')end(0);
    b.emit('shellBroken');
   }
  },
  get openingJab(){return active()&&jab;}
 };
 return api;
}
