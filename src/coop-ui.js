import {SELECTABLE_ENCOUNTERS} from './encounters.js';
import {createRouteHold,BOON_SECONDS,ROUTE_SECONDS} from './coop-route.js';
import {openLink} from './coop-link.js';
import {createCoopBattle,scaleCoopEnemies} from './coop-battle.js';
import {newMapSeed} from './run-random.js';
import {RUN_EVENTS} from './run-events.js';
import {ALL_TALENTS} from './run-talents.js';
import {resolveEquipment} from './equipment-rolls.js';
import {ASCENSIONS} from './ascension.js';
import './coop.css';

export function createCoop({battle:b,profile,readPose,readScene,animation,launch,resetGame,clear,avatar}){
 const $=id=>document.getElementById(id),entry=$('home-coop');
 if(!entry)return;
 document.body.insertAdjacentHTML('beforeend',`
 <dialog class="duo" id="duo-lobby">
 <header>奶蛙　 /　局域网 · 02<button id="duo-exit">离开</button></header>
 <h2>双人联机</h2>
 <p id="duo-status" role="status">两台设备连接同一网络，房主创建房间后分享邀请链接。</p>
 <section id="duo-entry"><label>进阶 <select id="duo-rank"></select></label><button id="duo-host" class="primary">创建房间</button>
 <hr><label>房间码 <input id="duo-code" inputmode="numeric" maxlength="6" placeholder="六位数字"></label>
 <button id="duo-join">加入房间</button></section>
 <section id="duo-room" hidden><b id="duo-room-code"></b><div id="duo-links"></div><button id="duo-copy" hidden>复制邀请链接</button><button id="duo-copy6" hidden>复制 IPv6 备用链接</button><small id="duo-help" hidden></small><details id="duo-additional" hidden><summary>其他网卡地址</summary><div id="duo-more"></div></details>
 <div id="duo-difficulty" hidden><label>玩法 <select id="duo-mode"><option value="">双人远征</option></select></label><label>我的进阶 <select id="duo-choice"></select></label>
 <small id="duo-penalty"></small><div id="duo-peer-rank"></div>
 <button class="primary" id="duo-begin">确认进阶</button></div></section>
 <footer>敌人生命 ×2.5　伤害同单人　无友伤<br>一人倒地后队友可继续战斗，胜利后倒地者恢复 25% 生命。<br>两人同圈选赠礼约 ${BOON_SECONDS.toFixed(1)} 秒，选路约 ${ROUTE_SECONDS.toFixed(1)} 秒。事件到场按 E / 手柄 X 互动。装备和事件收益各自结算。联机不覆盖单人存档。非战斗时按 P / 十字键左查看队友。</footer>
 </dialog>
 <button id="duo-hud" hidden><strong></strong><span></span><i></i><small></small><span class="duo-stats"></span></button>
 <dialog class="duo" id="duo-card"><header>队友档案<button id="duo-card-close">关闭</button></header><div id="duo-details"></div></dialog>
 <dialog class="duo" id="duo-wait"><header>双人联机<button id="duo-leave">退出联机</button></header><h2 id="duo-message"></h2><p>队友就绪后将自动继续。</p></dialog>`);
 const lobby=$('duo-lobby'),hud=$('duo-hud'),card=$('duo-card'),wait=$('duo-wait');
 const local=['localhost','127.0.0.1'].includes(location.hostname);
 const params=new URLSearchParams(location.search);
 const invitation=params.get('room')??new URLSearchParams(location.hash.slice(1)).get('room');
 const status=text=>$('duo-status').textContent=text;
 for(let n=0;n<6;n++)$('duo-rank').add(new Option('进阶 '+n,n));
 $('duo-host').disabled=!local;$('duo-rank').disabled=!local;
 if(invitation)$('duo-code').value=invitation;
 if(!local){
  $('duo-host').hidden=true;$('duo-rank').parentElement.hidden=true;
  $('duo-entry').querySelector('hr').hidden=true;
  if(invitation)status('邀请已填入，点击加入房间。');
 }
 const difficulty=$('duo-difficulty'),choice=$('duo-choice'),begin=$('duo-begin');
 ASCENSIONS.forEach(([name],i)=>choice.add(new Option('进阶 '+i+' · '+name,i)));
 const mode=$('duo-mode'),arenaEntry=$('arena-coop');
 const modes=new Map([['','双人远征']]);
 for(const encounter of SELECTABLE_ENCOUNTERS){
  if(encounter.kind==='training')continue;
  const label='竞技场 · '+(encounter.name??encounter.stats.name);
  modes.set(encounter.id,label);mode.add(new Option(label,encounter.id));
 }
 let generation=0,attempt=0;
 let rankReady=false,remoteRank=null,roomPose=null,rolePreview=null;
 let link,host,rank,active=false,linked=false,started=false,other,pose,seat,offline=false;
 let padLost=false;
 let frameStart=0,lastFrame=0,frameCount=0,fps=null;
 function renderFrame(now){
  if(!lastFrame||now-lastFrame>1000){frameStart=now;frameCount=0;fps=null;}
  else{
   frameCount++;
   if(now-frameStart>=1000){
    fps=Math.round(frameCount*1000/(now-frameStart));frameCount=0;frameStart=now;
   }
  }
  lastFrame=now;
 }
 let pending,stage,round,away=false,lastCard=0,lastPose=0,hold='',ping=null,lastPing=0;
 const early=new Map();
 const send=(m,fast)=>link?.send({...m,generation},fast);
 const route=createRouteHold(()=>host,send);
 const show=dialog=>{if(!dialog.open)dialog.showModal();};
 const waiting=text=>{
  hold=text;
  const awayInFight=!padLost&&b.coop&&!b.coop.finished&&(away||document.hidden);
  $('duo-message').textContent=offline?'正在重连…':awayInFight?'等待双方返回游戏':text;
  if(offline||text||awayInFight){clear();show(wait);}else wait.close();
 };
 function leave(reason){
  attempt++;link?.close();link=null;window.naiwaWindow?.stopLan?.();
  if(started){if(reason)sessionStorage.setItem('duo-end',reason);active=false;history.replaceState(null,'',location.pathname+location.search);location.reload();return;}
  generation=0;linked=offline=false;seat=null;wait.close();
  $('duo-entry').hidden=false;$('duo-room').hidden=true;difficulty.hidden=true;rankReady=false;remoteRank=null;
  if(reason)status(reason);else lobby.close();
 }
 for(const id of ['duo-exit','duo-leave'])$(id).onclick=()=>leave();
 lobby.oncancel=e=>{e.preventDefault();leave();};
 wait.oncancel=e=>e.preventDefault();
 entry.onclick=()=>{mode.value='';show(lobby);};
 if(arenaEntry)arenaEntry.onclick=()=>{$('boss-arena-dialog').close();mode.value='samurai';show(lobby);};
 async function copy(field,button,label){
  try{await navigator.clipboard.writeText(field.value);button.textContent='已复制'+label;}
  catch{
   if(field.parentElement.id==='duo-more')$('duo-additional').open=true;
   field.focus();field.select();button.textContent='已选中，按 Ctrl + C 复制';
  }
 }
 $('duo-copy').onclick=()=>copy($('duo-links').firstElementChild,$('duo-copy'),'邀请链接');
 $('duo-host').onclick=()=>connect('');
 $('duo-join').onclick=()=>{
  const code=$('duo-code').value.trim();
  if(!/^\d{6}$/.test(code))return status('请输入六位房间码');
  connect(code);
 };
 async function connect(code){
  if(link)return;
  status('正在连接…');rank=Number($('duo-rank').value);
  const token=++attempt;
  let port=5215;
  if(window.naiwaWindow?.startLan){
   try{port=await window.naiwaWindow.startLan();}
   catch{if(token===attempt)status('无法启动局域网服务，请重试。');return;}
   if(token!==attempt)return;
  }
  const server=local?'127.0.0.1:'+port:location.host;
  link=openLink({code,address:'ws://'+server+'/coop',onData:receive,onState(type,msg){
   if(type==='end'){leave(msg);return;}
   if(type==='offline'){linked=false;offline=true;waiting(hold);return;}
   if(type==='progress'&&host&&!linked){
    status(({page:'邀请页已送达，等待浏览器加载资源。',loading:'队友正在加载游戏，首次打开需要下载角色和场景。',ready:'队友已加载完毕，等待点击「加入房间」。'})[msg]);
   }
   if(type==='seat'){
    seat=msg;host=seat.host;
    $('duo-entry').hidden=true;$('duo-room').hidden=false;
    $('duo-room-code').textContent='房间　'+seat.code;
    $('duo-links').hidden=false;$('duo-links').replaceChildren();$('duo-more').replaceChildren();
    $('duo-copy').hidden=!host||!seat.ips.length;$('duo-copy').textContent='复制邀请链接';
    $('duo-additional').hidden=!host||seat.ips.length<2;
    $('duo-help').hidden=!host||!seat.ips.length;
    $('duo-copy6').hidden=true;
    if(host){
     status(seat.ips.length?'等待队友打开邀请链接。只将链接发给你的队友。':'没有可用的局域网地址。请连接 Wi-Fi 或网线后重新建房。');
     for(const ip of seat.ips){
      const el=document.createElement('input');el.readOnly=true;el.onclick=()=>el.select();
      el.value='http://'+ip+':'+port+'/?invite='+seat.invite+'&room='+seat.code;
      const extra=$('duo-links').children.length>0;
      $(extra?'duo-more':'duo-links').append(el);
      if(extra&&ip.startsWith('[')&&$('duo-copy6').hidden){
       const button=$('duo-copy6');button.hidden=false;button.textContent='复制 IPv6 备用链接';
       button.onclick=()=>copy(el,button,' IPv6 备用链接');
      }
     }
     $('duo-help').textContent='队友打不开且上方仍显示等待？'+($('duo-copy6').hidden?'':'试试 IPv6 备用链接。')+'请用浏览器直连，若校园网隔离设备，可改连同一手机热点后重新建房。';
    }
   }
   if(type==='linked'){
    linked=true;offline=false;waiting(hold);lastCard=0;
    $('duo-help').hidden=true;$('duo-copy6').hidden=true;
    if(started){send({kind:'away',value:document.hidden||padLost});return;}
    for(const id of ['duo-links','duo-copy','duo-additional'])$(id).hidden=true;
    if(host||remoteRank)sendRank();
    else status('正在同步进阶…');
   }
  }});
 }
 function start(seed){
  if(started)return;
  started=active=true;round=null;lobby.close();hud.hidden=false;
  send({kind:'away',value:document.hidden||padLost});launch(seed,rank,mode.value);refresh();
 }
 function renderRank(){
  if(started)return;
  difficulty.hidden=false;choice.value=String(rank);mode.disabled=choice.disabled=rankReady;
  const match=remoteRank?.rank===rank&&remoteRank.mode===mode.value;
  $('duo-penalty').textContent=ASCENSIONS[rank][2];
  $('duo-peer-rank').textContent=remoteRank?'队友　'+modes.get(remoteRank.mode)+' · 进阶 '+remoteRank.rank+' · '+ASCENSIONS[remoteRank.rank][0]+(remoteRank.ready?'　已确认':'　未确认'):'等待队友选择';
  begin.disabled=!linked||!match||rankReady;
  begin.textContent=rankReady?'已确认 · 等待队友':match?'确认进阶 · 准备出发':'请先选到相同玩法和进阶';
  status(!remoteRank?'正在同步进阶…':match?(mode.value?'确认后各自装配，两人就绪后开战。':'双方确认后，一起进入职业选择。'):'请选择相同的玩法、对手和进阶。');
  if(host&&match&&rankReady&&remoteRank.ready){
   const seed=newMapSeed();send({kind:'start',seed,rank,mode:mode.value});start(seed);
  }
 }
 function sendRank(){
  send({kind:'rank',rank,mode:mode.value,ready:rankReady});renderRank();
 }
 mode.onchange=choice.onchange=()=>{
  if(rankReady||started||!linked)return;
  rank=Number(choice.value);sendRank();
 };
 begin.onclick=()=>{
  if(!linked||started||rankReady||remoteRank?.rank!==rank||remoteRank.mode!==mode.value)return;
  rankReady=true;sendRank();
 };
 function inspect(){
  if(!other||offline||hold||b.coop&&!b.coop.finished)return;
  const panel=$('duo-details');panel.replaceChildren();
  const row=(tag,s)=>{const el=document.createElement(tag);el.textContent=s;panel.append(el);};
  row('h2',other.name+' · '+other.job);
  if(!other.inRun){row('p',other.activity);show(card);return;}
  row('p','生命 '+other.hp+' / '+other.max+'　血瓶 '+other.flasks+' / '+other.cap+'　金币 '+other.gold);
  row('b','额外效果');
  for(const line of other.perks.length?other.perks:['暂无'])row('p',line);
  row('b','当前装配');
  for(const line of other.items)row('p',line);
  show(card);
 }
 // Native room dialogs make the underlying HUD inert. Keep the same shortcut there.
 window.addEventListener('keydown',e=>{
  if(!active||offline||hold||e.code!=='KeyP'||e.repeat||e.target.matches?.('input,textarea')||b.coop&&!b.coop.finished)return;
  e.preventDefault();e.stopImmediatePropagation();
  toggleCard();
 },true);
 function toggleCard(){if(card.open)card.close();else inspect();}
 hud.title='查看队友档案（P / 十字键左）';
 hud.onclick=inspect;$('duo-card-close').onclick=()=>card.close();
 function refresh(){
  if(!active)return;
  const p=other;
  hud.querySelector('strong').textContent=(p?.name??'队友')+' · '+(p?.job??'选择职业中');
  hud.querySelector('span').textContent=p&&!p.inRun?p.activity:p?'♥ '+p.hp+' / '+p.max+'　血瓶 '+p.flasks+' / '+p.cap:'等待队友';
  hud.querySelector('i').hidden=!p?.inRun;
  hud.querySelector('i').style.setProperty('--life',((p?.hp??0)/(p?.max||1)*100)+'%');
  const target=b.coop&&!b.coop.finished?(b.enemy.aggro?.id??b.enemy.aim):null;
  hud.querySelector('small').textContent=(!b.player.health?'倒地 · 等待队友':p?.hp===0?'队友已倒地':target!=null?'目标 · '+(target===Number(!host)?'你':'队友'):route.state?.peer?.id!=null?'队友正在站圈':p?.inRun&&p.activity||'查看队友');
  const stats=hud.querySelector('.duo-stats');
  const recent=performance.now()-lastFrame<1500&&fps!=null;
  stats.textContent='本机 '+(recent?fps:'–')+' FPS · '+(ping??'–')+' ms';
  stats.classList.toggle('slow',!!(recent&&fps<25||ping>120));
 }
 function publish(){
  const {run,name,look}=profile(),load=b.loadout;
  const role=run?.startingUltimate??(mode.value?load.ultimate:rolePreview),ult=role&&resolveEquipment(role);
  const items=[...new Set([role,...(load.installed??[])].filter(Boolean))].map(id=>{
   const equip=resolveEquipment(id,load.rolls?.[id],load.upgrades?.[id]);
   const scale=load.scales?.[id]??1;
   return equip.name+(scale<1?'（效力 '+(scale*100).toFixed(1)+'%）':'')+'　'+(equip.description??'');
  });
  const perks=Object.entries(run?.talents??{}).map(([id,n])=>(ALL_TALENTS[id]?.[0]??id)+' ×'+n+'　'+(ALL_TALENTS[id]?.[1]??''));
  if(run?.startingBoon)perks.unshift(run.startingBoon.name+'　'+run.startingBoon.description);
  const effects={guide:'巡山路线',treasure:'寻找宝藏',bond:'铜印旅约',study:'自学成才',hunt:'无伤誓约',springShield:'下场护盾 +30',cache:'荆棘锁',blessing:'开场能量 +80，伤害 +20%',eliteBlessing:'精英战开场能量 +100',voucher:'商店优惠',rest:'休息处委托'};
  for(const [id,v] of Object.entries(run?.plans??{})){
   if(!v||v.failed)continue;
   const left=Array.isArray(v.remaining)?v.remaining.length:v.remaining;
   const label=id==='hunt'?(v.type==='elite'?'伏击誓约':'连胜誓约'):effects[id];
   if(label)perks.push(label+(left!=null?' · '+(left?'剩余 '+left:'已达成'):''));
  }
  if(run?.roomNotices)perks.push(...run.roomNotices);
  perks.push('攻击 '+b.player.attackPower+'　绷住上限 '+b.maxPose);
  const activity=hold?({
   outfit:'已确认形象',boon:'已选开局赠礼',map:'等待领取奖励',ready:'已完成装配',loot:'已处理战利品',
   departure:'已抵达传送门','shop-end':'购物完毕','rest-end':'休整完毕','event-end':'已完成事件'
  }[stage?.split('/')[0]]??'等待同步'):!run?(role?'正在选择赠礼':'正在选择职业'):'';
  const info={name,look,role,activity,inRun:!!run||!!mode.value,job:ult?.profession??ult?.name??'选择职业中',items,perks,gold:run?.gold??0,
   hp:Math.ceil(b.player.health),max:Math.ceil(b.maxHealth),flasks:b.player.potions,cap:b.potionCapacity};
  send({kind:'profile',info},true);
 }
 function returnRoom(){
  meet('lobby','等待队友返回房间',()=>{
   generation++;
   b.coop=null;started=active=away=rankReady=false;
   pending=stage=round=other=pose=roomPose=rolePreview=remoteRank=null;
   route.reset();early.clear();card.close();hud.hidden=true;avatar()?.hide();
   waiting('');resetGame();show(lobby);sendRank();
  });
 }
 // Each named step belongs to one visit. Reliable messages may arrive before
 // the local UI is ready, including immediately after reconnecting.
 function meet(key,message,done,value=true){
  if(!active)return done();
  if(pending&&stage===key)return;
  if(message)waiting(message);
  send({kind:'sync',key,value});
  barrier(key,done);
 }
 function drawScene(dt,scene){
  const local=readScene();
  if(!active||!local||roomPose?.id!==local.id||!other)return avatar()?.hide();
  avatar()?.draw(roomPose,other,dt,[],scene);
 }
 function dispatch(key,data){
  if(key!==stage||!pending){early.set(key,data);return;}
  const fn=pending;pending=null;waiting('');fn(data);
 }
 function barrier(key,fn){
  stage=key;pending=fn;
  if(early.has(key)){const data=early.get(key);early.delete(key);dispatch(key,data);}
 }
 document.addEventListener('visibilitychange',()=>{
  if(!active)return;
  send({kind:'away',value:document.hidden||padLost});
  waiting(hold);
 });
 function receive(m){
  if(m.generation!==generation)return;
  if(m.kind==='gate'&&active)route.receive(m);
  if(m.kind==='away'){away=m.value;waiting(hold);}
  if(m.kind==='rank'&&!started&&ASCENSIONS[m.rank]&&modes.has(m.mode)){
   const initial=!host&&!remoteRank;
   if(initial){rank=m.rank;mode.value=m.mode;}
   remoteRank=m;
   if(initial||rankReady&&(rank!==m.rank||mode.value!==m.mode)){rankReady=false;sendRank();}
   else renderRank();
  }
  if(m.kind==='start'&&!host&&rankReady&&rank===m.rank&&m.mode===mode.value)start(m.seed);
  if(m.kind==='scene')roomPose=m;
  if(m.kind==='ping')send({kind:'pong',at:m.at},true);
  if(m.kind==='pong')ping=Math.round(performance.now()-m.at);
  if(m.kind==='profile'){
   const changed=card.open&&JSON.stringify(other)!==JSON.stringify(m.info);
   other=m.info;refresh();
   if(changed){const top=card.scrollTop;inspect();card.scrollTop=top;}
  }
  if(m.kind==='sync')dispatch(m.key,m.value);
  if(m.kind==='fight'&&round===m.round&&b.coop){
   if(m.data.kind==='pose'){pose=m.data;b.coop.setPeer(pose);}
   else b.coop.receive(m.data);
  }
 }
 function tick(now){
  if(!active||!linked)return;
  if(now-lastPing>1500){lastPing=now;send({kind:'ping',at:now},true);}
  if(now-lastCard>320){lastCard=now;publish();refresh();}
  if(!b.coop&&now-lastPose>=50){
   const scene=readScene();
   if(scene){
    lastPose=now;
    send({kind:'scene',...scene,...animation()},true);
   }
  }
  if(b.coop&&!b.coop.finished&&now-lastPose>=30){
   lastPose=now;
   const {x,z,height,heading,rolling}=readPose(),a=b.elementalUltimate;
   send({kind:'fight',round,data:{kind:'pose',x,z,height,heading,rolling,...animation(),
    hp:b.player.health,wind:b.isFistWindActive(),rain:b.rainZone,root:a?.id==='wood'?a.target?.id:null,
    guard:b.player.counterReady,skill:a?.id,orbs:b.waves.map(w=>[w.x,w.visualY??.9,w.z]),
    chain:b.electricChain?.links.map(e=>e.id),grab:!!b.backThrow,
    carried:b.backThrow?{id:b.backThrow.target.id,visual:b.backThrow.sample.enemy}:null}},true);
  }
 }
 return {
  get active(){return active;},get rank(){return rank;},get paused(){return active&&(route.locked||offline||!!hold||!!b.coop&&!b.coop.finished&&(away||document.hidden||padLost));},
  toggleCard,renderFrame,
  setPadLost(value){
   if(padLost===value)return;
   padLost=value;
   if(!active)return;
   send({kind:'away',value:document.hidden||padLost});
   waiting(hold);
  },
  get arena(){return active&&!!mode.value;},route,returnRoom,
  get fighting(){return active&&b.coop&&!b.coop.finished;},
  ready(){
   entry.disabled=false;if(arenaEntry)arenaEntry.disabled=false;
   const reason=sessionStorage.getItem('duo-end');
   if(reason){sessionStorage.removeItem('duo-end');status(reason);}
   if(invitation||reason)show(lobby);
   if(!local&&params.has('invite'))fetch('/invite-ready',{cache:'no-store'}).catch(()=>{});
  },
  close(){if(link)leave();},tick,meet,drawScene,
  get side(){return !active?0:host?-1:1;},
  outfit(role,next){
   rolePreview=role;publish();
   meet('outfit','等待队友确认职业和形象',next);
  },
  peerReady(key){return early.has(key);},
  draw(dt){
   if(b.coop&&!b.coop.finished)avatar()?.draw(pose,other,dt,b.enemies);
   else drawScene(dt);
  },
  event(run,node,state,enter){
   const key='event/'+node.id;
   waiting('等待双方进入事件');
   if(host){
    barrier(key+'/excluded',excluded=>{
     run.beginEvent(state,excluded);
     send({kind:'sync',key,value:node.eventId});
     enter();
    });
   }else{
    const context={run,node,state:{...state,gold:run.gold}};
    const unavailable=RUN_EVENTS.filter(e=>e.available&&!e.available(context)).map(e=>e.id);
    send({kind:'sync',key:key+'/excluded',value:unavailable});
    barrier(key,id=>{node.eventId=id;run.beginEvent(state);enter();});
   }
  },
  prepare(node,start){
   if(!active)return start();
   const key='ready/'+node.id;
   waiting('等待队友完成装配');publish();
   send({kind:'sync',key,value:node.encounter});
   barrier(key,encounter=>{
    if(encounter!==node.encounter){waiting('遭遇不一致，请重新组队');return;}
    start();
   });
  },
  fight(node,player){
   if(!active)return;
   pose=roomPose=null;round=node.id;
   b.coop=createCoopBattle(b,host,data=>send({kind:'fight',round,data},data.kind==='world'),readPose);

   player.position.x+=host?-1:1;
   const key='enter/'+round;
   waiting('两人集结中');publish();
   send({kind:'sync',key,value:b.enemies.map(e=>e.maxHealth)});
   barrier(key,otherMax=>{
    scaleCoopEnemies(b.enemies,otherMax);
    lastPose=-Infinity;tick(performance.now());
   });
  },
  retire(){b.coop=null;waiting('');round=null;avatar()?.hide();}
 };
}
