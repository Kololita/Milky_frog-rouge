// Run against the local web host. Use an independent guest service and no UDP lookup.
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {WebSocket} from 'ws';
import {once} from 'node:events';
import {startLanHost} from '../desktop/lan-host.mjs';
import {parseInvite,encodeInvite} from '../desktop/lan-invite.mjs';
import {openLink} from '../src/coop-link.js';
const host=5224,local=await startLanHost(0),links=[];
function connect(port,options={}){
 const client={events:[],data:[]};
 class Socket extends WebSocket{
  constructor(url){super(url,{origin:'http://127.0.0.1:'+port});client.socket=this;}
 }
 client.link=openLink({...options,Socket,address:'ws://127.0.0.1:'+port+'/coop',
  onState(type,msg){client.events.push(type);if(type==='seat')client.seat=msg;if(type==='end')client.reason=msg;},
  onData(msg){client.data.push(msg);}});
 links.push(client);return client;
}
async function until(fn){
 for(let n=0;n<280;n++){if(fn())return;await sleep(25);}
 throw Error(String(fn)+' '+JSON.stringify(links.map(c=>[c.events,c.reason])));
}
try{
 const a=connect(host);await until(()=>a.seat);
 const {code,ips,invite,token}=a.seat;
 const url='http://'+ips[0]+':'+host+'/?invite='+invite+'&room='+code;
 const invitation=encodeInvite(url);
 assert.deepEqual(parseInvite(invitation),parseInvite(url));
 for(const invalid of ['http://127.0.0.1:5224/','http://localhost:5224/','http://10.1.2.3:80/','https://10.1.2.3:5224/']){
  assert(!parseInvite(invalid+url.slice(url.indexOf('?'))));
 }
 const bad=connect(local.port,{code,invitation:encodeInvite(url.replace(invite,'X'.repeat(24)))});
 await until(()=>bad.reason);assert(!bad.seat);
 const b=connect(local.port,{code,invitation});
 await until(()=>a.link.connected&&b.link.connected);
 const duplicate=connect(host,{code,recover:token});await until(()=>duplicate.reason);
 assert.match(duplicate.reason,/另一个窗口/);
 a.link.send('before');await until(()=>b.data.length===1);
 b.socket.terminate();await until(()=>!a.link.connected);
 await until(()=>a.link.connected&&b.link.connected);
 a.socket.terminate();await until(()=>!b.link.connected);
 await until(()=>a.link.connected&&b.link.connected);
 assert.deepEqual(b.data,['before']);
 console.log('Direct code, invalid invite, duplicate host and transient reconnect OK');
 // Simulate abrupt tab loss using a raw host, with a guest still connected.
 a.link.close();await until(()=>b.reason);
 assert.equal((await fetch(url,{method:'HEAD'})).status,410);
 const sock=new WebSocket('ws://127.0.0.1:'+host+'/coop',{origin:'http://127.0.0.1:'+host});
 await once(sock,'open');
 sock.send(JSON.stringify({type:'recover',code,token,version:'0.8.0'}));
 const seat=JSON.parse((await once(sock,'message'))[0]);
 assert.equal(seat.invite,invite);
 const guest=connect(local.port,{code,invitation:url});
 await until(()=>guest.link.connected);
 sock.terminate();await until(()=>guest.events.includes('offline'));
 guest.link.send('stale');
 const next=connect(host,{code,recover:seat.token});
 await until(()=>next.link.connected&&guest.link.connected);
 assert(guest.events.includes('recovered'));
 next.link.send('new');guest.link.send('confirmed');
 await until(()=>next.data.length&&guest.data.length);
 assert.deepEqual(next.data,['confirmed']);assert.deepEqual(guest.data,['new']);
 assert.equal(next.seat.invite,invite);
 assert.equal((await fetch(url,{method:'HEAD'})).status,200);
 console.log('Same room and invite restored, stale messages discarded, new session works');
 guest.link.close();await until(()=>next.reason);
 assert.equal((await fetch(url,{method:'HEAD'})).status,410);
}finally{
 for(const c of links)c.link.close();
 local.close();
}
