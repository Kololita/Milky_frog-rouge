import {RUN_TALENTS} from './run-talents.js';
import {createRunEventUI,eventForNode} from './run-events.js';
import {equipmentShape,fillEquipmentRewardCard} from './equipment-reward-view.js';
import {renderEquipmentText} from './equipment-text.js';
import {resolveEquipment,equipmentDescription} from './equipment-rolls.js';
import {RunProgress,MAP_LAYOUT,NODE_LABELS,SHOP_CATEGORIES,EXPEDITION_RULES} from './run-map.js';
import {RARITIES,equipmentIconUrl} from './equipment.js';
import {runMapIcon} from './run-map-icons.js';
import {createMapTools} from './run-map-tools.js';

const SHOP_SERVICES=[
 {
  action:'hinge',label:'灵巧',
  effect:'为一件装备添加一个拐点。装配时可以绕拐点转动部分格子，改变装备的占地形状。',
  diagram:'<path d="M4 18h36v12H4zM16 18v12m12-12v12M78 6h12v12h12v12H78zM78 18h12v12"/><path class="service-mark" d="m18 20 8 8m0-8-8 8m62 0 8 8m0-8-8 8"/>',
 },
 {
  action:'trim',label:'精简',
  effect:'从一件装备上移除一个格子，腾出装配台空间。拐点无法移除，剩余格子须保持连通，角相接也算连通。',
  diagram:'<path d="M10 6h24v24H10zM22 6v24M10 18h24M66 6h12v12h12v12H66zM66 18h12v12"/><rect class="service-removed" x="22" y="6" width="12" height="12"/><path class="service-mark" d="m24 8 8 8m0-8-8 8"/>',
 },
];
const MAP_PREVIEW_STATES=new Set(['event','rest','shop','reward','startingReward']);
const CHEST_REVEAL_DELAY_MS=1000;
export function createRunUI(doc,{coop,preferredRank=()=>4,eventState=()=>({}),applyEvent=()=>{},onNew=()=>{},stage, onMap=()=>{},prepare=()=>{},startBattle=()=>{},showAftermath=()=>{},animateReward=()=>{},enterRest=()=>{},award=()=>{},awardTalent=()=>{},onPotionPurchased=()=>{},openInventory=()=>{},openSettings=()=>{},openArtisan=()=>false,eventWorkshop,eventReforge,shopWorkshop,onExit=()=>{},saveStore,getAssembly=()=>({}),onSaveError=()=>{}}={}){
 const screen=doc.getElementById?.('run-screen');if(!screen)return null;
 const canvas=doc.getElementById('run-map-canvas'),scroll=doc.getElementById('run-map-scroll'),result=doc.getElementById('run-result');let run=null;
 const mapTools=createMapTools(doc,scroll,canvas,doc.getElementById('run-map-tools'));
 const zoomOut=doc.getElementById('run-map-zoom-out'),zoomReset=doc.getElementById('run-map-zoom-reset'),zoomIn=doc.getElementById('run-map-zoom-in');
 const minZoom=.4,maxZoom=1.8;
 let zoom=1,openingPending=false,introFrame=null;
 const win=doc.defaultView;
 function setZoom(value,x,y){
  const next=Math.min(maxZoom,Math.max(minZoom,Math.round(value*100)/100));
  if(next===zoom)return;
  const viewport=scroll.getBoundingClientRect();
  x??=viewport.left+scroll.clientWidth/2;
  y??=viewport.top+scroll.clientHeight/2;
  const before=canvas.getBoundingClientRect();
  const relativeX=(x-before.left)/zoom,relativeY=(y-before.top)/zoom;
  zoom=next;
  canvas.style.zoom=zoom;
  mapTools.updateCursor();
  const after=canvas.getBoundingClientRect();
  scroll.scrollLeft+=after.left+relativeX*zoom-x;
  scroll.scrollTop+=after.top+relativeY*zoom-y;
  if(zoomReset)zoomReset.textContent=`${Math.round(zoom*100)}%`;
  if(zoomOut)zoomOut.disabled=zoom===minZoom;
  if(zoomIn)zoomIn.disabled=zoom===maxZoom;
 }
 scroll.addEventListener('wheel',event=>{
  if(introFrame!=null||!event.deltaY||event.shiftKey)return;
  event.preventDefault();
  setZoom(zoom*Math.exp(-Math.sign(event.deltaY)*.10),event.clientX,event.clientY);
 },{passive:false});
 zoomOut?.addEventListener('click',()=>setZoom(zoom-.1));
 zoomReset?.addEventListener('click',()=>setZoom(1));
 zoomIn?.addEventListener('click',()=>setZoom(zoom+.1));
 const toolbar=doc.getElementById('run-toolbar'),toolbarHome=toolbar.parentElement;
 const floorLabel=doc.getElementById('run-floor'),goldLabel=doc.getElementById('run-gold'),seedLabel=doc.getElementById('run-seed');
 const mapButton=doc.getElementById('run-view-map'),inventoryButton=doc.getElementById('run-view-inventory');
 const restScreen=doc.getElementById('rest-screen');
 const mapPreview=doc.createElement('dialog');mapPreview.className='run-map-preview';
 mapPreview.setAttribute('aria-label','查看地图');
 screen.after(mapPreview);
 const plansUI=doc.getElementById('run-plans');
 const loot=doc.getElementById('loot-dialog'),choices=doc.getElementById('loot-choices'),confirm=doc.getElementById('loot-confirm');let selectedReward=null;
 const leaveDialog=doc.getElementById('reward-leave-dialog');
 let leaveAction,rewardAt=Infinity,rewardSelection;
 leaveDialog?.addEventListener('close',()=>{if(!leaveDialog.open)leaveAction=null;});
 doc.getElementById('reward-leave-cancel')?.addEventListener('click',()=>leaveDialog.close());
 doc.getElementById('reward-leave-confirm')?.addEventListener('click',()=>{
  const leave=leaveAction;leaveAction=null;leaveDialog.close();leave?.();
 });
 let practiceRun=false,battleEntryPlayer;
 function saveProgress(phase){
  if(!run||practiceRun)return true;
  if(coop?.active)return coop.checkpoint(run,phase,()=>({run:run.snapshot(),player:eventState(),assembly:getAssembly(),rewardId:null}));
  if(!saveStore)return true;
  if(['lost','won'].includes(run.status))return saveStore.clear();
  const savedRun=run.snapshot();
  if(run.status==='battle'){
   savedRun.status='preparing';
   if(run.selected.type==='monster')savedRun.ordinaryBattles--;
   savedRun.lastOrdinary=battleEntryPlayer.lastOrdinary;
  }
  const player=run.status==='battle'?battleEntryPlayer.state:eventState();
  return saveStore.save({run:savedRun,player,assembly:getAssembly(),rewardId:selectedReward?.id??null});
 }
 function checkpoint(){if(!saveProgress())onSaveError();}
 confirm?.addEventListener('click',()=>{
  if(!selectedReward||!run)return;
  const {id,item,roll,upgrade}=selectedReward;
  if(selectedReward.talent){
   if(!run.claimTalent(id))return;
   awardTalent(run.talents);
  }else{
   if(!run.claimReward(id))return;
   award(item,roll,upgrade);
  }
  selectedReward=null;confirm.disabled=true;
  if(run.status==='reward'||run.status==='startingReward'){checkpoint();showLoot();return;}
  loot.close();
  if(run.status==='map')map();
  else if(run.aftermath)settleAftermath();
  else {checkpoint();showResult();}
 });
 function startAmbush(node,progress){
  detachMini();
  const eventId=node.eventId;
  progress.replaceRoom(node,{type:'monster'});
  node.eventId=eventId;
  enterNode(node);
 }
 function together(step,message,done,value=true){
  if(!coop?.active)return done(false);
  coop.meet(step,message,done,value);
 }
 function leaveEvent(node,attack=false){
  const fight=attack||Boolean(run.eventResult?.ambush);
  const challenge=node.eventId==='hiddenPool'&&run.map.rows.at(-1)[0].encounter==='surge';
  together('event-end/'+node.id,'等待队友完成事件',other=>{
   if(other==='surge')run.revealSurge();
   if(fight||other===true)return startAmbush(node,run);
   if(run?.finishEvent())map();
  },challenge?'surge':fight);
 }
 const eventUI=createRunEventUI(doc,{state:eventState,apply:applyEvent,award,mountToolbar,updateToolbar,updateRoute:showMini,saveProgress:checkpoint,awardTalent,reforge:eventReforge,startAmbush:node=>leaveEvent(node,true),
  openWorkshop:(action,done)=>eventWorkshop?.open({action,done}),
 });
 const shop=doc.createElement('dialog');shop.className='run-room-dialog';doc.body.append(shop);
 const shopScroll=doc.createElement('div'),shopPanel=doc.createElement('div');
 shopScroll.className='run-room-scroll';shopPanel.className='run-shop';
 shopScroll.append(shopPanel);shop.append(shopScroll);
 function showShop(){
  shopPanel.replaceChildren();
  const header=doc.createElement('header');header.className='run-shop-header';
  const heading=doc.createElement('h2');heading.id='run-shop-title';heading.textContent='商店';
  const {voucher}=run.plans;
  const orders=doc.createElement('span');
  orders.textContent=[
   voucher&&`${voucher.label}工票 × ${voucher.usesLeft??1}`,
   ...run.roomNotices.filter(notice=>notice.startsWith('旅契履约')),
  ].filter(Boolean).join(' · ');
  const leave=doc.createElement('button');leave.type='button';leave.id='shop-leave';leave.textContent='离开商店';
  leave.addEventListener('click',()=>{
   shop.close();
   together('shop-end/'+run.selected.id,'等待队友完成购物',()=>{if(run.finishShop())map();});
  });
  header.append(heading);
  if(orders.textContent)header.append(orders);
  header.append(leave);shopPanel.append(header);shop.setAttribute('aria-labelledby',heading.id);

  const grid=doc.createElement('div');grid.className='run-shop-grid';
  const stock=run.shopStock.map(({id,roll,price})=>({item:resolveEquipment(id,roll),roll,price:run.shopEquipmentPrice(price)}));
  for(const [slot,label] of SHOP_CATEGORIES){
   const shelf=doc.createElement('section');shelf.className=`run-shop-shelf shop-${slot}`;
   const title=doc.createElement('h3');title.textContent=label;shelf.append(title);grid.append(shelf);
   const offers=stock.filter(({item})=>item.slot===slot);
   if(!offers.length){
    const empty=doc.createElement('p');empty.className='run-shop-empty';empty.textContent='暂无商品';shelf.append(empty);
   }
   for(const {item,roll,price} of offers){
    const row=doc.createElement('article'),details=doc.createElement('div'),image=doc.createElement('img');
    const name=doc.createElement('strong'),description=doc.createElement('p'),grade=doc.createElement('small');
    const actions=doc.createElement('div'),buy=doc.createElement('button');
    row.className='run-shop-offer';row.setAttribute('data-rarity',item.rarity);
    image.src=equipmentIconUrl(item.icon);image.alt='';
    name.textContent=item.name;grade.textContent=RARITIES[item.rarity].label;
    renderEquipmentText(doc,description,equipmentDescription(item));
    details.append(name,grade);
    row.append(image,details);
    if(slot==='skill'){
     const effects=doc.createElement('details'),label=doc.createElement('summary');
     effects.className='shop-skill-effects';effects.open=true;
     label.textContent='技能效果';
     effects.append(label,description);row.append(effects);
    }else details.append(description);
    actions.className='run-shop-offer-actions';
    buy.type='button';const sold=run.inventory.includes(item.id);
    buy.textContent=sold?'已购买':`购买 · ${price} 金币`;buy.disabled=sold||price>run.gold;
    buy.addEventListener('click',()=>{if(run.buy(item.id)){award(item,roll);showShop();}});
    actions.append(equipmentShape(doc,item),buy);
    row.append(actions);shelf.append(row);
   }
  }
  const services=doc.createElement('section');services.className='run-shop-shelf shop-services';
  const title=doc.createElement('h3'),serviceGrid=doc.createElement('div');
  title.textContent='改装服务';serviceGrid.className='shop-service-grid';
  services.append(title,serviceGrid);grid.append(services);
  for(const {action,label,effect,diagram} of SHOP_SERVICES){
   const card=doc.createElement('div'),service=doc.createElement('button'),info=doc.createElement('button');
   const tip=doc.createElement('span');
   card.className='shop-service';
   tip.className='shop-service-tip';tip.id=`shop-service-tip-${action}`;
   tip.setAttribute('role','tooltip');tip.textContent=effect;
   info.type='button';info.className='shop-service-info';info.textContent='?';
   info.setAttribute('aria-label',`查看${label}效果`);info.setAttribute('aria-describedby',tip.id);
   info.addEventListener('click',()=>info.focus());
   service.type='button';service.className='shop-service-action';
   service.setAttribute('aria-describedby',tip.id);
   const price=run.shopServicePrice(action);
   service.innerHTML=`<strong>${label}</strong><svg viewBox="0 0 106 36" aria-hidden="true">${diagram}<path class="service-arrow" d="M47 18h12m-4-4 4 4-4 4"/></svg><span>${price===0?'使用工票':`${price} 金币`}</span>`;
   service.disabled=!run.canBuyService(action)||!shopWorkshop?.canOpen(action);
   service.addEventListener('click',()=>{
    if(run.canBuyService(action))shopWorkshop?.open({action,done:()=>{run.payForService(action);showShop();}});
   });
   card.append(service,info,tip);serviceGrid.append(card);
  }
  const potion=doc.createElement('button'),potionName=doc.createElement('strong'),potionPrice=doc.createElement('span');
  potion.type='button';potion.className='shop-potion-action';
  potionName.textContent='购买血瓶';potionPrice.textContent=`血瓶上限 +1 · ${run.shopServicePrice('potion')} 金币`;
  potion.append(potionName,potionPrice);
  potion.disabled=!run.canBuyService('potion');
  potion.addEventListener('click',()=>{if(run.payForService('potion')){onPotionPurchased(run);showShop();}});
  serviceGrid.append(potion);
  shopPanel.append(grid);mountToolbar(shop);if(!shop.open)shop.showModal();checkpoint();
 }
 shop.addEventListener('cancel',event=>event.preventDefault());
 function showResult(){
  mountToolbar(toolbarHome);
  doc.getElementById('run-result-title').textContent=run.status==='won'?'远征完成':run.status==='lost'?'远征失败':`战斗胜利 · +${run.lastGoldReward} 金币`;
  doc.getElementById('run-result-next').textContent=run.status==='victory'?'下一层':coop?.active?'返回原房间':'返回主菜单';result.showModal();
 }
 function settleAftermath(){
  const artisan=run.aftermath.artisan;
  const settle=()=>{
   if(!run.finishAftermath())return;
   if(run.status==='won'){detachMini();onMap();checkpoint();showResult();return;}
   run.aftermath.artisan=false;
   animateReward('claimed');mountToolbar(toolbarHome);checkpoint();
   if(artisan&&!coop?.active)openArtisan(checkpoint);
  };
  const ready=()=>together('loot/'+run.selected.id,'等待队友完成战利品选择',settle);
  if(coop?.active&&artisan&&run.aftermath.kind==='chest'&&openArtisan(ready))return;
  ready();
 }
 function revealRewards(){
  if(!run?.aftermath||run.aftermath.stage!=='opened'||mapPreview.open||doc.querySelector('dialog[open]'))return;
  rewardAt=Infinity;
  if(run.status==='reward'){showLoot(rewardSelection);rewardSelection=null;}
  else settleAftermath();
 }
 function openAftermath(){
  if(!run?.openAftermath())return false;
  animateReward('opened',run.lastGoldReward);
  rewardAt=performance.now()+(run.aftermath.kind==='chest'?CHEST_REVEAL_DELAY_MS:0);
  checkpoint();return true;
 }
 let destination=null;
 function leaveAftermath(node){
  if(run?.aftermath?.kind!=='chest')return false;
  const current=run;
  const depart=()=>{
   if(run!==current||!run.leaveAftermath())return;
   detachMini();
   rewardAt=Infinity;rewardSelection=null;selectedReward=null;
   loot.close();
   if(node&&coop?.active){destination=node;map();}
   else if(node&&!run.pendingTalentChoice)travel(node);
   else map();
  };
  const leave=()=>{
   if(!coop?.active)return depart();
   const id=run.selected.id;
   const exit=()=>together('departure/'+id,'等待队友抵达传送门',depart);
   if(run.aftermath.stage==='claimed')exit();
   else {
    rewardAt=Infinity;
    together('loot/'+id,'已放弃奖励，等待队友选择',()=>{
     run.skipChest();animateReward('claimed');mountToolbar(toolbarHome);checkpoint();
    });
   }
  };
  if(run.aftermath.stage==='claimed')leave();
  else {leaveAction=leave;leaveDialog.showModal();}
  return true;
 }
 function showLoot(rewardId){
  selectedReward=null;if(confirm)confirm.disabled=true;choices.replaceChildren();
  const rewardStatus=run.status;
  const talent=!run.lootChoices.length&&run.talentChoices.length>0;
  doc.getElementById('loot-title').textContent=talent?('选择天赋'):rewardStatus==='startingReward'
   ?run.startingBoon?.reward?.slot==='skill'?'选择开局技能':'选择开局装备'
   :`选择战利品 · +${run.lastGoldReward} 金币`;
  for(const id of talent?run.talentChoices:run.lootChoices){
   const roll={...run.lootRolls[id]},upgrade=run.lootUpgrades[id],item=talent?null:resolveEquipment(id,roll,upgrade),button=doc.createElement('button');
   button.type='button';
   if(talent){
    button.className='loot-choice';button.dataset.rarity='gold';
    const name=doc.createElement('strong'),description=doc.createElement('span');
    [name.textContent,description.textContent]=RUN_TALENTS[id];
    button.append(name,description);
   }else fillEquipmentRewardCard(doc,button,item);
   const selected=id===rewardId;
   if(selected){selectedReward={id,item,roll,upgrade,talent};confirm.disabled=false;button.classList.add('selected');}
   button.setAttribute('aria-pressed',String(selected));button.addEventListener('click',()=>{if(run?.status!==rewardStatus)return;selectedReward={id,item,roll,upgrade,talent};for(const card of choices.children){card.classList.toggle('selected',card===button);card.setAttribute('aria-pressed',String(card===button));}if(confirm)confirm.disabled=false;});choices.append(button);
  }
  if(!loot.open)loot.showModal();mountToolbar(loot);
 }
 function render(){
  const reachable=new Set(run.available().map(n=>n.id)),visited=new Set(run.path);
  const current=run.selected??run.map.nodes.find(node=>node.id===run.path.at(-1));
  if(run.status==='event'||run.status==='rest')for(const id of current.next)reachable.add(id);
  const previewSurvey=run.status==='event'&&!run.eventResult&&!run.plans.guide&&eventForNode(current).id==='survey';
  const route=previewSurvey?[current.id,...run.surveyRoute(current)]:run.guidedRoute;
  const shownRoute=!run.selected||route.includes(run.selected.id)?route:[];
  const markedEdges=new Map(shownRoute.slice(0,-1).map((id,i)=>[id,shownRoute[i+1]]));
  if(plansUI){
   const {guide,treasure,hunt,study,rest,voucher,bond,blessing,eliteBlessing,cache,cargo,springShield}=run.plans;
   const tags=[];
   function tag(label,detail){
    const node=doc.createElement('span');node.textContent=label;
    if(detail){node.title=detail;node.setAttribute('aria-label',`${label}。 ${detail}`);}
    tags.push(node);
   }
   if(guide||previewSurvey){
    const remaining=guide?.remaining.length??route.length-1;
    tag(`${previewSurvey?'巡山路线预览':'巡山路线'} · 剩 ${remaining} 步`,
     `${previewSurvey?'支付 50 金币接受委托。':''}按顺序走完绿色虚线标出的剩余 ${remaining} 个房间，可获得一次天赋二选一。偏离路线后无法领取奖励。`);
   }
   if(treasure?.remaining.length)tag(`寻找宝藏 · 剩 ${treasure.remaining.length} 处`,
    `每进入一个以绿色虚圈标出的房间，获得 ${run.eventGold(30)} 金币。`);
   if(bond){
    const goal={battle:`连续赢得 ${bond.remaining} 场战斗`,elite:`战胜 ${bond.remaining} 名精英`,rest:`进入 ${bond.remaining} 个休息处`,shop:'进入商店'}[bond.type];
    const payout=`取回 ${bond.deposit} 金币押金，并额外获得 ${run.eventGold(bond.bonus)} 金币。`;
    tag(`铜印旅约 · ${goal}`,bond.early?`在剩余 ${bond.remaining} 个房间内完成目标，即可${payout}`:`再${goal}，即可${payout}`);
   }
   if(hunt){
    const reduction=Math.round((1-(hunt.bossHealthFactor??EXPEDITION_RULES.huntBossHealthFactor))*100);
    const goal=`无伤赢得接下来的 ${hunt.remaining} 场${hunt.type==='elite'?'精英战斗':'普通战斗'}`;
    const name=hunt.type==='elite'?'伏击誓约':'连胜誓约';
    if(hunt.failed)tag(`${name} · 已失败`,'指定战斗中因敌方攻击损失了生命，誓约奖励已失效。');
    else if(hunt.remaining===0)tag(`${name} · 已完成`,`首领最大生命降低 ${reduction}%。`);
    else tag(`${name} · 剩 ${hunt.remaining} 场`,
     `${goal}后，获得 ${run.eventGold(hunt.rewardGold)} 金币，并使首领最大生命降低 ${reduction}%。敌方攻击被护盾完全吸收时，仍算无伤。`);
   }
   if(study)tag(`自学成才 · 剩 ${study.remaining} 场`,`再连续赢得 ${study.remaining} 场战斗，获得 1 个随机天赋。`);
   if(eliteBlessing)tag('祝祷精英',`下一场精英战开始时，获得 ${eliteBlessing.energy} 点能量。`);
   if(blessing){
    const remaining=blessing.remaining??1,damage=Math.round(((blessing.damage??1)-1)*100);
    tag(`祝祷普通 · 剩 ${remaining} 场`,
     `接下来的 ${remaining} 场战斗开场获得 ${blessing.energy} 点能量${damage?`，整场伤害提高 ${damage}%`:''}。`);
   }
   if(springShield)tag('林泉祝福',`下一场战斗开始时，获得 ${springShield.shield} 点护盾。`);
   if(run.cachePending)tag('荆棘锁',
    `下一场战斗的敌人最大生命提高 ${Math.round((cache.healthFactor-1)*100)}%。赢得该场战斗后，额外获得一件紫色或金色装备。`);
   if(voucher)tag(`${voucher.label}工票 × ${voucher.usesLeft??1}`,`在下一家商店可免费使用 ${voucher.usesLeft??1} 次${voucher.label}，离店后剩余工票失效。`);
   if(cargo)tag('渡夫货物','下一场普通战斗的金币掉落用于交付委托。');
   if(rest)tag(rest.action==='forge'?'锻台':'药箱',rest.action==='forge'?'下一次进入休息处可升级装备和装配台。':'下一次进入休息处可领取血瓶补给。');
   for(const notice of run.roomNotices)tag(notice);
   plansUI.replaceChildren(...tags);
   plansUI.hidden=tags.length===0;
  }
  const currentLayer=current?.layer??run.layer;
  const nodesById=new Map(run.map.nodes.map(node=>[node.id,node]));
  const pending=current?[current]:run.map.rows[run.layer].slice();
  const possible=new Set(pending.map(node=>node.id));
  for(const node of pending)for(const id of node.next){
   if(possible.has(id))continue;
   possible.add(id);pending.push(nodesById.get(id));
  }
  let paths='';
  for(const node of run.map.nodes)for(const id of node.next){
   const next=nodesById.get(id),taken=visited.has(node.id)&&(visited.has(id)||id===current?.id);
   const marked=markedEdges.get(node.id)===id;
   paths+=`<path class="${taken?'taken':marked?'guided':node===current?'next-route':''}" d="M${node.x} ${node.y} L${next.x} ${next.y}"/>`;
  }
  canvas.style.width=`${MAP_LAYOUT.width}px`;
  canvas.style.height=`${run.map.height}px`;
  const cutouts=run.map.nodes.map(node=>`<circle class="run-path-cutout ${node.type}" cx="${node.x}" cy="${node.y}"/>`).join('');
  canvas.innerHTML=`<svg class="run-paths" viewBox="0 0 ${MAP_LAYOUT.width} ${run.map.height}" preserveAspectRatio="none" stroke-dasharray="${MAP_LAYOUT.dashLength} ${MAP_LAYOUT.dashGap}" aria-hidden="true">
   <defs><mask id="run-path-mask" maskUnits="userSpaceOnUse"><rect width="${MAP_LAYOUT.width}" height="${run.map.height}" fill="white" stroke="none"/>${cutouts}</mask></defs>
   <g mask="url(#run-path-mask)">${paths}</g>
  </svg>`;
  for(const node of run.map.nodes){const label=NODE_LABELS[node.type],button=doc.createElement('button');button.type='button';button.className=`run-node ${node.type}${visited.has(node.id)?' cleared':''}${reachable.has(node.id)?' available':''}`;button.classList.toggle('treasure',run.plans.treasure?.remaining.includes(node.id)??false);button.classList.toggle('past',node.layer<currentLayer);button.style.left=`${node.x/MAP_LAYOUT.width*100}%`;button.style.top=`${node.y}px`;button.disabled=true;button.setAttribute('aria-label',`第${node.layer+1}层 ${label}`);button.innerHTML=`${runMapIcon(node)}<span>${label}</span>`;
   if(node===current){button.classList.add('room-current');button.setAttribute('aria-current','location');}
   button.classList.toggle('unreachable',!possible.has(node.id)&&!visited.has(node.id));
   button.tabIndex=-1;button.setAttribute('aria-disabled','true');
   canvas.append(button);
  }
  mapTools.mount(MAP_LAYOUT.width,run.map.height);
  updateToolbar();
 }
 function travel(node){
  if(!run||run.aftermath||!run.select(node.id))return;
  closeMapPreview(false);detachMini();screen.hidden=true;onMap();mountToolbar(toolbarHome);
  enterNode(run.selected);
 }
 function enterNode(node){
  if(['shop','event','rest'].includes(node.type)){
   if(run.status==='preparing'){
    if(node.type==='event'){
     if(coop?.active)return coop.event(run,node,eventState(),()=>enterNode(node));
     run.beginEvent(eventState());
    }
    else if(node.type==='shop')run.beginShop();
    else run.beginRest();
   }
   checkpoint();screen.hidden=true;mountToolbar(toolbarHome);
   if(run.eventResult||run.restReforge||run.restActions?.length)return interact(node);
   const key='interact/'+node.type+'/'+node.id;
   stage({type:node.type,peerReady:()=>coop?.active&&coop.peerReady(key),
    interact:()=>together(key,'',()=>interact(node))});
   approachingRoom=true;showMini();
   return;
  }
  interact(node);
 }
 function interact(node){
    approachingRoom=false;detachMini();
    if(node.type==='shop'){showShop();return;}
    if(node.type==='event'){

     checkpoint();screen.hidden=true;eventUI.open(node,run,()=>leaveEvent(node));showMini();return;
    }
    if(node.type==='rest'){

     checkpoint();screen.hidden=true;
     enterRest(()=>together('rest-end/'+node.id,'等待队友完成休整',()=>{
      if(run?.finishRest())map();
     }),{
      order:run.plans.rest?.action,
      actions:run.restActions,reforgeState:run.restReforge,seed:run.seedFor('rest-reforge'),
      saveProgress:(actions,reforgeState)=>{run.restActions=actions;run.restReforge=reforgeState;checkpoint();},
     });
     mountToolbar(restScreen);
     return;
    }
    checkpoint();
    prepare(node,()=>{
     if(coop?.active&&!saveProgress('ready'))onSaveError();
     const entry={state:eventState(),lastOrdinary:run.lastOrdinary};
     if(!run.begin())return;
     battleEntryPlayer=entry;
     checkpoint();screen.hidden=true;mountToolbar(toolbarHome);startBattle(node,run.battleStart());
    },()=>{run.cancel();map();});
 }
 function mountToolbar(host){
  if(toolbar.parentElement!==host)host.prepend(toolbar);
  updateToolbar();
 }
 function updateToolbar(){
  toolbar.hidden=!run||run.status==='battle'||Boolean(run.aftermath&&!mapPreview.open&&!loot.open);
  if(!run)return;
  const layer=run.selected?.layer??run.layer;
  const rankLabel=doc.getElementById('run-ascension');
  if(rankLabel)rankLabel.textContent='进阶 '+run.ascension;
  floorLabel.textContent=`第 ${Math.min(run.map.rows.length,layer+1)} / ${run.map.rows.length} 层`;
  goldLabel.textContent=`${run.gold} 金币`;
  seedLabel.textContent=run.map.seed;
  const choosingLoot=run.status==='reward'||run.status==='startingReward';
  mapButton.textContent=mapPreview.open?(choosingLoot&&loot.open?'返回战利品':'返回房间'):'查看地图';
  mapButton.setAttribute('aria-expanded',String(mapPreview.open));
  mapButton.disabled=!mapPreview.open&&run.status!=='map'&&!run.aftermath&&!MAP_PREVIEW_STATES.has(run.status);
  inventoryButton.disabled=run.status==='battle';
 }
 function map({save=true,paired=false}={}){
  approachingRoom=false;closeMapPreview(false);detachMini();
  if(run.status==='map'&&run.pendingTalentChoice){
   run.offerGuideTalent();screen.hidden=true;showLoot();if(save)checkpoint();return;
  }
  if(coop?.active&&run.status==='map'&&!paired){
   coop.meet('map/'+run.layer,'等待队友领取奖励',()=>map({save,paired:true}));
   return;
  }
  if(destination&&paired){
   const next=destination;destination=null;travel(next);return;
  }
  if(run.status==='map'&&run.layer>=run.map.rows.length){
   run.status='won';screen.hidden=true;onMap();checkpoint();showResult();return;
  }
  screen.hidden=true;onMap();mountToolbar(toolbarHome);
  if(run.status==='map')stage({type:'exit',route:coop?.active?coop.route:null,routeKey:'map/'+run.layer,guideId:run.guidedRoute[1],room:run.map.nodes.find(node=>node.id===run.path.at(-1))?.type,nodes:run.available().slice().sort((a,b)=>a.x-b.x),go:travel});
  if(save)checkpoint();
  if(atGates()){
   const play=openingPending&&!run.path.length&&run.layer===0;
   openingPending=false;
   if(play&&win?.requestAnimationFrame&&!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches)openRouteIntro();
   else showMini();
  }
 }
 function atGates(){
  return run?.status==='map'&&!run.selected&&run.layer<run.map.rows.length;
 }
 function centerMap(){
  const row=run.map.rows[Math.min(run.layer,run.map.rows.length-1)];
  const center=run.selected?.y??row.reduce((sum,node)=>sum+node.y,0)/row.length;
  scroll.scrollTop=Math.max(0,center*zoom-scroll.clientHeight/2);
  const reachable=run.available();
  const focus=run.selected?[run.selected]:reachable.length?reachable:row;
  const centerX=focus.reduce((sum,node)=>sum+node.x,0)/focus.length;
  scroll.scrollLeft=Math.max(0,centerX*zoom-scroll.clientWidth/2);
 }
 // The modal freezes journey input and movement until its map returns to the HUD.
 const skip=doc.createElement('button');
 skip.type='button';skip.textContent='跳过';skip.className='map-intro-skip';
 skip.addEventListener('click',()=>closeMapPreview(false));
 mapPreview.append(skip);
 function openRouteIntro(){
  viewMap();
  mapPreview.classList.add('route-intro');
  canvas.style.zoom=Math.min(1.12,scroll.clientWidth/MAP_LAYOUT.width);
  scroll.scrollTop=0;
  skip.focus({preventScroll:true});
  let start;
  function slide(now){
   start??=now;
   const elapsed=now-start;
   const t=Math.min(1,Math.max(0,(elapsed-380)/2050));
   scroll.scrollTop=(scroll.scrollHeight-scroll.clientHeight)*t*t*(3-2*t);
   if(elapsed>=2790){closeMapPreview(false);return;}
   introFrame=win.requestAnimationFrame(slide);
  }
  introFrame=win.requestAnimationFrame(slide);
 }
 function stopRouteIntro(){
  if(introFrame==null)return;
  win.cancelAnimationFrame(introFrame);introFrame=null;
  mapPreview.classList.remove('route-intro');
  canvas.style.zoom=zoom;
 }
 const mini=doc.getElementById('victory-minimap'),miniHome=mini?.parentElement;
 let approachingRoom=false;
 const hasMini=()=>Boolean(run&&(run.aftermath||atGates()||approachingRoom||eventUI.mapHost));
 function fitMini(){
  if(!mini||mini.hidden||!hasMini())return;
  const here=run.selected??run.map.nodes.find(n=>n.id===run.path.at(-1));
  const byId=new Map(run.map.nodes.map(node=>[node.id,node]));
  let frontier=here?[here]:run.available();
  const rooms=new Set(frontier);
  const survey=run.status==='event'&&eventForNode(here).id==='survey'&&(!run.eventResult||run.plans.guide);
  const depth=survey?4:2;
  for(let step=0;step<depth;step++){
   frontier=[...new Set(frontier.flatMap(node=>node.next.map(id=>byId.get(id))).filter(Boolean))];
   for(const node of frontier)rooms.add(node);
  }
  const xs=Array.from(rooms,node=>node.x);
  const left=Math.min(...xs),right=Math.max(...xs);
  const top=Math.min(...Array.from(rooms,node=>node.y));
  const bottom=here?.y??Math.max(...Array.from(rooms,node=>node.y));
  const w=mini.clientWidth,h=mini.clientHeight;
  // Reserve the shortcut strip below the player and a full icon margin on every side.
  const usable=h-mini.lastElementChild.offsetHeight;
  const scale=Math.min(w/420,usable/560,w/(right-left+132),usable/(bottom-top+132));
  const x=w/2-(left+right)*scale/2;
  const y=Math.max((66-top)*scale,usable*.87-bottom*scale);
  canvas.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
 }
 function showMini(){
  if(!mini||!hasMini()||mapPreview.open)return;
  // A modal must own its map. All other route gates share the world HUD.
  if(eventUI.mapHost)eventUI.mapHost.append(mini);
  else if(!run.aftermath)miniHome.before(mini);
  else if(mini.parentElement!==miniHome)miniHome.append(mini);
  render();
  mini.firstElementChild.append(canvas);
  mini.hidden=false;
  fitMini();
 }
 function detachMini(){
  if(!mini||mini.hidden)return;
  mini.hidden=true;
  if(mini.parentElement!==miniHome)miniHome.append(mini);
  canvas.style.transform='';
  scroll.append(canvas);
 }
 function expandMini(){
  const rect=mini.getBoundingClientRect();
  viewMap();
  if(!mapPreview.open||!rect.width||doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const sx=rect.width/mapPreview.clientWidth,sy=rect.height/mapPreview.clientHeight;
  mapPreview.animate?.([
   {transform:`translate(${rect.left}px,${rect.top}px) scale(${sx},${sy})`,borderRadius:'50px'},
   {transform:'none',borderRadius:'0px'}
  ],{duration:360,easing:'cubic-bezier(.22,.75,.18,1)'});
 }
 function toggleByKey(event){
  if(event.code!=='KeyM'||event.ctrlKey||event.altKey||event.metaKey)return;
  event.stopPropagation();event.preventDefault();
  if(!event.repeat)viewMap();
 }
 mapPreview.addEventListener('keydown',toggleByKey);
 doc.getElementById('run-event-dialog')?.addEventListener('keydown',toggleByKey);
 mini?.addEventListener('click',expandMini);
 mini?.addEventListener('keydown',ev=>{
  if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();ev.stopPropagation();expandMini();}
 });
 if(mini&&typeof ResizeObserver!=='undefined')new ResizeObserver(fitMini).observe(mini);
 let previewOrigin;
 function viewMap(){
  if(mapPreview.open){closeMapPreview();return;}
  if(previewOrigin)closeMapPreview(false);

  if(run?.status!=='map'&&!run?.aftermath&&!MAP_PREVIEW_STATES.has(run?.status))return;
  detachMini();
  previewOrigin={host:toolbar.parentElement,hidden:screen.hidden};
  mapPreview.append(screen);
  screen.hidden=false;
  mapPreview.showModal();
  mountToolbar(screen);render();centerMap();mapButton.focus();
 }
 function closeMapPreview(restoreFocus=true){
  if(!previewOrigin)return;
  stopRouteIntro();
  const {host,hidden}=previewOrigin;
  previewOrigin=null;
  if(mapPreview.open)mapPreview.close();
  screen.hidden=hidden;
  mapPreview.before(screen);
  mountToolbar(host);
  if(hasMini())showMini();
  if(restoreFocus)(mini&&!mini.hidden&&!loot.open?mini:mapButton).focus({preventScroll:true});
 }
 const api={jump(target){
  if(!target)return false;
  let node;
  if(run){
   node=run.selected??run.map.nodes.find(room=>room.id===run.path.at(-1))??run.map.rows[run.layer]?.[0];
   if(!node)return false;
   if(run.status==='battle'&&node.type==='monster'){
    run.ordinaryBattles--;run.lastOrdinary=battleEntryPlayer.lastOrdinary;
   }
   closeMapPreview(false);detachMini();leaveDialog?.close();rewardAt=Infinity;rewardSelection=null;eventUI.close();eventWorkshop?.close();shopWorkshop?.close();shop.close();result.close();loot?.close();
   battleEntryPlayer=null;selectedReward=null;
  }else{
   practiceRun=true;run=new RunProgress(undefined,null,preferredRank());onNew(null,run);
   node=run.map.nodes.find(room=>room.type===target.type);
   run.layer=node.layer;
  }
  run.replaceRoom(node,target);
  map();enterNode(node);
  return true;
 },get run(){return run;},get opened(){return !screen.hidden;},
 start(seed,setup){
  api.abandon();run=new RunProgress(seed,setup);onNew(null,run,setup?.guided);
  if(run.guide?.enabled&&run.status==='map'){
   // Start in a real room with as many post-fight route choices as possible.
   const first=run.available().sort((a,b)=>b.next.length-a.next.length)[0];
   if(first){travel(first);return;}
  }
  openingPending=true;map();
  if(run.status==='startingReward'){screen.hidden=true;showLoot();}
 },
 resume(save){
  const restored=RunProgress.restore(save.run);
  api.abandon();openingPending=restored.status==='startingReward'&&!restored.path.length;run=restored;onNew(save,run);map({save:false});
  if(run.aftermath){
   screen.hidden=true;mountToolbar(toolbarHome);
   showAftermath(run.selected,run.aftermath,true);showMini();
   if(run.aftermath.stage==='opened'){rewardAt=performance.now();rewardSelection=save.rewardId;}
  }else if(['reward','startingReward'].includes(run.status)){screen.hidden=true;showLoot(save.rewardId);}
  else if(run.status==='victory'){screen.hidden=true;showResult();}
  else if(run.status!=='map')enterNode(run.selected);
 },
 save:saveProgress,
 viewMap,openAftermath,leaveAftermath:node=>leaveAftermath(node),
 refreshEvent(){eventUI.refresh();},
 hide(){closeMapPreview(false);detachMini();screen.hidden=true;},
 abandon(){destination=null;approachingRoom=false;openingPending=false;closeMapPreview(false);detachMini();leaveDialog?.close();leaveAction=null;rewardAt=Infinity;rewardSelection=null;mapTools.reset();eventUI.close();eventWorkshop?.close();shopWorkshop?.close();shop.close();run=null;practiceRun=false;battleEntryPlayer=null;selectedReward=null;mountToolbar(toolbarHome);screen.hidden=true;result.close();loot?.close();},
 exit(){api.abandon();onExit();},
 tick(battle){
  if(run?.aftermath&&performance.now()>=rewardAt)revealRewards();
  if(run?.status!=='battle')return;
  if(coop?.active&&!battle.coop?.finished)return;
  // Only a paired throw needs its landing. Aftermath resets all ultimate poses.
  if(!battle.coop&&battle.player.health>0&&(!battle.allDefeated||battle.backThrow))return;
  const won=battle.player.health>0;
  const healthDamaged=battle.tookEnemyHealthDamage;
  run.finish(won,battle.enemies?.length??1,{healthDamaged,aftermath:won,artisan:Boolean(battle.passives?.artisan&&!healthDamaged)});
  awardTalent(run.talents);
  if(won){showAftermath(run.selected,run.aftermath,false);showMini();}
  else {onMap();showResult();}
  updateToolbar();checkpoint();
 }};
 mapButton.addEventListener('click',viewMap);
 inventoryButton.addEventListener('click',openInventory);
 doc.getElementById('run-open-settings').addEventListener('click',openSettings);
 mapPreview.addEventListener('cancel',event=>{event.preventDefault();closeMapPreview();});
 mapPreview.addEventListener('close',()=>{if(!mapPreview.open)closeMapPreview();});
 doc.getElementById('run-result-next').addEventListener('click',()=>{result.close();if(coop?.active)return coop.returnRoom();if(run?.advance())map();else api.exit();});
 result.addEventListener('cancel',event=>event.preventDefault());loot?.addEventListener('cancel',event=>event.preventDefault());return api;
}
