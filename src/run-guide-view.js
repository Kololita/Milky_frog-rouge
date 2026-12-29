import {keyLabel} from './settings.js';
import './run-guide.css';

// The overlay is visual only. Keep the real HUD, pointer targets and modal focus intact.
export function createGuideView(bindings,pad){
 const layer=document.createElement('div');
 layer.id='run-guide';layer.hidden=true;
 layer.innerHTML=`<svg width="100%" height="100%" aria-hidden="true">
 <defs><mask id="guide-cut"><rect width="100%" height="100%" fill="white"/><g fill="black"></g></mask></defs>
 <rect width="100%" height="100%" fill="#03110f" mask="url(#guide-cut)"/><g fill="none" stroke="#ffdf88" stroke-width="2"></g>
 </svg><div role="status" aria-live="polite"></div>`;
 const [holes,edges]=layer.querySelectorAll('g'),card=layer.lastElementChild;
 const shade=layer.querySelector('svg>rect');
 let previous='';
 function hide(){layer.hidden=true;previous='';delete layer.dataset.hint;}
 function draw(id,text,targets=[],dim=0,kind=''){
  const host=kind==='shop'?document.getElementById('shop-leave').closest('dialog'):kind==='board'?document.getElementById('equipment-dialog'):document.body;
  if(layer.parentNode!==host)host.append(layer);
  layer.hidden=false;card.hidden=!text;
  layer.dataset.hint=id;layer.className=kind;
  const keys=bindings();
  const label=k=>keyLabel(keys[k]??k);
  const value=text.replace(/\{(\w+)\}/g,(_,key)=>{
   if(key==='walk')return '{'+(pad()?'左摇杆':['KeyW','KeyA','KeyS','KeyD'].map(label).join(' '))+'}';
   return '{'+label(key)+'}';
  });
  if(value!==previous){
   previous=value;card.replaceChildren();
   for(const [i,part] of value.split(/[{}]/).entries()){
    if(!part)continue;
    if(i%2){const k=document.createElement('kbd');k.textContent=part;card.append(k);}
    else card.append(part);
   }
  }
  const boxes=targets.map(item=>typeof item==='string'?document.querySelector(item)?.getBoundingClientRect():item)
    .filter(r=>r?.width>0&&r.height>0&&r.left<innerWidth&&r.top<innerHeight&&r.left+r.width>0&&r.top+r.height>0);
  shade.style.opacity=boxes.length?dim:0;
  for(const group of [holes,edges]){
   while(group.children.length>boxes.length)group.lastChild.remove();
   boxes.forEach((r,i)=>{
    let rect=group.children[i];
    if(!rect){rect=document.createElementNS('http://www.w3.org/2000/svg','rect');group.append(rect);}
    for(const [k,v] of Object.entries({x:r.left-5,y:r.top-5,width:r.width+10,height:r.height+10,rx:r.round?Math.min(r.width,r.height)/2:9}))
     rect.setAttribute(k,Math.round(v));
   });
  }
  const box=boxes[0];
  if(kind==='intro'&&box){
   card.style.left=Math.min(innerWidth/2,Math.max(195,box.left+box.width*.65))+'px';
   card.style.top=box.top+box.height+42+'px';
  }else{card.style.left='';card.style.top='';}
 }
 return {draw,hide};
}
