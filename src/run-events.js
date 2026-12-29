import {EQUIPMENT} from './equipment-catalog.js';
import {priceScale} from './ascension.js';
import {deriveSeed,seededRandom} from './run-random.js';
import {resolveEquipment,rollSeededEquipment,nextEquipmentUpgrade} from './equipment-rolls.js';
import {fillEquipmentRewardCard} from './equipment-reward-view.js';
import {hasUnownedSkill,rollLoot,personalPool,personalSeed} from './loot.js';
import {SHOP_CATEGORIES} from './run-rules.js';
import {rollTalentChoices,ALL_TALENTS} from './run-talents.js';

const pass={label:'离开'};
const EVENT_REFORGE_COST=5;
const eventPrice=(amount,run)=>Math.round(amount*priceScale(run?.ascension));
const eventFee=(choice,run)=>choice.plan?.deposit??eventPrice(choice.costGold??0,run);
const emptyEvent={id:null,name:'此处无事发生',choices:[pass]};
const plan=(key,fields={})=>({key,...fields});
export const RUN_EVENTS=[
 {id:'survey',name:'巡山人的遗图',available:({node,run})=>node.layer<8&&run.surveyRoute(node).length===4,choices:[
  {label:'求迷问道',detail:'支付 50 金币。按顺序走完标记的 4 个房间，获得一次天赋二选一。你可以偏离路线。',costGold:50,plan:plan('guide')},
  {label:'寻找宝藏',detail:'随机标记 3 个后续可达房间。每进入一个标记房间，获得 30 金币。',plan:plan('treasure')},
 ]},
 {id:'workshop',name:'流动匠坊',available:({state})=>state.gold>=60&&state.canHinge&&state.canTrim,choices:[
  {label:'灵巧与精简',detail:'支付 40 金币。为同一件装备添加 1 个拐点并移除 1 格。',costGold:40,work:'both'},
  {label:'装备升级',detail:'支付 60 金币，升级一件装备。',costGold:60,work:'upgrade'},
  {label:'装备改装',detail:`支付 ${EVENT_REFORGE_COST} 金币重抽一件装备的被动词条。可保留原词条，或确认采用新词条。`,costGold:EVENT_REFORGE_COST,work:'reforge'},
  pass,
 ]},
 {id:'devil',name:'恶魔契约',description:'契约一旦签订，本局不可撤销。',choices:[
  {label:'同意',detail:'随机永久封闭 3 个开放格，装备可跨红格放置。实际效力为绿色占格比例的平方根。',special:'devil'},
  {label:'拒绝',detail:'本局最大生命值降低 15，至少保留 1 点生命。',lostHealth:15},
 ]},
 {id:'commission',name:'折角铸坊',equipmentChoice:true},
 {id:'apprentice',name:'学徒问道',available:({state})=>state.gold>=30,choices:[
  {label:'寻求指导',detail:'支付 30 金币，获得 1 个随机天赋。',costGold:30,talent:true},
  {label:'自学成才',detail:'连续赢得 3 场战斗后，获得 1 个随机天赋。',plan:plan('study',{remaining:3})},
 ]},
 {id:'hunt',name:'刻痕誓约',choices:[
  {label:'同意誓约',detail:ALL_TALENTS.oath[1],special:'oath'},
  {label:'拒绝誓约',detail:'失去 1 瓶血瓶。',costPotion:1},
 ]},
 {id:'relay',name:'守夜人的补给',available:({state})=>state.potions<state.capacity&&state.upgradeItems?.length>=2,choices:[
  {label:'领取药箱',detail:'补充 2 瓶血瓶。',potions:2},
  {label:'布置锻台',detail:'随机升级 2 件可升级的装备。',upgradeCount:2},
 ]},
 {id:'spring',name:'林泉祝福',available:({state})=>state.potions<state.capacity,choices:[
  {label:'饮泉',detail:'恢复全部生命值。'+ALL_TALENTS.spring[1],heal:1,special:'spring'},
  {label:'灌装',detail:'补充 2 瓶血瓶。',potions:2},
 ]},
 {id:'traveler',name:'行商交易',available:({state})=>state.potions>=1,choices:[
  {label:'装备',detail:'交出 2 瓶血瓶，获得一件升级过的蓝色装备。',costPotion:2,gear:{rarity:'blue'},upgrade:true},
  {label:'金币',detail:'交出 1 瓶血瓶，获得 100 金币。',costPotion:1,gold:100},
 ]},
 {id:'cache',name:'荆棘封印箱',repeat:.05,choices:[
  {label:'装备',detail:'获得一件蓝色或紫色装备。',gear:{rarities:['blue','purple']}},
  {label:'荆棘锁',detail:'下一场战斗的敌人最大生命提高 50%。获胜后额外获得一件紫色或金色装备。',plan:plan('cache',{healthFactor:1.5,minimumRarity:'purple'})},
 ]},
 {id:'shrine',name:'旅途神龛',choices:[
  {label:'祝祷精英',detail:'献上 1 瓶血瓶，下一场精英战开场获得 100 能量。',costPotion:1,plan:plan('eliteBlessing',{energy:100,remaining:1})},
  {label:'祝祷普通',detail:'献上 2 瓶血瓶，接下来 3 场战斗开场获得 80 能量，整场伤害提高 20%。',costPotion:2,plan:plan('blessing',{energy:80,damage:1.2,remaining:3})},
  {label:'无视神龛',detail:'失去 20 金币。',costGold:20},
 ]},
 {id:'toll',name:'渡夫的交易',choices:[
  {label:'支付摆渡费',detail:'支付 40 金币。血瓶上限提高 1，并获得 1 瓶血瓶。',costGold:40,capacity:1,potions:1},
  {label:'替渡夫送货',detail:'获得 40 金币，有 50% 概率遭遇普通敌人。',gold:40,delivery:true},
 ]},
 {id:'master',name:'武艺大师',available:({state,run})=>state.gold>=50&&hasUnownedSkill(run.inventory),choices:[
  {label:'学习武艺',detail:'支付 50 金币，从最多 2 个未拥有的随机技能中选 1 个。',costGold:50,skillCount:2},
  {label:'切磋武艺',detail:'攻击力至少 20 且最大生命至少 120 时，获得 1 个随机技能和 1 件随机武器。',skillCount:1,gear:{slot:'gloves'},spar:true},
  pass,
 ]},
 {id:'ambush',name:'荒野遭遇',repeat:.10,battle:true,choices:[{label:'迎战',detail:'进入一场普通战斗，按普通战斗规则结算。'}]},
 {id:'hiddenPool',name:'幽潭来客',rare:true,choices:[
  {label:'饮下泉水',detail:'恢复全部生命',heal:1},
  {label:'回应水底的挑战',detail:'最终首领换成隐藏首领「史莱姆牢大」',hiddenBoss:true}
 ]},
];
export function eventForNode(node,excluded=null,context=null){
 if(node.debugEventIndex!==undefined)return RUN_EVENTS[node.debugEventIndex]??emptyEvent;
 if(Object.hasOwn(node,'eventId'))return RUN_EVENTS.find(event=>event.id===node.eventId)??emptyEvent;
 const random=seededRandom((node.eventSeed??node.encounterRoll)>>>0);
 if(context){
  const history=context.run.path.map(id=>context.run.map.nodes.find(room=>room.id===id)?.eventId).filter(Boolean);
  // One draw per expedition, on the first visited event. Reloading cannot reroll it.
  if(!history.length&&context.run.map.seed!=null&&seededRandom(deriveSeed(context.run.map.seed,'hiddenPool'))()<.05)
   return RUN_EVENTS.find(e=>e.rare);
  let roll=random();
  const repeatOffers=[];
  for(const event of RUN_EVENTS.filter(entry=>entry.repeat)){
   const previous=history.lastIndexOf(event.id);
   const misses=history.length-1-previous;
   const chance=Math.min(1,event.repeat*(misses+(previous<0?1:0)));
   repeatOffers.push({event,chance});
  }
  const guaranteed=repeatOffers.filter(({chance})=>chance===1);
  if(guaranteed.length)return guaranteed[Math.floor(roll*guaranteed.length)].event;
  const total=repeatOffers.reduce((sum,offer)=>sum+offer.chance,0);
  roll*=Math.max(1,total);
  for(const {event,chance} of repeatOffers){roll-=chance;if(roll<0)return event;}
 }
 const available=RUN_EVENTS.filter(event=>!event.rare&&!event.repeat&&!excluded?.has(event.id)&&
  (context?(!event.available||event.available({...context,node})):event.id!=='survey'||node.layer<8));
 return available.length?available[Math.floor(random()*available.length)]:emptyEvent;
}
function planAvailable(run,node,value){
 if(!run||!value)return true;
 if(run.plans[value.key]&&!run.plans[value.key].failed&&run.plans[value.key].remaining!==0)return false;
 if(value.key==='guide')return run.surveyRoute(node).length===4;
 if(value.key==='treasure')return node.next.length>0;
 return true;
}
export function resolveRunEvent(node,choice,state,inventory=[],run=null){
 const option=eventForNode(node).choices?.[choice];
 if(!option||!planAvailable(run,node,option.plan)||(state.gold??0)<eventFee(option,run)||state.potions<(option.costPotion??0))return null;
 if(option.work&&!(option.work==='both'?state.canBoth:option.work==='upgrade'?state.upgradeItems?.length:state.canReforge))return null;
 if(option.spar&&((state.attack??0)<20||state.maxHealth<120))return null;
 const seed=deriveSeed(node.eventSeed??node.encounterRoll,`choice:${choice}`);
 const seat=run?.lootSeat,own=personalSeed(seed,seat);
 const roll=(domain,settings)=>rollLoot('monster',seededRandom(deriveSeed(own,domain)),inventory,undefined,{...settings,seat,poolSeed:node.eventSeed??node.encounterRoll,ascension:run?.ascension});
 const gear=option.gear?(roll('gear',{...option.gear,count:1})[0]??roll('gear-copy',{...option.gear,count:1,allowCopies:true})[0]):null;
 const skills=option.skillCount?roll('skill',{slot:'skill',count:option.skillCount}):[];
 if(option.gear&&!gear||option.skillCount&&!skills.length)return null;
 const reward=id=>{
  const shape=rollSeededEquipment(id,deriveSeed(own,`shape:${id}`));
  return {item:id,roll:shape,upgrade:option.upgrade?nextEquipmentUpgrade(id,shape):null};
 };
 const upgrades=[...(state.upgradeItems??[])],upgraded=[];
 const random=seededRandom(deriveSeed(seed,'upgrades'));
 while(upgraded.length<(option.upgradeCount??0)&&upgrades.length)upgraded.push(upgrades.splice(Math.floor(random()*upgrades.length),1)[0]);
 if(option.upgradeCount&&upgraded.length<option.upgradeCount)return null;
 const potionCost=option.costPotion??0;
 return {gold:(state.gold??0)-eventFee(option,run)+(run?.eventGold?.(option.gold??0)??option.gold??0),
  health:option.heal===1?state.maxHealth:state.health,
  potions:Math.min(state.capacity+(option.capacity??0),state.potions-potionCost+(option.potions??0)),potionCost,
  capacity:option.capacity,plan:option.plan,work:option.work,upgraded,
  rewards:gear?[reward(gear)]:[],choices:skills.map(reward),
  talent:option.special??(option.talent?rollTalentChoices(seededRandom(deriveSeed(seed,'talent')))[0]:null),
  lostHealth:option.lostHealth,ambush:Boolean(option.delivery&&seededRandom(deriveSeed(seed,'delivery'))()<.5)};
}
const grades=['white','green','blue','purple','gold'];
const gradeNames=['白色','绿色','蓝色','紫色','金色'];
export function workshopFee(level){return level<4?20+5*level:null;}
export function rollWorkshopOffers(node,inventory,protection,ascension,level=0,seat=0){
 const seed=node.eventSeed??node.encounterRoll;
 return SHOP_CATEGORIES.filter(([slot])=>slot!=='skill').map(([slot,label])=>{
  const random=seededRandom(deriveSeed(personalSeed(seed,seat),'workshop-offers:'+slot));
  const pool=personalPool(EQUIPMENT.filter(i=>i.slot===slot&&i.droppable!==false),seat,seed,3);
  const offers=[];
  // Fixed random quantiles across payments. The target grade gets the most weight.
  for(let n=0;n<3;n++){
   const groups=grades.map((grade,i)=>({items:pool.filter(item=>item.rarity===grade),weight:Math.pow(.24,Math.abs(i-level))})).filter(g=>g.items.length);
   let roll=random()*groups.reduce((sum,g)=>sum+g.weight,0);
   const group=groups.find(g=>(roll-=g.weight)<0)??groups.at(-1);
   const base=group.items[Math.floor(random()*group.items.length)];
   pool.splice(pool.indexOf(base),1);
   let id=base.id,copy=0;
   while(inventory.includes(id))id=base.id+'~'+(++copy);
   const shape=rollSeededEquipment(id,deriveSeed(personalSeed(seed,seat),'workshop-shape:'+id));
   offers.push({item:resolveEquipment(id,shape),roll:shape});
  }
  return {slot,label:slot==='armor'?'护甲':label,offers};
 });
}
export function createRunEventUI(doc,{state,apply,award,mountToolbar,updateToolbar,updateRoute=()=>{},saveProgress=()=>{},awardTalent=()=>{},openWorkshop=()=>false,reforge,startAmbush=()=>{}}){
 const dialog=doc.createElement('dialog');dialog.id='run-event-dialog';dialog.className='run-room-dialog';doc.body.append(dialog);
 const scroll=doc.createElement('div'),panel=doc.createElement('div');
 scroll.className='run-room-scroll';panel.className='run-event-panel';
 const layout=doc.createElement('div');layout.className='event-layout';
 layout.append(panel);scroll.append(layout);dialog.append(scroll);
 dialog.setAttribute('aria-labelledby','run-event-title');
 dialog.addEventListener('cancel',e=>e.preventDefault());
 let refresh=()=>{};
 return {get mapHost(){return dialog.open?layout:null;},close(){reforge?.close();dialog.close();refresh=()=>{};},refresh(){if(dialog.open)refresh();},open(node,run,leave){
  const event=eventForNode(node);panel.replaceChildren();
  const heading=doc.createElement('h2');
  const resources=doc.createElement('p'),story=doc.createElement('p'),options=doc.createElement('div');
  heading.id='run-event-title';heading.textContent=event.name;story.textContent=event.description??'';
  story.hidden=!story.textContent;options.className='run-event-options';
  resources.className='run-event-resources';
  panel.append(heading,resources,story,options);
  const availability=[];let unavailableExit;
  refresh=()=>{
   const current=state();
   resources.textContent=`生命 ${Math.floor(current.health)} / ${Math.floor(current.maxHealth)} · 血瓶 ${current.potions} / ${current.capacity}`;
   for(const [button,index] of availability){
    const choice=event.choices[index];
    button.hidden=Boolean(run.eventResult?.modify&&choice.work!=='reforge'&&choice!==pass);
    button.disabled=!resolveRunEvent(node,index,{...current,gold:run.gold},run.inventory,run);
   }
   if(availability.length&&availability.every(([button])=>button.hidden||button.disabled)){
    unavailableExit??=nextButton('离开',finish);
    options.append(unavailableExit);
   }else unavailableExit?.remove();
  };
  function nextButton(label,onClick,className='run-event-confirm'){
   const next=doc.createElement('button');next.type='button';next.className=className;
   next.textContent=label;next.addEventListener('click',onClick);return next;
  }
  const finish=()=>{dialog.close();leave();};
  function openReforge(effect){
   const progress=run.eventResult?.modify?run.eventResult:{modify:true,attempts:0};
   const attempt=(progress.attempts??0)-(progress.pending?1:0);
   reforge?.open({
    pending:progress.pending,seed:deriveSeed(run.seedFor('event-reforge'),`attempt:${attempt}`),
    onReveal(id){
     if(!effect||run.gold<eventPrice(EVENT_REFORGE_COST,run))return false;
     run.gold=effect.gold;run.eventResult={...progress,attempts:attempt+1,pending:id};
     refresh();updateToolbar?.();saveProgress();
     return true;
    },
    onDone(){run.eventResult.pending=null;refresh();updateToolbar?.();saveProgress();},
   });
  }
  function grant(reward){
   if(run.inventory.includes(reward.item))return;
   run.inventory.push(reward.item);run.equipmentRolls[reward.item]=reward.roll;
   award(resolveEquipment(reward.item,reward.roll,reward.upgrade),reward.roll,reward.upgrade);
  }
  function showOutcome(result){
   availability.length=0;options.replaceChildren();refresh();
   const rewards=result.rewards??(result.item?[result]:[]);
   for(const reward of rewards){
    const card=doc.createElement('article');
    fillEquipmentRewardCard(doc,card,resolveEquipment(reward.item,reward.roll,reward.upgrade));
    options.append(card);
   }
   if(result.talent){
    const talent=ALL_TALENTS[result.talent],card=doc.createElement('p');
    card.textContent=`${talent[0]} · ${talent[1]}`;options.append(card);
   }
   story.textContent=result.message??'';story.hidden=!story.textContent;
   const choices=result.choices??[];
   let selected=null;
   const next=nextButton('确认',()=>{
    if(choices.length&&!selected)return;
    if(selected)grant(selected);
    finish();
   });
   next.disabled=choices.length>0;
   const cards=doc.createElement('div');cards.className='run-event-offers';
   for(const reward of choices){
    const card=nextButton('',()=>{
     selected=reward;next.disabled=false;
     for(const other of cards.children){other.classList.toggle('selected',other===card);other.setAttribute('aria-pressed',String(other===card));}
    },'');
    card.setAttribute('aria-pressed','false');
    fillEquipmentRewardCard(doc,card,resolveEquipment(reward.item,reward.roll,reward.upgrade));cards.append(card);
   }
   options.append(cards,next);(choices.length?cards.firstElementChild:next)?.focus();
  }
  if(event.equipmentChoice){
   let level=node.forgeLevel??0;
   let claimed=false;
   function showCategories(){
    options.replaceChildren();
    const categories=rollWorkshopOffers(node,run.inventory,run.lootProtection,run.ascension,level,run.lootSeat);
    const fee=workshopFee(level);
    story.hidden=false;
    story.textContent='当前预期稀有度 · '+gradeNames[level]+'　加工后提高高品质装备的出现概率。';
    const pay=nextButton(fee==null?'已达最高预期稀有度':'给加工费 · '+fee+' 金币',()=>{
     if(claimed||fee==null||run.gold<fee||level!==(node.forgeLevel??0))return;
     run.gold-=fee;node.forgeLevel=++level;refresh();updateToolbar?.();saveProgress();showCategories();
    },'');
    pay.disabled=fee==null||run.gold<fee;options.append(pay);
    for(const category of categories){
     const button=nextButton(category.label,()=>showOffers(category),'');
     const detail=doc.createElement('span');
     detail.textContent=`获得一件${category.label}`;
     button.append(detail);
     button.disabled=!category.offers.length;
     options.append(button);
    }
    if(categories.every(category=>!category.offers.length))options.append(nextButton('离开',finish));
   }
   function showOffers({label,offers}){
    if(claimed||!offers.length)return;
    heading.textContent=`${event.name} · ${label}`;
    const cards=doc.createElement('div');cards.className='run-event-offers';
    let selected=null;
    const confirm=nextButton('确认',()=>{
     if(claimed||!selected||run.inventory.includes(selected.item.id))return;
     claimed=true;
     grant({item:selected.item.id,roll:selected.roll});finish();
    });
    confirm.disabled=true;
    for(const offer of offers){
     const card=doc.createElement('button');card.type='button';fillEquipmentRewardCard(doc,card,offer.item);
     card.setAttribute('aria-pressed','false');
     card.addEventListener('click',()=>{
      selected=offer;confirm.disabled=false;
      for(const other of cards.children){
       other.classList.toggle('selected',other===card);
       other.setAttribute('aria-pressed',String(other===card));
      }
     });
     cards.append(card);
    }
    const actions=doc.createElement('div');actions.className='run-event-offer-actions';
    const back=nextButton('返回',()=>{heading.textContent=event.name;showCategories();options.children[0]?.focus();},'');
    actions.append(back,confirm);options.replaceChildren(cards,actions);
    cards.children[0].focus();
   }
   showCategories();
  }else if(event.battle){
   options.append(nextButton('迎战',()=>{dialog.close();startAmbush(node,run);}));
  }else if(run.eventResult&&!run.eventResult.modify){
   showOutcome(run.eventResult);
  }else{
  let chosen=false;
  for(let i=0;i<event.choices.length;i++){
   const choice=event.choices[i];if(run.eventResult?.modify&&choice.work!=='reforge'&&choice!==pass)continue;
   const button=doc.createElement('button'),name=doc.createElement('strong');
   button.type='button';name.textContent=choice.label;button.append(name);
   const baseDescription=choice.spar&&((state().attack??0)<20||state().maxHealth<120)?'你的实力不足，无法切磋':typeof choice.detail==='function'?choice.detail(run,node):choice.detail;
   const rewardGold=choice.gold??choice.plan?.rewardGold??choice.plan?.bonus??(choice.plan?.key==='treasure'?30:0);
   let description=baseDescription;
   if(choice.costGold)description=description?.replace(`${choice.costGold} 金币`,`${eventFee(choice,run)} 金币`);
   if(rewardGold)description=description?.replace(`${rewardGold} 金币`,`${run.eventGold(rewardGold)} 金币`);
   if(description){const detail=doc.createElement('span');detail.textContent=description;button.append(detail);}
   availability.push([button,i]);options.append(button);
   button.addEventListener('click',()=>{
    if(chosen)return;
    const effect=resolveRunEvent(node,i,{...state(),gold:run.gold},run.inventory,run);
    if(!effect)return;
    if(effect.work==='reforge'){openReforge(effect);return;}
    const settle=()=>{
     chosen=true;run.gold=effect.gold;apply(effect);
     if(choice.hiddenBoss)run.revealSurge();
     if(effect.plan)run.setEventPlan(effect.plan);
     if(choice===pass){finish();return;}
     if(effect.talent){run.talents={...run.talents,[effect.talent]:(run.talents[effect.talent]??0)+1};awardTalent(run.talents);}
     for(const reward of effect.rewards)grant(reward);
     const upgraded=effect.upgraded.map(id=>effect.upgradeNames?.[id]??resolveEquipment(id,run.equipmentRolls[id])?.name).join('、');
     const message=upgraded?'已升级 · '+upgraded:effect.ambush?'获得报酬，途中遇袭！确认后准备战斗。':description;
     run.eventResult={rewards:effect.rewards,choices:effect.choices,talent:effect.talent,message,ambush:effect.ambush};
     showOutcome(run.eventResult);updateToolbar?.();updateRoute();saveProgress();
    };
    if(effect.work){openWorkshop(effect.work,settle);return;}
    settle();
   });
  }
  }
  refresh();mountToolbar?.(dialog);dialog.showModal();scroll.scrollTop=0;
  if(run.eventResult?.modify&&run.eventResult.pending)openReforge();
 }};
}
