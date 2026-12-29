// Two independent local game services. No IP, URL or host port shared by the clients.
import {startLanHost} from '../desktop/lan-host.mjs';
import {openLink} from '../src/coop-link.js';
import {setTimeout as sleep} from 'node:timers/promises';
import {WebSocket} from 'ws';
import assert from 'node:assert/strict';
const servers=[],clients=[];
function connect(service,code){
 const client={events:[],log:[]};
 class Socket extends WebSocket{
  constructor(url){super(url,{origin:'http://127.0.0.1:'+service.port});client.socket=this;}
 }
 client.link=openLink({address:'ws://127.0.0.1:'+service.port+'/coop',Socket,code,
  onState(type,data){client.events.push(type);if(type==='seat')client.seat=data;if(type==='end')client.reason=data;},
  onData:m=>client.log.push(m)});
 clients.push(client);return client;
}
async function until(predicate){
 for(let i=0;i<300;i++){if(predicate())return;await sleep(20);}
 throw Error(String(predicate)+' '+JSON.stringify(clients.map(c=>[c.events,c.reason])));
}
try{
 for(let i=0;i<2;i++)servers.push(await startLanHost(0));
 const [a,b]=servers;
 await assert.rejects(startLanHost(a.port),{code:'EADDRINUSE'});
 const host=connect(a);await until(()=>host.seat);
 const guest=connect(b,host.seat.code);
 await until(()=>guest.link.connected&&host.link.connected);
 assert(!guest.seat.host&&guest.seat.code===host.seat.code);
 host.link.send('ready');guest.link.send('ack');
 await until(()=>host.log.length===1&&guest.log.length===1);
 console.log('ROOM CODE OK: independent services, six digits, bidirectional link');
 guest.socket.terminate();
 await until(()=>!guest.link.connected&&!host.link.connected);
 for(let i=0;i<50;i++)host.link.send(i);
 await until(()=>guest.link.connected&&guest.log.length===51);
 assert.deepEqual(guest.log,['ready',...Array.from({length:50},(_,i)=>i)]);
 guest.link.close();await until(()=>host.reason);
 console.log('RELAY OK: original seat, ordered replay and leave');
 const stale=connect(b,host.seat.code);await until(()=>stale.reason);
 assert.match(stale.reason,/未找到/);
 console.log('STALE OK: closed room rejected');
}finally{
 for(const c of clients)c.link.close();
 for(const s of servers)s.close();
}
