import {createPadMenu,REMOVE_PIECE_BUTTON} from './xbox-menu.js';
import './xbox.css';

const names=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→'];
const RT=7;
const chord=i=>'RT+'+i;
const isChord=i=>typeof i==='string'&&i.startsWith('RT+');
const primary=i=>isChord(i)?Number(i.slice(3)):i;
const canBindChord=key=>key==='KeyE'||key==='KeyF';
const actions={
 Mouse0:['攻击 / 蓄力',5],Mouse2:['格挡',4],ShiftLeft:['闪避 / 疾跑',7],Space:['跳跃',0],
 Mouse1:['金光技能',6],KeyE:['技能',chord(3)],KeyF:['大招',chord(1)],Laugh:['交互 / 大笑',2],
 KeyQ:['锁定',11],KeyH:['血瓶',12],KeyI:['装备',13],KeyM:['地图',8],Pause:['暂停',9]
};
const defaults=()=>({revision:2,buttons:Object.fromEntries(Object.entries(actions).map(([k,v])=>[k,v[1]])),left:15,right:12,speed:100,invert:false,rumble:true});
const storageKey='naiwa-xbox-v1';
function load(){
 const prefs=defaults();
 try{
  const data=JSON.parse((window.naiwaSettings??localStorage).getItem(storageKey));
  for(const key of Object.keys(actions)){
   const i=data?.buttons?.[key];
   if(!data?.revision&&((key==='KeyE'&&i===3)||(key==='KeyF'&&i===1)))continue;
   if(canBindChord(key)&&isChord(i)&&i===chord(primary(i))&&primary(i)!==RT&&names[primary(i)])prefs.buttons[key]=i;
   if(Number.isInteger(i)&&names[i])prefs.buttons[key]=i;
  }
  for(const k of ['left','right','speed','invert','rumble'])if(typeof data?.[k]===typeof prefs[k])prefs[k]=data[k];
 }catch{}
 return prefs;
}
export function stick(x,y,dead){
 const r=Math.hypot(x,y);
 if(!(r>dead))return {x:0,y:0,r:0};
 const m=Math.min(1,(r-dead)/(.95-dead));
 return {x:x*m/r,y:y*m/r,r:m};
}
export function createXbox({scene,send,reset,pause,look,equipment,lesson}){
 let prefs=load(),capture=null,active=false,device=null,last=0,quiet=false,previous=[],scope,blocked=false;
 let labels={},move=stick(0,0,0),held=new Set(),reverse=new Map();
 const menu=createPadMenu(equipment);
 const carried=new Set();
 let centerBeforeMenu=false;
 let rtUsed=false,captureRT=false;
 const panel=document.createElement('dialog');
 panel.id='xbox-settings';
 panel.innerHTML='<header><strong>Xbox 手柄</strong><button id="pad-back">返回</button></header><p role="status"></p><section></section><footer><button id="pad-reset">恢复手柄默认设置</button></footer>';
 document.body.append(panel);
 const status=panel.querySelector('p'),rows=panel.querySelector('section');
 const opener=document.createElement('button');
 opener.type='button';opener.textContent='Xbox 手柄';opener.id='pad-open';
 document.querySelector('#settings-close').before(opener);
 const save=()=>{try{if((window.naiwaSettings??localStorage).setItem(storageKey,JSON.stringify(prefs))===false)throw Error();}catch{status.textContent='手柄设置无法保存';}};
 function sync(){
  reverse.clear();labels={RemovePiece:names[REMOVE_PIECE_BUTTON],KeyW:'左摇杆↑',KeyA:'左摇杆←',KeyS:'左摇杆↓',KeyD:'左摇杆→'};
  for(const [key,i] of Object.entries(prefs.buttons)){
   reverse.set(i,reverse.has(i)?null:key);labels[key]=(isChord(i)?'RT+':'')+names[primary(i)];
  }
  for(const el of rows.querySelectorAll('[data-bind]')){
   const key=el.dataset.bind;
   el.textContent=capture===key?'等待按键…':labels[key];
   el.classList.toggle('conflict',!reverse.get(prefs.buttons[key]));
  }
  for(const input of rows.querySelectorAll('input')){
   if(input.type==='checkbox')input.checked=prefs[input.name];
   else{input.value=prefs[input.name];input.nextElementSibling.textContent=input.value+'%';}
  }
  status.textContent=capture?'按下新的手柄键，Esc 取消':([...reverse.values()].includes(null)?'红色键位重复，相关动作已停用':device?'已连接 · '+device.id:'未连接 · 请切换到 Xbox / XInput 模式并按任意键');
 }
 for(const [key,[title]] of Object.entries(actions)){
  const row=document.createElement('label'),button=document.createElement('button');
  row.append(title,button);button.dataset.bind=key;
  button.onclick=()=>{captureRT=false;capture=capture===key?null:key;sync();};
  rows.append(row);
 }
 for(const [key,title,min,max] of [['left','移动死区',0,40],['right','视角死区',0,40],['speed','视角速度',25,200],['invert','反转纵轴'],['rumble','手柄振动']]){
  const row=document.createElement('label'),input=document.createElement('input');
  input.name=key;input.type=max?'range':'checkbox';
  if(max){input.min=min;input.max=max;input.step=key==='speed'?5:1;}
  row.append(title,input,document.createElement('output'));rows.append(row);
  input.oninput=()=>{prefs[key]=max?Number(input.value):input.checked;sync();save();};
 }
 sync();
 opener.onclick=()=>{capture=null;sync();panel.showModal();rows.scrollTop=0;};
 panel.querySelector('#pad-back').onclick=()=>panel.close();
 panel.querySelector('#pad-reset').onclick=()=>{prefs=defaults();capture=null;sync();save();};
 panel.oncancel=e=>{if(capture){e.preventDefault();capture=null;sync();}};
 panel.onclose=()=>{capture=null;};
 let mouseX=0,mouseY=0,mouseAt=-Infinity;
 function setActive(value){
  if(window.couchSeat===2)value=true;
  if(active===value)return;
  mouseX=mouseY=0;mouseAt=-Infinity;
  active=value;document.body.classList.toggle('xbox',value);
  if(!value)menu.clear();
 }
 for(const type of ['pointerdown','keydown','wheel'])window.addEventListener(type,e=>{
  if(e.isTrusted&&!e.repeat)setActive(false);
 },{capture:true,passive:true});
 window.addEventListener('mousemove',e=>{
  if(!active||!e.isTrusted)return;
  if(e.timeStamp-mouseAt>100)mouseX=mouseY=0;
  mouseAt=e.timeStamp;
  mouseX+=e.movementX;mouseY+=e.movementY;
  if(Math.hypot(mouseX,mouseY)>=3)setActive(false);
 },true);
 // Compare with the last intentional deflection. A steady stick is not a new input.
 function axisSignal(){
  let x=0,y=0;
  return axis=>{
   if(!axis.r){x=y=0;return false;}
   if((x||y)&&Math.hypot(axis.x-x,axis.y-y)<.055)return false;
   const signal=axis.r>=Math.hypot(x,y)||axis.x*x+axis.y*y<.97*axis.r*Math.hypot(x,y);
   x=axis.x;y=axis.y;
   return signal;
  };
 }
 const moveSignal=axisSignal(),lookSignal=axisSignal();
 const triggerDown=[false,false];
 function triggerSignal(button,i){
  const was=triggerDown[i];
  triggerDown[i]=button.value>(was ? .08 : .15);
  return triggerDown[i]&&!was;
 }
 function flush(){
  held.clear();move=stick(0,0,0);quiet=true;menu.clear();reset();
 }
 if(window.couchSeat===2)setActive(true);
 window.addEventListener('blur',()=>{if(window.couchSeat===2)return;blocked=true;if(active||held.size){flush();if(scene()==='fight')pause();}});
 window.addEventListener('focus',()=>{blocked=false;quiet=true;});
 function lost(){
  const playing=active||held.size;
  device=null;capture=null;previous=[];sync();
  moveSignal({r:0});lookSignal({r:0});triggerDown.fill(false);carried.clear();
  if(playing){flush();setActive(false);if(scene()==='fight')pause('disconnect');}
 }
 window.addEventListener('gamepaddisconnected',e=>{if(device?.index===e.gamepad.index)lost();});
 function poll(time){
  if(window.couchSeat===1||!navigator.getGamepads||blocked||document.hidden)return;
  if(window.couch&&(window.couch.turn===1||window.couch.paused)){if(held.size||move.r)flush();return;}
  let pads;
  try{pads=(window.couch?parent.navigator:navigator).getGamepads();}catch{return;}
  const pad=device?pads[device.index]:Array.from(pads).find(p=>p?.connected!==false&&p?.mapping==='standard'&&p.buttons.length>=16&&p.axes.length>=4);
  if(!pad||pad.connected===false){if(device)lost();return;}
  const dt=Math.max(0,Math.min(.05,(time-last)/1000));last=time;
  const first=!device;device=pad;if(first)sync();
  const pressed=names.map((_,i)=>{const b=pad.buttons[i];return i===6||i===7?b.value>(previous[i] ? .25 : .52):b.pressed;});
  const left=stick(...pad.axes.slice(0,2),prefs.left/100),right=stick(...pad.axes.slice(2,4),prefs.right/100);
  const now=scene();
  const changes=pressed.map((on,i)=>on&&!previous[i]?i:-1).filter(i=>i>=0);
  const prior=previous;
  previous=pressed;
  if(!pressed[RT])rtUsed=false;
  for(const i of carried)if(!pressed[i])carried.delete(i);
  if(now!==scope){
   if(held.size){flush();quiet=false;}
   if(scope?.id!=='equipment-picker'||now.id!=='equipment-dialog')menu.clear();
   if(typeof now!=='string'){
    prior.forEach((down,i)=>{if(down&&pressed[i])carried.add(i);});
    centerBeforeMenu=left.r>.42;
   }
   scope=now;
  }
  const moved=moveSignal(left),turned=lookSignal(right);
  const lt=triggerSignal(pad.buttons[6],0),rt=triggerSignal(pad.buttons[7],1);
  if(changes.length||moved||turned||lt||rt)setActive(true);
  if(quiet){quiet=false;return;}
  if(capture){
   let binding=changes[0];
   if(canBindChord(capture)){
    if(changes.includes(RT))captureRT=true;
    if(captureRT){
     const second=changes.find(i=>i!==RT);
     if(pressed[RT]&&second===undefined)return;
     binding=pressed[RT]?chord(second):RT;
    }
   }
   if(binding!==undefined){prefs.buttons[capture]=binding;capture=null;captureRT=false;sync();save();}
   return;
  }
  if(active&&lesson(changes,reverse,now))changes.length=0;
  if(typeof now!=='string'){
   if(left.r<.25)centerBeforeMenu=false;
   if(active)menu.update(now,centerBeforeMenu?stick(0,0,0):left,right,changes,pressed.map((on,i)=>on&&!carried.has(i)),time,dt);
   return;
  }
  const next=new Set();
  if(left.r){
   if(Math.abs(left.x)>.38*left.r)next.add(left.x>0?'KeyD':'KeyA');
   if(Math.abs(left.y)>.38*left.r)next.add(left.y>0?'KeyS':'KeyW');
  }
  move=left;
  const withRT=now==='fight'&&pressed[RT];
  if(withRT&&changes.some(i=>reverse.has(chord(i))))rtUsed=true;
  for(const i of changes){
   if(i===RT&&rtUsed)continue;
   const key=reverse.get(withRT&&reverse.has(chord(i))?chord(i):i);
   if(!key)continue;
   if(key==='Pause'){flush();quiet=false;pause();return;}
   next.add(key);
  }
  for(const key of held){
   const binding=prefs.buttons[key];
   if(binding===RT&&rtUsed)continue;
   if(pressed[primary(binding)]&&(!isChord(binding)||withRT))next.add(key);
  }
  for(const key of held)if(!next.has(key))send(key,false,rtUsed&&prefs.buttons[key]===RT);
  for(const key of next)if(!held.has(key)){send(key,true);if(scene()!==now)break;}
  held=next;
  if(now==='fight')look(right,dt*prefs.speed/100,prefs.invert,time);
 }
 return {poll,get move(){return move;},get active(){return active;},bindings:kb=>active?labels:kb,
  vibrate(intensity,duration){
   if(!active||!prefs.rumble)return;
   try{device?.vibrationActuator?.playEffect?.('dual-rumble',{duration,strongMagnitude:intensity,weakMagnitude:intensity*.65})?.catch(()=>{});}catch{}
  }};
}
