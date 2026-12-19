import {skins,cheeks,features,faceValues} from './character-face.js';
import * as T from 'three';

const storageKey='milk-heroes-wardrobe-v1';
const slots={set:'套装',head:'头饰',coat:'外衣',waist:'腰饰',wrist:'护腕'};
const catalog={
  starlight:['星夜','#344d86','#ffda86','星芒尖帽','弯月披风','夜蓝绶带','星金腕环'],
  plum:['绯梅','#a53150','#ffe0b6','梅花贝雷帽','绣梅短披','胭脂束带','梅红腕环'],
  rain:['听雨','#387fab','#e4b875','簪花斗笠','听雨蓑衣'],
  rage:['赤焰','#ab301a','#ff952d','赤焰头带',null,null,'赤焰缠腕'],
  fistwind:['青岚','#2d8984','#fff6da',null,'青岚飘带',null,'风羽护腕'],
  metal:['鎏金','#a46223','#ffcb6a',null,'金鳞肩甲','金鳞战裙','鎏金护腕'],
  water:['碧海','#28557d','#68ddd5',null,null,'海纹束带','碧玉腕环'],
  wood:['松影','#416841','#cdd987',null,'松叶披风'],
  thunder:['紫霆','#5a3883','#d4b4ee',null,'雷纹披风'],
  earth:['岩卫','#79442c','#dd9e5e',null,'岩甲护肩','磐石腰封','玄岩护腕'],
  electric:['机巧','#eadfc4','#55b0aa','卷发风镜','机巧长衣'],
};
const parts=Object.keys(slots).slice(1);
export function outfit(options,value){
  if(!value||typeof value!=='object'||!parts.some(k=>Object.hasOwn(value,k)))return null;
  return Object.fromEntries(parts.map(k=>[k,options[k].includes(value[k])?value[k]:null]));
}
export function suit(options,id){
  return outfit(options,Object.fromEntries(parts.map(k=>[k,id])));
}

// Reuse the already rigged, dressed character and render only on interaction.
// No second WebGL context, duplicated skeleton, background render loop or save mutation.
function createPortrait(renderer,model,canvas){
  const studio=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.05,20);
  studio.background=new T.Color(0x1b3839);
  const key=new T.DirectionalLight(0xfff1ce,2.35),rim=new T.DirectionalLight(0xaeedff,2.4);
  key.position.set(3,5,4);rim.position.set(-3,3,-4);
  studio.add(new T.HemisphereLight(0xfff6eb,0xffdfc3,1.53),key,rim);
  const pedestal=new T.Mesh(new T.CylinderGeometry(.74,.8,.12,64),new T.MeshStandardMaterial({color:0x39706a}));
  pedestal.position.y=-.064;studio.add(pedestal);
  const trim=new T.Mesh(new T.TorusGeometry(.73,.009,6,64),new T.MeshBasicMaterial({color:0xe1b66a}));
  trim.rotation.x=Math.PI/2;trim.position.y=-.012;studio.add(trim);
  // Soft contact shade anchors the feet even when the studio has no shadow map.
  const contact=new T.Mesh(new T.PlaneGeometry(1.52,1.36),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.01,.015,.02,.8*(1.-smoothstep(.04,.47,length(v))));}'
  }));
  contact.rotation.x=-Math.PI/2;contact.position.y=-.002;studio.add(contact);
  const line=new T.Mesh(new T.TorusGeometry(.64,.003,5,80),trim.material);
  line.rotation.x=-Math.PI/2;line.position.y=-.003;studio.add(line);
  const ctx=canvas.getContext('2d');
  return (angle,glow=0,target=ctx,accent='#ffe5ac',zoom=false)=>{
    const hero=target!==ctx;
    studio.background.setHex(hero?0x09171e:0x1b3839);
    rim.color.set(hero?accent:'#aeedff');
    trim.material.color.set(accent).multiplyScalar(1+glow*3);
    pedestal.material.color.setHex(hero?0x20424a:0x39706a);
    rim.intensity=2.4+glow*8;key.intensity=2.35+glow*2;
    const source=renderer.domElement,side=Math.min(source.width,source.height);
    const parent=model.parent;
    studio.add(model);
    // Centre a square crop in the existing drawing buffer, even on portrait screens.
    camera.aspect=source.width/source.height;
    const radius=(zoom?1.43:hero?4.81-glow*.14:4.16)*source.height/side;
    const height=zoom?1.335:hero ? .97:.87;
    camera.position.set(Math.sin(angle)*radius,height+radius*(zoom ? .045:.14),Math.cos(angle)*radius);
    camera.lookAt(0,height,0);camera.updateProjectionMatrix();
    key.position.set(3*Math.cos(angle)+4*Math.sin(angle),5,4*Math.cos(angle)-3*Math.sin(angle));
    rim.position.set(-key.position.x,3,-key.position.z);
    try{
      renderer.render(studio,camera);
      target.drawImage(source,(source.width-side)/2,(source.height-side)/2,side,side,0,0,target.canvas.width,target.canvas.height);
    }finally{
      parent.add(model);
      model.updateWorldMatrix(true,true);
    }
  };
}

