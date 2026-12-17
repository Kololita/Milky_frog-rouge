import WebSocket from 'ws';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fork} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {openLink} from '../src/coop-link.js';

const server=fork(new URL('./lan-server.mjs',import.meta.url),['--verify']);
const clients=[];
async function until(test){
 for(let i=0;i<160;i++){
  if(test())return;
  await pause(25);
 }
 throw Error('timeout waiting for '+test);
}
try{
 const [{port,ips}]=await once(server,'message');
 const local='127.0.0.1',lan=ips[0]??local;
 function client(ip,code){
  const c={log:[],states:[]};clients.push(c);
  const origin='http://'+ip+':'+port;
  class Socket extends WebSocket{
   constructor(url){super(url,{origin});c.socket=this;}
  }
  c.link=openLink({Socket,address:'ws://'+ip+':'+port+'/coop',code,
   onState(type,m){c.states.push(type);if(type==='seat')c.seat=m;if(type==='end')c.end=m;},
   onData:m=>c.log.push(m)});
  return c;
 }
 const h=client(local);await until(()=>h.seat);
 const bad=client(lan,'000000');await until(()=>bad.end);assert.match(bad.end,/不存在/);
 const g=client(lan,h.seat.code);await until(()=>h.link.connected&&g.link.connected);
 assert(h.seat.host&&!g.seat.host);
 const extra=client(lan,h.seat.code);await until(()=>extra.end);assert.match(extra.end,/已满/);
 for(let round=0;round<2;round++){
  const off=[g,h][round];
  const token=off.seat.token;
  for(let i=0;i<40;i++)g.link.send({i:round*100+i});
  off.socket.terminate();
  await until(()=>!h.link.connected&&!g.link.connected);
  for(let i=40;i<100;i++)g.link.send({i:round*100+i});
  h.link.send('travel-'+round);h.link.send('obsolete',true);
  await until(()=>h.link.connected&&g.link.connected&&g.log.length===round+1&&h.log.length===100*(round+1));
  assert.equal(off.seat.token,token);
 }
 assert.deepEqual(h.log.map(m=>m.i),Array.from({length:200},(_,i)=>i));
 assert.deepEqual(g.log,['travel-0','travel-1']);
 h.link.close();await until(()=>g.end);
 console.log('LINK OK',lan,'two reconnects, 202 messages in order, no duplicated actions, bad code and third player denied');
}finally{
 for(const c of clients)c.link.close();
 server.disconnect();
}
