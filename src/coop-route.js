// Only the host proposes a crossing. A fresh reply prevents a stale full meter
// from committing after the guest has stepped out and back into the same gate.
export const SOLO_BOON_SECONDS=2.5;
export const BOON_SECONDS=SOLO_BOON_SECONDS/1.5;
export const ROUTE_SECONDS=2.5/1.4/1.5;
export const ROUTE_HINT='同门站满约 '+ROUTE_SECONDS.toFixed(1)+' 秒 · 金色是你，青色是队友';
export function createRouteHold(isHost,send){
 let current,serial=0;
 function reset(){current=null;}
 function publish(s,fast=false){
  s.age=0;send({kind:'gate',step:'meter',key:s.key,id:s.id,visit:s.visit,fill:s.fill},fast);
 }
 function finish(s){
  if(s!==current)return;
  current=null;
  s.go(s.id);
 }
 function update(key,dt,node,go,duration=ROUTE_SECONDS){
  if(current?.key!==key)current={key,go,id:null,fill:0,visit:++serial,age:0,peer:null,lock:null};
  const s=current,id=node?.id??null;
  if(s.lock)return s;
  const change=s.id!==id,previous=s.fill;
  if(change){s.visit=++serial;s.id=id;s.fill=0;}
  const elapsed=Math.min(.1,Math.max(0,dt));
  if(id!=null)s.fill=Math.min(1,s.fill+elapsed/duration);
  s.age+=elapsed;
  if(change||s.fill===1&&previous<1)publish(s);
  else if(s.age>=.075)publish(s,true);
  if(isHost()&&s.fill===1&&s.peer?.id===id&&s.peer.fill===1){
   s.lock=++serial;
   send({kind:'gate',step:'lock',key,id,visit:s.peer.visit,lock:s.lock});
  }
  return s;
 }
 function receive(m){
  const s=current;
  if(m.step==='lock'&&!isHost()){
   const ok=!!s&&s.key===m.key&&s.visit===m.visit&&s.id===m.id&&s.fill===1;
   send({kind:'gate',step:'reply',key:m.key,lock:m.lock,ok});
   if(ok)finish(s);
   return;
  }
  if(!s||s.key!==m.key)return;
  if(m.step==='meter'&&(!s.peer||m.visit>=s.peer.visit))s.peer=m;
  if(m.step==='reply'&&isHost()&&s.lock&&m.lock===s.lock){
   if(m.ok)finish(s);
   else{s.lock=null;s.peer=null;}
  }
 }
 return {update,receive,reset,get locked(){return !!current?.lock;},get state(){return current;}};
}
