import {RunProgress} from './run-map.js';

// Keep snapshots on their owner’s machine. Only matching checkpoint IDs are exchanged.
// The previous checkpoint covers a disconnect between the two local writes.
const KEY='milk-heroes-duo-v1';
export function createCoopSave(storage){
 let entries=[],session='',side=0,last='';
 function read(){
  try{
   const saved=JSON.parse(storage.getItem(KEY));
   return Array.isArray(saved)?saved.filter(({id,data})=>{
    if(typeof id!=='string'||!data?.run?.lootSeat||!data.assembly||!Number.isFinite(data.player?.health)||!Number.isFinite(data.player?.potions))return false;
    try{RunProgress.restore(data.run);return true;}catch{return false;}
   }):[];
  }catch{return [];}
 }
 function write(next){
  entries=next;
  try{return storage.setItem(KEY,JSON.stringify(entries))!==false;}catch{return false;}
 }
 return {
  lobby(seat){side=seat;entries=read().filter(e=>e.data.run.lootSeat===seat);last=session='';},
  ids(){return entries.map(e=>e.id);},
  common(ids){return entries.find(e=>Array.isArray(ids)&&ids.includes(e.id));},
  start(id,restored){
   session=id;last='';
   if(restored)entries=[restored];
  },
  capture(run,phase,getData){
   if(!session||run.lootSeat!==side)return true;
   if(run.status==='won'||run.status==='lost'){session='';return write([]);}
   // Mid-event purchases and unclaimed rewards must never be paired with a
   // different peer decision. Commit at entrance and after the joint barrier.
   const step=phase??run.aftermath?.stage??run.status;
   if(!['map','startingReward','preparing','ready','event','shop','rest','unopened','claimed'].includes(step))return true;
   const id=[session,run.map.seed,run.ascension,run.layer,run.path.join(','),run.selected?.id,run.selected?.type,step].join('/');
   if(last===id)return true;
   const data=structuredClone(getData());
   const ok=write([{id,data},...entries.filter(e=>e.id!==id).slice(0,2)]);
   if(ok)last=id;
   return ok;
  }
 };
}
