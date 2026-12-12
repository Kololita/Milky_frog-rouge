import {canRollEquipmentPassives} from './equipment-passives.js';
import {fillEquipmentRewardCard} from './equipment-reward-view.js';
import {deriveSeed,seededRandom} from './run-random.js';

export function createEquipmentReforge(doc,equipment){
 const dialog=doc.createElement('dialog');
 dialog.className='equipment-reforge';
 dialog.setAttribute('aria-label','装备改装');
 doc.body.append(dialog);
 let cancel;
 function button(label,action){
  const node=doc.createElement('button');
  node.type='button';node.textContent=label;node.addEventListener('click',action);
  return node;
 }
 const items=()=>equipment()?.hingeItems().map(entry=>entry.item).filter(item=>canRollEquipmentPassives(item))??[];
 function close(){cancel=null;dialog.close();}
 dialog.addEventListener('cancel',event=>{event.preventDefault();cancel?.();});
 return {canOpen:()=>items().length>0,close,open({seed,pending,onReveal,onDone}){
  if(dialog.open)return false;
  const available=items();
  if(!available.length)return false;
  const menu=equipment();
  function finish(){close();onDone?.();}
  function compare(item,revealing){
   const draft=menu.reforgePreview(item.id,seededRandom(deriveSeed(seed,item.id)));
   if(!draft||revealing&&onReveal?.(item.id)===false)return false;
   dialog.replaceChildren();
   const layout=doc.createElement('div'),controls=doc.createElement('div'),arrow=doc.createElement('span');
   layout.className='reforge-comparison';controls.className='reforge-controls';
   arrow.textContent='→';arrow.setAttribute('aria-hidden','true');
   const original=doc.createElement('section'),proposed=doc.createElement('section');
   for(const [section,label,value] of [[original,'改装前',item],[proposed,'改装后',{...draft.item,shape:item.shape}]]){
    const heading=doc.createElement('h3'),card=doc.createElement('article');
    heading.textContent=label;
    fillEquipmentRewardCard(doc,card,value);section.append(heading,card);
   }
   cancel=finish;
   controls.append(button('保留',finish),arrow,button('确认改装',()=>{
    if(menu.applyReforge(item.id,draft))finish();
   }));
   layout.append(original,controls,proposed);dialog.append(layout);
   return true;
  }
  if(pending){
   const selected=available.find(item=>item.id===pending);
   if(!selected||!compare(selected,false))return false;
  }else{
   dialog.replaceChildren();
   const heading=doc.createElement('h2'),list=doc.createElement('div');
   heading.textContent='选择要改装的装备';list.className='reforge-inventory';
   for(const item of available){
    const entry=button('',()=>compare(item,true));
    fillEquipmentRewardCard(doc,entry,item);list.append(entry);
   }
   cancel=close;
   dialog.append(heading,list,button('返回',close));
  }
  dialog.showModal();
  return true;
 }};
}
