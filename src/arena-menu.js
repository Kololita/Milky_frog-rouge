import {SELECTABLE_ENCOUNTERS} from './encounters.js';

export function createArenaMenu(doc,{select=()=>{}}={}){
 const dialog=doc.getElementById?.('boss-arena-dialog'),root=doc.getElementById?.('arena-encounters'),entries=[];let ready=false;
 if(!dialog)return {entries,setReady(){}};
 const choose=id=>{if(!ready)return;dialog.close();select(id);};
 const boss=doc.getElementById('home-samurai');if(boss){boss.addEventListener('click',()=>choose('samurai'));entries.push({id:'samurai',button:boss});}
 const surge=doc.getElementById('home-surge');
 if(surge){surge.addEventListener('click',()=>choose('surge'));entries.push({id:'surge',button:surge});}
 root?.replaceChildren();
 if(root)for(const [kind,label] of [['boss','首领'],['elite','精英'],['monster','小怪'],['training','训练']]){
  const section=doc.createElement('section'),heading=doc.createElement('h3'),grid=doc.createElement('div');
  heading.textContent=label;grid.className='arena-encounter-grid';
  for(const encounter of SELECTABLE_ENCOUNTERS){
   if(encounter.kind!==kind||entries.some(entry=>entry.id===encounter.id))continue;
   const button=doc.createElement('button');
   button.type='button';button.disabled=true;button.textContent=encounter.name??encounter.stats.name;
   button.addEventListener('click',()=>choose(encounter.id));
   entries.push({id:encounter.id,button});grid.append(button);
  }
  if(grid.children.length){section.append(heading,grid);root.append(section);}
 }
 doc.getElementById('home-arena')?.addEventListener('click',()=>dialog.showModal());doc.getElementById('arena-close')?.addEventListener('click',()=>dialog.close());
 return {entries,setReady(value=true){ready=Boolean(value);for(const {button} of entries)button.disabled=!ready;}};
}
