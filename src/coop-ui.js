import {SELECTABLE_ENCOUNTERS} from './encounters.js';
import {createRouteHold,BOON_SECONDS,ROUTE_SECONDS} from './coop-route.js';
import {createCoopSave} from './coop-save.js';
import {parseInvite,encodeInvite} from '../desktop/lan-invite.mjs';
import {openLink} from './coop-link.js';
import {createCoopBattle,scaleCoopEnemies} from './coop-battle.js';
import {newMapSeed} from './run-random.js';
import {RUN_EVENTS} from './run-events.js';
import {ALL_TALENTS} from './run-talents.js';
import {resolveEquipment} from './equipment-rolls.js';
import {ASCENSIONS} from './ascension.js';
import './coop.css';

export function createCoop({battle:b,profile,readPose,readScene,animation,launch,resetGame,clear,avatar,openSettings,closeSettings}){
 const $=id=>document.getElementById(id),entry=$('home-coop');
 if(!entry)return;
 const couch=window.couch,seatNo=window.couchSeat;
 const localEntry=$('home-local');
 if(localEntry)localEntry.onclick=()=>location.assign(location.pathname+'?local=1');
 document.body.insertAdjacentHTML('beforeend',`
 <dialog class="duo" id="duo-lobby">
 <header>奶蛙　 /　局域网 · 02<button id="duo-back">返回</button><small id="duo-esc" hidden>Esc · 设置</small></header>
 <h2>双人联机</h2>
 <p id="duo-status" role="status">本机游玩可粘贴直连邀请码或邀请链接，无需广播。也可用六位房间码搜索附近房间。</p>
 <section id="duo-entry"><label>进阶 <select id="duo-rank"></select></label><button id="duo-host" class="primary">创建房间</button>
 <button id="duo-recover" hidden></button><hr><label>加入方式 <input id="duo-code" maxlength="512" autocomplete="off" placeholder="邀请码 / 邀请链接 / 六位码"></label>
 <button id="duo-join">加入房间</button></section>
 <section id="duo-room" hidden><b id="duo-room-code"></b><div id="duo-links"></div><input id="duo-direct" readonly hidden aria-label="直连邀请码"><button id="duo-copy-direct" hidden>复制直连邀请码</button><button id="duo-copy" hidden>复制邀请链接</button><button id="duo-copy6" hidden>复制 IPv6 备用链接</button><small id="duo-help" hidden></small><details id="duo-additional" hidden><summary>其他网卡地址</summary><div id="duo-more"></div></details>
 <div id="duo-difficulty" hidden><label>玩法 <select id="duo-mode"><option value="">双人远征</option></select></label><label>我的进阶 <select id="duo-choice"></select></label>
 <button id="duo-resume" hidden></button><small id="duo-penalty"></small><div id="duo-peer-rank"></div>
 <button class="primary" id="duo-begin">确认进阶</button></div></section>
 <footer>敌人生命 ×2.5　伤害同单人　无友伤<br>一人倒地后队友可继续战斗，胜利后倒地者恢复 25% 生命。<br>战斗中双方同时打开设置暂停，任一方返回即继续。<br>两人同圈选赠礼约 ${BOON_SECONDS.toFixed(1)} 秒，选路约 ${ROUTE_SECONDS.toFixed(1)} 秒。事件到场按 E / 手柄 X 互动。装备和事件收益各自结算。联机不覆盖单人存档。非战斗时按 P / 十字键左查看队友。</footer>
 </dialog>
 <button id="duo-hud" hidden><strong></strong><span></span><i></i><small></small><span class="duo-stats"></span></button>
 <dialog class="duo" id="duo-card"><header>队友档案<button id="duo-card-close">关闭</button></header><div id="duo-details"></div></dialog>
 <dialog class="duo" id="duo-wait"><header>双人联机<small>Esc · 设置</small></header><h2 id="duo-message"></h2><p>队友就绪后将自动继续。</p></dialog>`);
 const lobby=$('duo-lobby'),hud=$('duo-hud'),card=$('duo-card'),wait=$('duo-wait');
 if(couch){
  lobby.querySelector('h2').textContent=seatNo===1?'同机双人':'2P · 手柄';
  lobby.querySelector('header').hidden=true;
  lobby.querySelector('footer').textContent=seatNo===1?'两人确认后出发 · Esc 打开设置':'方向键选择 · A 确认 · B 返回';
  $('duo-room-code').hidden=true;
  $('duo-rank').value='0';
  if(seatNo===2)$('duo-choice').parentElement.firstChild.textContent='进阶 ';
 }
 const local=['localhost','127.0.0.1'].includes(location.hostname);
 const saves=createCoopSave({getItem:k=>(window.naiwaSettings??localStorage).getItem(k),setItem:(k,v)=>(window.naiwaSettings??localStorage).setItem(k,v)});
 let restoring=false,shared;
 const resume=$('duo-resume');
 const params=new URLSearchParams(location.search);
 const fragment=new URLSearchParams(location.hash.slice(1));
 const directInvite=local&&fragment.get('join');
 const invitation=directInvite||params.get('room')||fragment.get('room');
 if(directInvite)history.replaceState(null,'',location.pathname+location.search);
 const recoveryKey='naiwa-host-room-v1';
 const recover=$('duo-recover');
 let previous;
 function refreshRecovery(){
  recover.hidden=true;
  if(!local)return;
  try{previous=JSON.parse(localStorage.getItem(recoveryKey));}catch{return;}
  if(!previous?.token||!/^\d{6}$/.test(previous.code))return;
  recover.textContent='恢复上次房间 · '+previous.code;
  recover.hidden=false;
 }
 recover.onclick=()=>{if(previous)connect(previous.code,null,previous.token);};
 function roomControls(inRoom){
  $('duo-back').hidden=inRoom;$('duo-esc').hidden=!inRoom;
  $('duo-entry').hidden=inRoom;$('duo-room').hidden=!inRoom;
 }
 const status=text=>$('duo-status').textContent=text;
 for(let n=0;n<6;n++)$('duo-rank').add(new Option('进阶 '+n,n));
 $('duo-host').disabled=!local;$('duo-rank').disabled=!local;
 if(invitation)$('duo-code').value=invitation;
 if(!local){
  $('duo-code').placeholder='六位数字或邀请链接';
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
 let padLost=false,myMenu=false,peerMenu=false;
 const menuLabel=document.querySelector('#settings-dialog .eyebrow');
 const defaultLabel=menuLabel.textContent;
 function showPause(){
  menuLabel.textContent=myMenu?(peerMenu?'双人已暂停 · 任一方返回即继续':'战斗仍在继续 · 等待队友按 Esc'):defaultLabel;
 }
 function setMenu(value){
  const open=!!(value&&active&&b.coop&&!b.coop.finished);
  if(myMenu===open)return;
  myMenu=open;showPause();
  send({kind:'menu',round,open});
 }
 function clearMenus(){myMenu=peerMenu=false;showPause();}
 let queuedWorld;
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
 function resetRound(){
  const wasPlaying=started;
  queuedWorld=null;clearMenus();
  b.coop=null;started=active=away=padLost=rankReady=restoring=false;
  pending=stage=round=other=pose=roomPose=rolePreview=remoteRank=shared=null;
  frameStart=lastFrame=frameCount=lastPing=lastCard=lastPose=0;fps=ping=null;
  route.reset();early.clear();card.close();hud.hidden=true;avatar()?.hide();
  waiting('');clear();
  if(wasPlaying)resetGame();
 }
 function leave(reason){
  const inRoom=!!seat,playing=started;
  attempt++;link?.close();link=null;if(!couch)window.naiwaWindow?.stopLan?.();
  generation=0;linked=offline=false;seat=null;
  resetRound();
  roomControls(false);difficulty.hidden=true;
  if(inRoom)closeSettings();
  refreshRecovery();
  $('duo-links').replaceChildren();$('duo-more').replaceChildren();
  if(inRoom)$('duo-code').value='';
  if(reason?.includes('原房间已过期')){recover.hidden=true;try{localStorage.removeItem(recoveryKey);}catch{}}
  status(reason||'可重新建房，也可以粘贴直连邀请码或邀请链接加入。');
  if(!reason||inRoom||playing)lobby.close();
  if(reason&&inRoom){
   entry.title=reason;
   entry.querySelector('small').textContent='重新组队';
  }
 }
 $('duo-back').onclick=()=>{if(!seat)leave();};
 lobby.oncancel=e=>{e.preventDefault();if(seat)openSettings();else leave();};
 wait.oncancel=e=>{e.preventDefault();openSettings();};
 entry.onclick=()=>{mode.value='';refreshRecovery();show(lobby);};
 if(arenaEntry)arenaEntry.onclick=()=>{$('boss-arena-dialog').close();mode.value='samurai';refreshRecovery();show(lobby);};
 async function copy(field,button,label){
  try{await navigator.clipboard.writeText(field.value);button.textContent='已复制'+label;}
  catch{
   if(field.parentElement.id==='duo-more')$('duo-additional').open=true;
   field.focus();field.select();button.textContent='已选中，按 Ctrl + C 复制';
  }
 }
 $('duo-copy').onclick=()=>copy($('duo-links').firstElementChild,$('duo-copy'),'邀请链接');
 $('duo-direct').onclick=e=>e.target.select();
 $('duo-copy-direct').onclick=()=>copy($('duo-direct'),$('duo-copy-direct'),'直连邀请码');
 $('duo-host').onclick=()=>connect('');
 $('duo-code').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('duo-join').click();}
 };
 $('duo-join').onclick=async()=>{
  if(link)return;
  const field=$('duo-code'),raw=field.value.trim();
  if(/^\d{6}$/.test(raw))return connect(raw);
  if(local){
   const parsed=parseInvite(raw);
   if(!parsed)return status('请粘贴完整的直连邀请码或本版邀请链接，或输入六位房间码。');
   return connect(parsed.code,raw);
  }
  let url;
  try{url=new URL(raw);}catch{return status('请输入六位房间码，或粘贴完整邀请链接。');}
  const code=url.searchParams.get('room');
  if(url.origin!==location.origin)return status('房主地址或端口已变化，请在浏览器中打开新链接。');
  if(url.pathname!=='/'||!url.searchParams.has('invite')||!/^\d{6}$/.test(code))return status('请粘贴完整邀请链接。');
  const token=++attempt;
  try{
   const response=await fetch(url,{method:'HEAD',cache:'no-store',redirect:'error'});
   if(!response.ok)throw Error();
   if(token!==attempt||!lobby.open)return;
   field.value=code;connect(code);
  }catch{if(token===attempt)status('无法加入，请确认邀请对应当前房间。');}
 };
 async function connect(code,invitation,recoverToken){
  if(link)return;
  status(recoverToken?'正在恢复原房间…':invitation?'正在直连房主…':code&&local?'正在局域网查找房间 '+code+'…':'正在连接…');rank=Number($('duo-rank').value);
  const token=++attempt;
  let port=location.port==='5226'?5226:5266;
  if(!couch&&window.naiwaWindow?.startLan){
   try{port=await window.naiwaWindow.startLan();}
   catch{if(token===attempt)status('无法启动局域网服务，请重试。');return;}
   if(token!==attempt)return;
  }
  const server=local?'127.0.0.1:'+port:location.host;
  const join=couch?opts=>couch.join(seatNo,opts):openLink;
  link=join({code,invitation,recover:recoverToken,address:'ws://'+server+'/coop',onData:m=>{if(token===attempt)receive(m);},onState(type,msg){
   if(token!==attempt)return;
   if(type==='end'){leave(msg);return;}
   if(type==='recovered'){
    generation=0;linked=offline=false;
    resetRound();closeSettings();saves.lobby(1);
    difficulty.hidden=true;roomControls(true);show(lobby);
    status('房主已恢复原房间，正在重新同步…');return;
   }
   if(type==='offline'){linked=false;offline=true;waiting(hold);return;}
   if(type==='progress'&&host&&!linked){
    status(({page:'邀请页已送达，等待队友启动游戏。',loading:'队友正在加载游戏，首次打开需要下载角色和场景。',ready:'队友已加载完毕，等待点击「加入房间」。'})[msg]);
   }
   if(type==='seat'){
    seat=msg;host=seat.host;
    if(!started)saves.lobby(host?-1:1);
    if(host&&!couch)try{localStorage.setItem(recoveryKey,JSON.stringify({code:seat.code,token:seat.token}));}catch{}
    roomControls(true);
    if(!started){offline=false;waiting('');}
    $('duo-room-code').textContent='房间　'+seat.code;
    $('duo-links').hidden=false;$('duo-links').replaceChildren();$('duo-more').replaceChildren();
    $('duo-copy').hidden=!host||!seat.ips.length;$('duo-copy').textContent='复制邀请链接';
    $('duo-additional').hidden=!host||seat.ips.length<2;
    $('duo-help').hidden=!host||!seat.ips.length;
    $('duo-direct').hidden=$('duo-copy-direct').hidden=!host||!seat.ips.length;
    $('duo-copy-direct').textContent='复制直连邀请码';
    $('duo-copy6').hidden=true;
    if(host){
     status(seat.ips.length?'队友已有本地版，发直连邀请码即可。首次游玩请发邀请链接。':'没有可用的局域网地址。请连接 Wi-Fi 或网线后重新建房。');
     for(const ip of seat.ips){
      const el=document.createElement('input');el.readOnly=true;el.onclick=()=>el.select();
      el.value='http://'+ip+':'+port+'/?invite='+seat.invite+'&room='+seat.code;
      const extra=$('duo-links').children.length>0;
      if(!extra)$('duo-direct').value=encodeInvite(el.value);
      $(extra?'duo-more':'duo-links').append(el);
      if(extra&&ip.startsWith('[')&&$('duo-copy6').hidden){
       const button=$('duo-copy6');button.hidden=false;button.textContent='复制 IPv6 备用链接';
       button.onclick=()=>copy(el,button,' IPv6 备用链接');
      }
     }
     $('duo-help').textContent='找不到房间时，复制邀请链接给队友。'+($('duo-copy6').hidden?'':'试试 IPv6 备用链接。')+'请用浏览器直连，若校园网隔离设备，可改连同一手机热点后重新建房。';
    }
   }
   if(type==='linked'){
    linked=true;offline=false;waiting(hold);lastCard=0;
    $('duo-help').hidden=true;$('duo-copy6').hidden=true;
    if(started){send({kind:'away',value:document.hidden||padLost});send({kind:'menu',round,open:myMenu});return;}
    for(const id of ['duo-links','duo-copy','duo-additional','duo-direct','duo-copy-direct'])$(id).hidden=true;
    if(host||remoteRank)sendRank();
    else status('正在同步进阶…');
   }
  }});
 }
 function start(seed,session,saveId){
  if(started)return;
  if(restoring&&(!shared||shared.id!==saveId))return leave('双人存档不一致，请重新组队');
  started=active=true;round=null;lobby.close();hud.hidden=false;
  const save=restoring?shared:null;
  if(!mode.value)saves.start(session,save);
  send({kind:'away',value:document.hidden||padLost});
  launch(seed,rank,mode.value,save?.data);refresh();
 }
 function matches(){
  return remoteRank?.rank===rank&&remoteRank.mode===mode.value&&
   (remoteRank.save??null)===(restoring?shared?.id:null);
 }
 function renderRank(){
  if(started)return;
  shared=saves.common(remoteRank?.ids);
  resume.hidden=!shared||!!couch&&!host;
  if(shared)resume.textContent=restoring?'取消续玩':'继续双人远征 · 第 '+Math.min(shared.data.run.layer+1,shared.data.run.map.rows.length)+' 层 · 进阶 '+shared.data.run.ascension;
  resume.disabled=rankReady;
  difficulty.hidden=false;choice.value=String(rank);mode.disabled=choice.disabled=rankReady||restoring;
  const match=matches();
  $('duo-penalty').textContent=ASCENSIONS[rank][2];
  $('duo-peer-rank').textContent=remoteRank?'队友　'+(remoteRank.save?'续玩双人远征':modes.get(remoteRank.mode))+' · 进阶 '+remoteRank.rank+' · '+ASCENSIONS[remoteRank.rank][0]+(remoteRank.ready?'　已确认':'　未确认'):'等待队友选择';
  begin.disabled=!linked||!match||rankReady;
  begin.textContent=rankReady?'已确认 · 等待队友':match?(restoring?'确认续玩':'确认进阶 · 准备出发'):'等待双方选择一致';
  status(!remoteRank?'正在同步进阶…':restoring||remoteRank.save?'双方选择继续并确认，从最近的共同存档点出发。':match?(mode.value?'确认后各自装配，两人就绪后开战。':shared?'开始新远征会替换原双人存档。':'双方确认后，一起进入职业选择。'):'请选择相同的玩法、对手和进阶。');
  if(couch){
   if(!host)mode.disabled=choice.disabled=true;
   status(!remoteRank?'等待另一侧加载…':rankReady?'等待队友确认':host?'选择玩法与进阶，双方确认。':'跟随 1P 选择 · 按 A 确认');
   begin.textContent=rankReady?'已确认':host?'1P 确认':'A　·　2P 确认';
  }
  if(host&&match&&rankReady&&remoteRank.ready){
   const seed=newMapSeed(),session=Date.now()+'-'+seed,save=restoring?shared.id:null;
   send({kind:'start',seed,session,save,rank,mode:mode.value});start(seed,session,save);
  }
 }
 function sendRank(){
  send({kind:'rank',rank,mode:mode.value,ready:rankReady,ids:saves.ids(),save:restoring?shared.id:null});renderRank();
 }
 resume.onclick=()=>{
  if(!shared||rankReady||started||!linked)return;
  restoring=!restoring;
  if(restoring){mode.value='';rank=shared.data.run.ascension;}
  sendRank();
 };
 mode.onchange=choice.onchange=()=>{
  if(rankReady||started||!linked)return;
  rank=Number(choice.value);sendRank();
 };
 begin.onclick=()=>{
  if(!linked||started||rankReady||!matches())return;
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
  hud.querySelector('span').textContent=p&&!p.inRun?p.activity:p?(couch?'♥ '+p.hp+'/'+p.max+'　瓶 '+p.flasks+'/'+p.cap:'♥ '+p.hp+' / '+p.max+'　血瓶 '+p.flasks+' / '+p.cap):'等待队友';
  hud.querySelector('i').hidden=!p?.inRun;
  hud.querySelector('i').style.setProperty('--life',((p?.hp??0)/(p?.max||1)*100)+'%');
  const target=b.coop&&!b.coop.finished?(b.enemy.aggro?.id??b.enemy.aim):null;
  hud.querySelector('small').textContent=peerMenu&&b.coop&&!b.coop.finished?'队友已按 Esc · 按 Esc 暂停':(!b.player.health?'倒地 · 等待队友':p?.hp===0?'队友已倒地':target!=null?'目标 · '+(target===Number(!host)?'你':'队友'):route.state?.peer?.id!=null?'队友正在站圈':p?.inRun&&p.activity||'查看队友');
  const stats=hud.querySelector('.duo-stats');
  if(couch){stats.hidden=true;return;}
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
   resetRound();saves.lobby(host?-1:1);show(lobby);sendRank();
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
  if(m.kind==='menu'&&active&&round===m.round&&b.coop&&!b.coop.finished){peerMenu=!!m.open;showPause();refresh();}
  if(m.kind==='rank'&&!started&&ASCENSIONS[m.rank]&&modes.has(m.mode)){
   const initial=!host&&!remoteRank;
   const follow=couch&&!host&&(initial||rank!==m.rank||mode.value!==m.mode||(restoring?shared?.id:null)!==m.save);
   if(initial||follow){rank=m.rank;mode.value=m.mode;}
   if(follow){shared=saves.common(m.ids);restoring=!!m.save&&m.save===shared?.id;}
   remoteRank=m;
   if(initial||follow||rankReady&&!matches()){rankReady=false;sendRank();}
   else renderRank();
  }
  if(m.kind==='start'&&!host&&rankReady&&rank===m.rank&&m.mode===mode.value&&matches())start(m.seed,m.session,m.save);
  if(m.kind==='scene')roomPose=m;
  if(m.kind==='ping')send({kind:'pong',at:m.at},true);
  if(m.kind==='pong')ping=Math.round(performance.now()-m.at);
  if(m.kind==='profile'){
   const changed=card.open&&JSON.stringify(other)!==JSON.stringify(m.info);
   other=m.info;if(changed)refresh();
   if(changed){const top=card.scrollTop;inspect();card.scrollTop=top;}
  }
  if(m.kind==='sync')dispatch(m.key,m.value);
  if(m.kind==='fight'&&round===m.round&&b.coop){
   if(m.data.kind==='pose'){pose=m.data;b.coop.setPeer(pose);}
   else if(m.data.kind==='world')queuedWorld=m.data;
   else{applyWorld();b.coop.receive(m.data);}
  }
 }
 // A slow renderer can receive a burst of snapshots in one frame.
 // Apply only the latest sample, but preserve order around reliable events.
 function applyWorld(){
  if(queuedWorld){b.coop?.receive(queuedWorld);queuedWorld=null;}
 }
 function tick(now){
  applyWorld();
  if(!active||!linked)return;
  if(now-lastPing>1500){lastPing=now;send({kind:'ping',at:now},true);}
  if(now-lastCard>350){lastCard=now;publish();refresh();}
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
    guard:b.player.counterReady,skill:a?.id,
    charge:b.counterCharge?b.counterChargeStageProgress:undefined,
    releasing:b.attack?.name==='CounterWave'&&!b.attack.waveReleased||undefined,element:b.chargedOrbElement,
    chain:b.electricChain?.links.map(e=>e.id),grab:!!b.backThrow,
    carried:b.backThrow?{id:b.backThrow.target.id,visual:b.backThrow.sample.enemy}:null}},true);
  }
 }
 return {
  get inRoom(){return !!seat;},get active(){return active;},get rank(){return rank;},get paused(){return !!couch?.paused||active&&(route.locked||offline||!!hold||!!b.coop&&!b.coop.finished&&(away||document.hidden||padLost||myMenu&&peerMenu));},
  toggleCard,renderFrame,setMenu,checkpoint:saves.capture,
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
   if(couch){show(lobby);roomControls(true);status('等待另一侧加载…');connect('');return;}
   entry.disabled=false;if(arenaEntry)arenaEntry.disabled=false;
   if(invitation){refreshRecovery();show(lobby);}
   if(!local&&params.has('invite')){
    fetch('/invite-ready',{cache:'no-store'}).catch(()=>{});
    const url=new URL(location.href);
    url.searchParams.delete('invite');url.searchParams.delete('room');
    history.replaceState(null,'',url);
   }
  },
  close(){if(link)leave();},tick,meet,drawScene,
  get side(){return !active?0:host?-1:1;},
  outfit(role,next){
   rolePreview=role;publish();
   meet('outfit','等待队友确认职业和形象',next);
  },
  peerReady(key){return early.has(key);},
  draw(dt){
   if(b.coop&&!b.coop.finished)avatar()?.draw(pose,other,dt,b.enemies,undefined,b.coop.visuals);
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
   clearMenus();pose=roomPose=null;round=node.id;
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
  retire(){clearMenus();queuedWorld=null;b.coop=null;waiting('');round=null;avatar()?.hide();}
 };
}
