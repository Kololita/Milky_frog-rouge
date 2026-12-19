import assert from 'node:assert/strict';
import {RunProgress} from '../src/run-map.js';
import {createCoopSave} from '../src/coop-save.js';

function device(side){
 const store=new Map([['milk-heroes-run-v1','solo']]);
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const open=()=>{const saves=createCoopSave(storage);saves.lobby(side);return saves;};
 const saves=open(),run=new RunProgress('100000000',{lootSeat:side,ultimate:side===1?'wood':'metal',ascension:2});
 const player={health:80+side,potions:5+side};
 const save=phase=>saves.capture(run,phase,()=>({run:run.snapshot(),player,assembly: {boards:{}}}));
 return {store,saves,open,run,player,save};
}
const host=device(-1),guest=device(1);
const common=(a,b)=>a.open().common(b.open().ids());
for(const d of [host,guest]){
 d.saves.start('run-A');d.save();
 assert.equal(d.saves.ids().length,1);
}
const map=common(host,guest);
assert.equal(map.data.player.health,79);assert.equal(common(guest,host).data.player.potions,6);
const node=host.run.available()[0].id;
host.run.select(node);host.save();
assert.equal(common(host,guest).id,map.id);
guest.run.select(node);guest.save();
assert.equal(common(host,guest).data.run.status,'preparing');
for(const d of [host,guest]){
 d.save('ready');d.run.begin();d.player.health=15;d.save();
 assert.equal(d.store.get('milk-heroes-run-v1'),'solo');
}
assert.equal(common(guest,host).data.player.health,81);
assert.equal(RunProgress.restore(common(host,guest).data.run).selected.id,node);
assert.equal(common(host,device(1)),undefined);
host.run.finish(false);host.save();assert.equal(common(guest,host),undefined);
guest.run.finish(false);guest.save();assert.deepEqual(guest.open().ids(),[]);
for(const d of [host,guest])assert.equal(d.store.get('milk-heroes-run-v1'),'solo');
console.log('Dual saves OK: previous common snapshot, distinct players, pre-fight rollback, missing partner, defeat, solo isolation');
