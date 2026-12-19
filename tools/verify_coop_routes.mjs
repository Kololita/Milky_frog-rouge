import assert from 'node:assert/strict';
import {BOON_SECONDS,ROUTE_SECONDS,createRouteHold} from '../src/coop-route.js';
import {RunProgress,shopOffers} from '../src/run-map.js';
import {RUN_EVENTS,resolveRunEvent,rollWorkshopOffers} from '../src/run-events.js';
assert.equal(BOON_SECONDS,2.5/1.5);
assert.equal(ROUTE_SECONDS,2.5/1.4/1.5);
for(const [key,seconds,framesToFill] of [['boon',BOON_SECONDS,34],['map/0',undefined,24],['after/1',undefined,24]]){
 const hold=createRouteHold(()=>true,()=>{});
 for(let i=1;i<=framesToFill;i++){
  const state=hold.update(key,.05,{id:'A'},()=>assert.fail('No solo commit'),seconds);
  assert.equal(state.fill===1,i===framesToFill,key+' at '+i);
 }
}
const queue=[],crossed=[];
const pair=[true,false].map((host,i)=>createRouteHold(()=>host,m=>queue.push([1-i,m])));
const flush=()=>{while(queue.length){const [i,m]=queue.shift();pair[i].receive(m);}};
const tick=(i,id)=>pair[i].update('floor',.05,id?{id}:null,door=>crossed.push([i,door]));
function frames(a,b,n){for(let j=0;j<n;j++){tick(0,a);tick(1,b);flush();}}
frames('A','B',60);
assert.equal(pair[0].state.fill,1);
assert.equal(pair[1].state.peer.fill,1);
assert.equal(crossed.length,0);
frames('A',null,1);
assert.equal(pair[1].state.fill,0);
assert.equal(pair[0].state.fill,1);
frames('A','A',24);
tick(0,'A');assert(pair[0].locked);
tick(1,null);tick(1,'A');flush();
assert(!pair[0].locked);
assert.equal(crossed.length,0);
frames('A','A',22);
assert.equal(crossed.length,0);
frames('A','A',2);
assert.deepEqual(crossed,[[1,'A'],[0,'A']]);
console.log('Route OK: independent halves, exit, stale commit rejected, one joint crossing');
const distinct=([a,b])=>{
 assert(a.length&&a.length===b.length);
 assert(!a.some(id=>b.includes(id)),JSON.stringify([a,b]));
};
let events=0;
for(let i=0;i<250;i++){
 const runs=[-1,1].map(lootSeat=>new RunProgress(String(100000000+i),{ultimate:'metal',lootSeat,ascension:i%6}));
 const node={eventSeed:i,shopSeed:i};
 const state={gold:500,potions:8,capacity:8,health:120,maxHealth:120,attack:50};
 for(const event of RUN_EVENTS){
  for(const [choice,option] of (event.choices??[]).entries()){
   if(!option.gear&&!option.skillCount)continue;
   const result=runs.map(run=>resolveRunEvent({...node,eventId:event.id},choice,state,[],run));
   distinct(result.map(r=>r.rewards.concat(r.choices).map(item=>item.item)));
   events++;
  }
 }
 distinct(runs.map(r=>shopOffers(node,[],r.lootSeat).map(item=>item.id)));
 distinct(runs.map(r=>rollWorkshopOffers(node,[],{},r.ascension,i%5,r.lootSeat).flatMap(c=>c.offers.map(o=>o.item.id))));
 for(const r of runs){
  assert(r.select(r.available()[0].id));
  assert(r.begin()&&r.finish(true,1,{aftermath:true}));
 }
 distinct(runs.map(r=>r.lootChoices));
 assert.equal(runs[0].selected.encounter,runs[1].selected.encounter);
 assert.deepEqual(runs[0].available().map(n=>n.id),runs[1].available().map(n=>n.id));
}
console.log('Individual offers OK:',events,'event choices, 250 each of workshops, shops and battle drops');
