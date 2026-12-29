import {rankOf} from './ascension.js';
export const DEFAULT_BINDINGS=Object.freeze({KeyI:'KeyI',KeyE:'Digit2',Laugh:'KeyE',KeyH:'KeyR',KeyW:'KeyW',KeyS:'KeyS',KeyA:'KeyA',KeyD:'KeyD',ShiftLeft:'ShiftLeft',Space:'Space',Mouse0:'Mouse0',Mouse2:'Mouse2',Mouse1:'Digit1',KeyQ:'KeyQ',KeyF:'Digit3',KeyB:'KeyB',KeyR:'KeyH',Home:'Home',KeyC:'KeyC',KeyX:'KeyX',KeyK:'KeyK'});
export const DEFAULT_SETTINGS=Object.freeze({nickname:'奶蛙',ascension:0,bindingRevision:3,musicVolume:.52,effectVolume:.72,frogVoice:true,muted:false,adaptiveArena:true,resolution:'native',camera:'medium',fps:'display',sensitivity:1,brightness:1.12,lightingQuality:'high',shadowQuality:'high',reflectionQuality:'high',postQuality:'high',waterQuality:'high',shake:true,ui:'simple',manualLock:false,invert:false,fluidDebug:false,hitboxes:false,bindings:DEFAULT_BINDINGS});
const labels={KeyW:'向前',KeyS:'向后',KeyA:'向左',KeyD:'向右',ShiftLeft:'跑步 / 点按闪避',Space:'跳跃',Mouse0:'攻击',Mouse2:'格挡',Mouse1:'金光技能',KeyQ:'锁定敌人',KeyF:'释放大招',KeyB:'眨眼',KeyR:'恢复站姿',Home:'重置练习场',KeyC:'蹲下',KeyX:'坐下',KeyK:'受击测试',KeyI:'装备面板',KeyE:'释放技能',Laugh:'主动大笑',KeyH:'使用血瓶'};
export const keyLabel=code=>({Mouse0:'鼠标左键',Mouse1:'鼠标中键',Mouse2:'鼠标右键',Space:'空格',ShiftLeft:'Shift',ShiftRight:'右 Shift',Home:'Home'}[code]??code.replace(/^Key|^Digit/,''));
export function createSettings(doc,win,{apply=()=>{},applyAudio=()=>{},previewMusic=()=>{},onOpen=()=>{},onClose=()=>{}}={}) {
  let values={...DEFAULT_SETTINGS,bindings:{...DEFAULT_BINDINGS}},opened=false,capture=null;
  const storage=win.naiwaSettings??win.localStorage;
  // A new invitation origin starts without the user's local graphics settings.
  // Keep water and model quality, and let explicit preferences override the defaults.
  if(new URLSearchParams(win.location?.search??'').has('invite')){
    values.shadowQuality='medium';values.reflectionQuality='medium';
  }
  try {const stored=JSON.parse(storage?.getItem('milk-heroes-settings')??'null');if(stored){values={...values,...stored,bindings:{...DEFAULT_BINDINGS,...stored.bindings}};
    for(const action of Object.keys(values.bindings))if(!Object.hasOwn(DEFAULT_BINDINGS,action))delete values.bindings[action];
    if((stored.bindingRevision??1)<2&&(stored.bindings?.KeyH??'KeyH')==='KeyH'&&(stored.bindings?.KeyR??'KeyR')==='KeyR'){values.bindings.KeyH='KeyR';values.bindings.KeyR='KeyH';}
    if((stored.bindingRevision??1)<3){
      for(const [action,previous] of Object.entries({Mouse1:'Mouse1',KeyE:'KeyE',KeyF:'KeyF'})){
        const next=DEFAULT_BINDINGS[action];
        if(values.bindings[action]===previous&&!Object.entries(values.bindings).some(([id,key])=>id!==action&&key===next))values.bindings[action]=next;
      }
      if(Object.entries(values.bindings).some(([id,key])=>id!=='Laugh'&&key==='KeyE')){
        values.bindings.Laugh=['Digit4','Digit5','Digit6','Digit7','Digit8','Digit9'].find(key=>!Object.values(values.bindings).includes(key))??'KeyL';
      }
    }
    values.bindingRevision=3;
    if(stored.shadowQuality==null&&stored.shadows===false)values.shadowQuality='off';
  }}catch{}
  const nickname=value=>Array.from(typeof value==='string'?value.trim().replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,''):'').slice(0,12).join('').trim()||DEFAULT_SETTINGS.nickname;
  values.nickname=nickname(values.nickname);
  values.ascension=rankOf(values.ascension,0);
  function showNickname(){
    for(const id of ['home-nickname','run-nickname']){
      const label=doc.getElementById?.(id);
      if(label)label.textContent=label.title=values.nickname;
    }
  }
  showNickname();
  delete values.voiceVolume;
  delete values.shadows;
  const volumes=['musicVolume','effectVolume'];
  for(const key of volumes){
    values[key]=Number.isFinite(values[key])?Math.max(0,Math.min(1,values[key])):DEFAULT_SETTINGS[key];
  }
  values.muted=values.muted===true;
  values.frogVoice=values.frogVoice!==false;
  const qualityLevels=['low','medium','high'];
  for(const [key,levels] of Object.entries({
    lightingQuality:qualityLevels,shadowQuality:['off',...qualityLevels],
    reflectionQuality:qualityLevels,postQuality:['off','medium','high'],waterQuality:['low','high'],
  })){
    if(!levels.includes(values[key]))values[key]=DEFAULT_SETTINGS[key];
  }
  if(!['none','simple','detailed'].includes(values.ui))values.ui='simple';
  if(values.hud===false)values.ui='none';delete values.hud;delete values.fov;
  const panel=doc.getElementById?.('settings-dialog');
  const save=(update=apply)=>{
    try{storage?.setItem('milk-heroes-settings',JSON.stringify(values));}catch{}
    update(values);
  };
  const actionsFor=code=>Object.keys(values.bindings).filter(action=>values.bindings[action]===code);
  const resolve=code=>{
    const actions=actionsFor(code);
    if(actions.length)return actions.length===1?actions[0]:null;
    return code==='ShiftRight'&&values.bindings.ShiftLeft==='ShiftLeft'&&actionsFor('ShiftLeft').length===1?'ShiftRight':null;
  };
  const api={get values(){return values;},get opened(){return opened;},resolve,
    setAscension(rank){
      values.ascension=rankOf(rank,0);
      save(()=>{});
    },
    setNickname(value){
      values.nickname=nickname(value);
      save(showNickname);
    },
    open(){if(!panel||opened)return;opened=true;for(const group of panel.querySelectorAll?.(".setting-group, #developer-mode")??[])group.open=false;onOpen();panel.showModal();},
    close(){if(!opened)return;opened=false;capture=null;panel.close();onClose();},
  };
  if(!panel){apply(values);return api;}
  const campus=import.meta.env?.MODE==='campus'||win.location?.hostname?.endsWith('.pages.dev')||new URLSearchParams(win.location?.search).has('campus');
  const releaseUI=campus||!!win.naiwaWindow?.startLan;
  if(releaseUI)doc.documentElement.classList.add('release-ui');
  if(campus)doc.documentElement.classList.add('campus');
  const form=doc.getElementById('settings-form'),bindingList=doc.getElementById('key-bindings'),message=doc.getElementById('binding-message');
  const buttons=new Map();
  for(const [action,label] of Object.entries(labels)){
    const row=doc.createElement('div');row.className='binding-row';
    const title=doc.createElement('span');title.textContent=label;
    const button=doc.createElement('button');button.type='button';button.textContent=keyLabel(values.bindings[action]);
    button.addEventListener('click',()=>{capture=action;message.textContent=`为“${label}”按下键盘或鼠标按键，Esc取消`;button.textContent='等待输入…';});
    row.append(title,button);bindingList.append(row);buttons.set(action,button);
  }
  function sync(){
    for(const control of form.querySelectorAll('[data-setting]')){const v=values[control.dataset.setting];if(control.type==='checkbox')control.checked=v;else control.value=v;}
    for(const [action,button] of buttons){
      const code=values.bindings[action],conflict=actionsFor(code).length>1;
      button.textContent=keyLabel(code);
      button.classList.toggle('binding-conflict',conflict);
      button.setAttribute('aria-invalid',String(conflict));
    }
  }
  function rebind(code,event){
    if(!capture)return;event.preventDefault();event.stopImmediatePropagation();
    if(code==='Escape'){capture=null;sync();message.textContent='已取消';return;}
    if(['Escape','Tab','MetaLeft','MetaRight','ControlLeft','ControlRight','AltLeft','AltRight'].includes(code)){message.textContent='此按键保留给菜单或浏览器';return;}
    values.bindings[capture]=code;capture=null;sync();save();
    message.textContent=actionsFor(code).length>1?'键位冲突，相关操作暂时停用':'键位已保存';
  }
  win.addEventListener('keydown',event=>{
    const modal=event.target?.closest?.('dialog[open]')??doc.querySelector?.('dialog[open]');
    if(modal?.open&&modal!==panel)return;
    if(!modal&&event.target?.closest?.('#run-class-screen'))return;
    if(capture)return rebind(event.code,event);
    if(releaseUI&&(event.code==='Backquote'||event.key==='·')&&!event.repeat){
      if(event.target?.matches?.('input,textarea,[contenteditable]'))return;
      event.preventDefault();event.stopImmediatePropagation();
      if(!opened)api.open();
      const dev=doc.getElementById('developer-mode');
      dev.open=!dev.open;
      if(dev.open)dev.scrollIntoView({block:'nearest'});
      return;
    }
    if(event.code==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();
      if(!event.repeat)opened?api.close():api.open();
    }
  },true);
  win.addEventListener('mousedown',event=>{if(capture)rebind(`Mouse${event.button}`,event);},true);
  panel.addEventListener('contextmenu',event=>event.preventDefault());
  panel.addEventListener('cancel',event=>{event.preventDefault();api.close();});
  doc.getElementById('settings-open').addEventListener('click',api.open);
  doc.getElementById('settings-close').addEventListener('click',api.close);
  form.addEventListener('input',event=>{
    const field=event.target.dataset.setting;
    if(volumes.includes(field)){
      values[field]=Number(event.target.value);
      applyAudio(values);
      if(field==='musicVolume')previewMusic();
    }
  });
  form.addEventListener('change',event=>{
    const control=event.target,field=control.dataset.setting;
    if(!field)return;
    if(field==='nickname'){
      api.setNickname(control.value);
      return;
    }
    values[field]=control.type==='checkbox'?control.checked:control.type==='range'?Number(control.value):control.value;
    save(field==='muted'||field==='frogVoice'||volumes.includes(field)?applyAudio:apply);
  });
  doc.getElementById('settings-reset').addEventListener('click',()=>{values={...DEFAULT_SETTINGS,nickname:values.nickname,ascension:values.ascension,bindings:{...DEFAULT_BINDINGS}};capture=null;sync();save();message.textContent='已恢复默认设置';});
  doc.getElementById('settings-fullscreen').addEventListener('click',async()=>{
    try{
      if(win.naiwaWindow){
        if(!await win.naiwaWindow.toggleFullscreen())throw new Error('Desktop fullscreen unavailable');
      }else if(doc.fullscreenElement)await doc.exitFullscreen();
      else await doc.documentElement.requestFullscreen();
    }catch{message.textContent='无法切换全屏';}
  });
  sync();apply(values);return api;
}
