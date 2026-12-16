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
  const ctx=canvas.getContext('2d');
  return angle=>{
    const source=renderer.domElement,side=Math.min(source.width,source.height);
    const parent=model.parent;
    studio.add(model);
    // Centre a square crop in the existing drawing buffer, even on portrait screens.
    camera.aspect=source.width/source.height;
    const radius=3.93*source.height/side;
    camera.position.set(Math.sin(angle)*radius,.87+radius*.14,Math.cos(angle)*radius);
    camera.lookAt(0,.87,0);camera.updateProjectionMatrix();
    key.position.set(3*Math.cos(angle)+4*Math.sin(angle),5,4*Math.cos(angle)-3*Math.sin(angle));
    rim.position.set(-key.position.x,3,-key.position.z);
    try{
      renderer.render(studio,camera);
      ctx.drawImage(source,(source.width-side)/2,(source.height-side)/2,side,side,0,0,canvas.width,canvas.height);
    }finally{
      parent.add(model);
      model.updateWorldMatrix(true,true);
    }
  };
}

export function createWardrobe(doc,win,renderer,model,appearance){
  const el=id=>doc.getElementById(id);
  const open=el('home-wardrobe'),panel=el('wardrobe');
  if(!panel||!open)return;
  const {options}=appearance;
  let saved=null,trial,tab,angle,drag,raf=0;
  try{saved=outfit(options,JSON.parse(win.localStorage.getItem(storageKey)));}catch{}
  appearance.wear(saved);
  const canvas=el('wardrobe-preview'),portrait=createPortrait(renderer,model,canvas);
  const tabs=el('wardrobe-slots'),list=el('wardrobe-items'),note=el('wardrobe-note');
  const draw=()=>{
    if(raf)return;
    raf=win.requestAnimationFrame(()=>{
      raf=0;
      if(!panel.open)return;
      // The default is class-dependent. Show rain gear as an example in the studio.
      appearance.wear(trial??suit(options,'rain'));
      try{portrait(angle);}finally{appearance.wear(saved);}
    });
  };
  function selectedSet(){
    if(!trial)return 'auto';
    return ['none',...Object.keys(catalog)].find(id=>{
      const set=suit(options,id);
      return parts.every(k=>trial[k]===set[k]);
    });
  }
  function sync(){
    const id=selectedSet();
    el('wardrobe-name').textContent=id==='auto'?'跟随职业':id==='none'?'原貌':catalog[id]?.[0]??'自由搭配';
    note.textContent=trial?'仅调整外观，不改变职业和属性。':'随职业自动换装。此处展示听雨套装。';
    for(const button of list.children){
      const active=tab==='set'?id:(trial??suit(options,'rain'))[tab]??'none';
      button.setAttribute('aria-pressed',String(button.dataset.id===active));
    }
    draw();
  }
  function switchTab(key){
    tab=key;
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(key===b.dataset.slot));
    list.replaceChildren();
    const ids=key==='set'?['auto','none',...Object.keys(catalog)]:['none',...options[key]];
    for(const id of ids){
      const button=doc.createElement('button');
      button.type='button';button.dataset.id=id;
      const colors=catalog[id],label=key==='set'?colors?.[0]:colors?.[3+parts.indexOf(key)];
      button.textContent=id==='auto'?'跟随职业':id==='none'?(key==='set'?'原貌':'不穿戴'):label;
      if(colors){
        button.style.setProperty('--base',colors[1]);button.style.setProperty('--trim',colors[2]);
      }
      button.onclick=()=>{
        if(key==='set')trial=id==='auto'?null:suit(options,id);
        else trial={...(trial??suit(options,'rain')),[key]:id==='none'?null:id};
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
  open.disabled=false;
  open.onclick=()=>{
    trial=saved;angle=.21;panel.showModal();switchTab('set');
  };
  el('wardrobe-cancel').onclick=()=>panel.close();
  el('wardrobe-save').onclick=()=>{
    try{
      if(trial)win.localStorage.setItem(storageKey,JSON.stringify(trial));
      else win.localStorage.removeItem(storageKey);
    }catch{note.textContent='未能保存，请检查浏览器存储权限。';return;}
    saved=trial;appearance.wear(saved);panel.close();
  };
  panel.addEventListener('close',()=>{drag=null;appearance.wear(saved);});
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
}