const outfitKey='milk-heroes-outfits-v1';
export function readOutfits(storage,options){
  let entries;
  try{entries=JSON.parse(storage.getItem(outfitKey));}catch{}
  return Array.from({length:3},(_,i)=>outfit(options,entries?.[i]));
}
const lookKey='milk-heroes-looks-v1';
export function readLooks(storage,options){
  const profiles=[null,null,null];
  let active=0;
  try{
    const data=JSON.parse(storage.getItem(lookKey));
    for(let i=0;i<profiles.length;i++){
      const entry=data?.profiles?.[i];
      if(entry&&typeof entry==='object'&&!Array.isArray(entry)){
        profiles[i]={face:faceValues(entry.face),clothes:outfit(options,entry.clothes)};
      }
    }
    if(Number.isInteger(data?.active)&&profiles[data.active])active=data.active;
    else active=Math.max(0,profiles.findIndex(Boolean));
  }catch{}
  const hasLook=Boolean(profiles[active]);
  if(!hasLook){
    let clothes=null;
    try{clothes=outfit(options,JSON.parse(storage.getItem(storageKey)));}catch{}
    profiles[active]={face:faceValues(),clothes};
  }
  return {profiles,active,hasLook};
}

export function createWardrobe(doc,win,renderer,model,appearance,sound=()=>{},applyFace=()=>{},settings){
  const el=id=>doc.getElementById(id);
  const open=el('home-wardrobe'),panel=el('wardrobe');
  if(!panel||!open)return;
  const {options}=appearance;
  let storage;
  try{storage=win.naiwaSettings??win.localStorage;}catch{}
  function save(key,value){
    // The native bridge returns false on write failure. Web Storage throws.
    if(storage.setItem(key,JSON.stringify(value))===false)throw new Error('Storage unavailable');
  }
  let book=readLooks(storage,options),outfits=readOutfits(storage,options);
  let trial,face,tab,angle,drag,raf=0,zoom,editingFace,slot,drafts,profession,startBattle;
  const useProfession=el('profession-outfit');
  const saved=()=>book.profiles[book.active];
  function restore(){
    appearance.wear(saved().clothes);applyFace(saved().face);
  }
  restore();
  const canvas=el('wardrobe-preview'),portrait=createPortrait(renderer,model,canvas);
  const tabs=el('wardrobe-slots'),list=el('wardrobe-items'),note=el('wardrobe-note');
  const fallback=()=>suit(options,profession??'rain');
  const draw=()=>{
    if(raf)return;
    raf=win.requestAnimationFrame(()=>{
      raf=0;
      if(!panel.open)return;
      appearance.wear(trial??fallback());
      applyFace(face);
      try{portrait(angle,0,undefined,undefined,zoom);}finally{restore();}
    });
  };
  const ranges=new Map(),colors=[];
  for(const [key,name] of Object.entries(features)){
    const row=doc.createElement('label'),input=doc.createElement('input'),value=doc.createElement('output');
    row.textContent=name;input.type='range';input.min=-100;input.max=100;
    input.id='face-'+key;input.setAttribute('aria-label',name);
    input.oninput=()=>{value.textContent=input.value;face[key]=Number(input.value);draw();};
    row.append(input,value);el('face-ranges').append(row);
    ranges.set(key,{input,value});
  }
  for(const [key,palette] of [['skin',skins],['blush',cheeks]]){
    palette.forEach(([name,color],i)=>{
      const b=doc.createElement('button');
      b.type='button';b.title=name;b.setAttribute('aria-label',name);b.style.backgroundColor=color;
      if(key==='blush'&&i===0)b.textContent='无';
      b.onclick=()=>{face[key]=i;sync();};
      el(key+'-colors').append(b);colors.push({key,i,b});
    });
  }
  function chooseSlot(i){
    if(slot!=null)drafts[slot]={face,clothes:trial};
    slot=i;
    const source=drafts[i]??book.profiles[i]??saved();
    face={...source.face};trial=startBattle&&!book.hasLook&&!drafts[i]?null:source.clothes;
    sync();
  }
  book.profiles.forEach((_,i)=>{
    const b=doc.createElement('button');
    b.type='button';b.onclick=()=>chooseSlot(i);
    el('look-slots').append(b);
  });
  function setZoom(close){
    zoom=close;el('wardrobe-zoom').textContent=zoom?'全身':'近看';draw();
  }
  function setMode(isFace){
    editingFace=isFace;
    el('edit-face').setAttribute('aria-pressed',String(isFace));
    el('edit-clothes').setAttribute('aria-pressed',String(!isFace));
    el('face-tools').hidden=el('face-reset').hidden=!isFace;
    el('outfit-library').hidden=isFace;
    if(!isFace)refreshOutfits();
    useProfession.hidden=tabs.hidden=list.hidden=isFace;
    setZoom(isFace);sync();
  }
  useProfession.onclick=()=>{trial=null;sync();};
  el('edit-face').onclick=()=>setMode(true);
  el('edit-clothes').onclick=()=>setMode(false);
  el('face-reset').onclick=()=>{face=faceValues();sync();};
  el('wardrobe-zoom').onclick=()=>setZoom(!zoom);
  panel.addEventListener('keydown',event=>event.stopPropagation());
  function selectedSet(){
    if(!trial)return 'auto';
    return ['none',...Object.keys(catalog)].find(id=>{
      const set=suit(options,id);
      return parts.every(k=>trial[k]===set[k]);
    });
  }
  // Outfit slots are shared by all faces and are independent of the active look.
  function refreshOutfits(message='点击穿搭试穿，存入时只保存衣物。'){
    const library=el('outfit-slots');
    library.replaceChildren();
    el('outfit-status').textContent=message;
    outfits.forEach((outfit,i)=>{
      const cell=doc.createElement('div'),load=doc.createElement('button'),store=doc.createElement('button');
      const title='穿搭 '+(i+1);
      load.type=store.type='button';
      const pieces=parts.map(k=>catalog[outfit?.[k]]?.[3+parts.indexOf(k)]).filter(Boolean);
      const label=pieces.join('、')||'原貌';
      load.disabled=!outfit;
      load.textContent=outfit?title:'空位 '+(i+1);
      load.title=outfit?label:'尚未存入穿搭';
      load.setAttribute('aria-label',title+' '+load.title);
      load.onclick=()=>{
        trial={...outfit};sync();
        el('outfit-status').textContent=title+' · '+label;
      };
      store.textContent=outfit?'替换':'存入';
      store.setAttribute('aria-label',store.textContent+title);
      store.onclick=()=>{
        if(outfit&&store.textContent!=='确认'){
          store.textContent='确认';
          el('outfit-status').textContent='再次点击确认，将当前穿搭存入第 '+(i+1)+' 格。';
          store.onblur=()=>{store.textContent='替换';};
          return;
        }
        const next=outfits.slice();
        next[i]={...(trial??fallback())};
        try{save(outfitKey,next);}
        catch{el('outfit-status').textContent='未能保存，请检查本地存储权限。';return;}
        outfits=next;refreshOutfits(title+' 已保存，换脸后也可以使用。');sync();
      };
      cell.append(load,store);library.append(cell);
    });
  }
  function sync(){
    const wearing=trial??fallback();
    [...el('outfit-slots').children].forEach((cell,i)=>{
      cell.firstElementChild.setAttribute('aria-pressed',String(Boolean(outfits[i])&&parts.every(k=>wearing[k]===outfits[i][k])));
    });
    const id=selectedSet();
    useProfession.setAttribute('aria-pressed',String(!trial));
    el('wardrobe-name').textContent=id==='auto'?(catalog[profession]?.[0]??'职业穿搭'):id==='none'?'原貌':catalog[id]?.[0]??'自由搭配';
    [...el('look-slots').children].forEach((button,i)=>{
      button.textContent=book.profiles[i]?'形象 '+(i+1)+(i===book.active?' · 使用中':''):'＋ 新形象 '+(i+1);
      button.setAttribute('aria-pressed',String(i===slot));
    });
    for(const [key,{input,value}] of ranges)input.value=value.textContent=face[key];
    for(const {key,i,b} of colors)b.setAttribute('aria-pressed',String(face[key]===i));
    note.textContent=editingFace?'保存当前形象的脸部与穿搭，其他形象保持不变。':
      trial?'自由穿搭会沿用到所有职业。':profession?'正在预览所选职业的穿搭。':'开战时使用所选职业的套装，这里以听雨为例。';
    for(const button of list.children){
      const active=tab==='set'?id:(trial??fallback())[tab]??'none';
      button.setAttribute('aria-pressed',String(button.dataset.id===active));
    }
    draw();
  }
  function switchTab(key){
    tab=key;
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(key===b.dataset.slot));
    list.replaceChildren();
    const ids=key==='set'?['none',...Object.keys(catalog)]:['none',...options[key]];
    for(const id of ids){
      const button=doc.createElement('button');
      button.type='button';button.dataset.id=id;
      const colors=catalog[id],label=key==='set'?colors?.[0]:colors?.[3+parts.indexOf(key)];
      button.textContent=id==='none'?(key==='set'?'原貌':'不穿戴'):label;
      if(colors){
        button.style.setProperty('--base',colors[1]);button.style.setProperty('--trim',colors[2]);
      }
      button.onclick=()=>{
        if(key==='set')trial=suit(options,id);
        else trial={...(trial??fallback()),[key]:id==='none'?null:id};
        sync();
      };
      list.append(button);
    }
    sync();
  }
  for(const [id,title] of Object.entries(slots)){
    const b=doc.createElement('button');
    b.type='button';b.dataset.slot=id;b.textContent=title;b.onclick=()=>switchTab(id);tabs.append(b);
  }
  const nickname=el('look-nickname');
  nickname.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.key==='Enter'&&!event.isComposing)nickname.blur();
  });
  open.disabled=false;
  function editLook(id=null,onStart=null){
    profession=id;startBattle=onStart;
    nickname.value=settings.values.nickname;
    el('wardrobe-cancel').hidden=Boolean(onStart);
    el('wardrobe-save').textContent=onStart?'开始战斗':'保存并使用';
    el('wardrobe-title').textContent=onStart?el('run-class-detail-title').textContent+' · 我的形象':'我的形象';
    drafts=[];slot=null;angle=0;editingFace=true;
    panel.showModal();chooseSlot(book.active);switchTab('set');setMode(true);
    panel.scrollTop=0;
  }
  open.onclick=el('arena-customize').onclick=()=>editLook();
  el('wardrobe-cancel').onclick=()=>panel.close();
  el('wardrobe-save').onclick=()=>{
    if(!panel.open)return;
    const next={active:slot,profiles:book.profiles.slice()};
    next.profiles[slot]={face:{...face},clothes:trial};
    try{save(lookKey,next);}
    catch{note.textContent='未能保存，请检查本地存储权限。';return;}
    if(nickname.value!==settings.values.nickname)settings.setNickname(nickname.value);
    book={...next,hasLook:true};restore();panel.close();
    // The profession confirmation already plays the turntable once.
    if(startBattle)startBattle();
    else reveal(selectedSet()??'custom',null,'形象 '+(slot+1));
  };
  panel.addEventListener('close',()=>{drag=null;restore();});
  el('wardrobe-turn').onclick=()=>{angle+=Math.PI;draw();};
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,angle};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    angle=drag.angle+(e.clientX-drag.x)*Math.PI*2/canvas.clientWidth;draw();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();angle+=e.key==='ArrowLeft'?-.26:.26;draw();
  });
  win.addEventListener('resize',()=>{if(panel.open)draw();});
  const showcase=doc.createElement('dialog'),screen=doc.createElement('canvas');
  screen.width=screen.height=768;
  const brush=screen.getContext('2d');
  const skip=doc.createElement('button');
  skip.type='button';skip.textContent='跳过';
  showcase.id='character-reveal';
  showcase.setAttribute('aria-label','展示角色穿搭');
  const title=doc.createElement('strong');
  showcase.append(screen,title,skip);doc.body.append(showcase);
  function reveal(id,done,label){
    title.textContent=label;title.style.opacity='0';
    brush.clearRect(0,0,screen.width,screen.height);
    const accent=catalog[id]?.[2]??'#ffe6b0';
    title.style.color=accent;
    showcase.style.setProperty('--light',accent);
    const outfitId=id==='auto'?'rain':id;
    if(showcase.open)return;
    let previous,elapsed=0,request,chimed=false,finished=false;
    const reduce=win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    function finish(){
      if(finished)return;
      finished=true;
      win.cancelAnimationFrame(request);
      showcase.close();appearance.set(null);
      done?.();
    }
    showcase.oncancel=e=>{e.preventDefault();finish();};
    skip.onclick=finish;
    function render(now){
      if(!showcase.open){appearance.set(null);return;}
      // Shader compilation and background tabs must not consume the entire turn.
      if(previous!=null)elapsed+=Math.min(.08,(now-previous)/1000);
      previous=now;
      const turn=reduce?0:1.36;
      const p=reduce?1:Math.min(1,elapsed/turn);
      const t=elapsed-turn,glow=Math.exp(-((t-.08)**2)/.024);
      if(t>.63){finish();return;}
      if(t>=-.095&&!chimed){sound('reveal',.37);chimed=true;}
      const orbit=2*Math.PI*p*p*(3-2*p);
      appearance.set(outfitId);
      portrait(orbit,glow,brush,accent);
      drawReveal(brush,elapsed,glow,reduce,accent,p);
      title.style.opacity=String(Math.min(1,p*4));
      if(!elapsed&&!reduce)sound('wind',.24,.93);
      request=win.requestAnimationFrame(render);
    }
    showcase.showModal();
    request=win.requestAnimationFrame(render);
  }
  return {reveal,editLook,teamLook:()=>saved()};
}

function drawReveal(ctx,time,glow,reduce,accent,progress){
  ctx.save();
  ctx.translate(384,384);
  ctx.globalCompositeOperation='lighter';
  // A pool of light behind the pedestal and a rim flash at the end of the turn.
  const spot=ctx.createRadialGradient(0,0,62,0,0,383);
  spot.addColorStop(0,'rgba(25,40,24,.09)');
  spot.addColorStop(.66,accent+'20');
  spot.addColorStop(1,'rgba(10,15,12,0)');
  ctx.fillStyle=spot;ctx.fillRect(-384,-384,768,768);
  for(let i=0;i<92;i++){
    const f=(i*.618+time*(reduce?0:.23))%1;
    const sign=i%2?1:-1;
    const x=sign*(178+43*Math.cos(f*7+i*11)+100*Math.sin(i*3.67)**2);
    const y=331-622*f;
    const r=(1.35+glow*2.4)*(.82+.49*Math.sin(i));
    ctx.globalAlpha=.79*Math.sin(Math.PI*f);
    ctx.fillStyle=i%3?accent:'#fff9e5';
    ctx.beginPath();ctx.ellipse(x,y,r*.68,r*1.7,0,0,Math.PI*2);ctx.fill();
  }
  // Two short trails rise around the silhouette and dissolve before the flash.
  for(let i=0;i<2;i++)for(let j=1;j<68;j++){
    const u=progress-j*.0023;
    if(u<0||progress===1)continue;
    const a=u*7.7+i*Math.PI;
    const x=229*Math.cos(a),y=271-449*u+39*Math.sin(a);
    ctx.globalAlpha=(1-j/68)*Math.sin(progress*Math.PI)*.8;
    ctx.fillStyle=accent;
    ctx.beginPath();ctx.arc(x,y,2.3-j*.026,0,Math.PI*2);ctx.fill();
  }
  if(glow>.001){
    const flare=ctx.createRadialGradient(0,0,0,0,0,388);
    flare.addColorStop(0,'#fff9eb');flare.addColorStop(.35,accent+'73');flare.addColorStop(1,accent+'00');
    ctx.globalAlpha=glow*(reduce ? .25:.7);
    ctx.translate(0,-108);ctx.fillStyle=flare;ctx.fillRect(-384,-384,768,768);
    ctx.scale(1,.035);ctx.fillRect(-384,-384,768,768);
  }
  ctx.restore();
}
