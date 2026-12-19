import WebSocket from 'ws';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fork} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {openLink} from '../src/coop-link.js';

import {lanNetworks,allowsPeer,lanIPv6,normalize,requestAccess} from '../desktop/lan-network.mjs';

// Synthetic campus /21 plus unrelated adapters. No packets leave the machine.
{
 const nic=(address,netmask='255.255.255.0')=>[{address,netmask,family:'IPv4',internal:false}];
 assert.equal(normalize('::ffff:127.0.0.1'),'127.0.0.1');
 assert.deepEqual(lanIPv6({WLAN:[{address:'fe80::2%1'},{address:'2001:db8:1::2'}],vmnet:[{address:'fd00::1'}]}),['[2001:db8:1::2]']);
 const nets=lanNetworks({
  'VMware Network Adapter':nic('192.168.1.1'),
  'vEthernet (WSL)':nic('172.20.16.1','255.255.240.0'),
  WLAN:nic('203.0.115.223','255.255.248.0'),
  bogus:nic('10.0.0.2','0.0.0.0'),broken:nic('10.0.0.3','255.0.255.0'),
  disconnected:nic('169.254.1.2'),onlyHost:nic('203.0.117.3','255.255.255.255')
 });
 assert.equal(nets.length,3);
 const wifi=nets[0].address;
 assert.equal(wifi,'203.0.115.223');
 const accept=(remoteAddress,localAddress=wifi,active=true)=>allowsPeer({remoteAddress,localAddress},nets,active);
 assert(accept('203.0.112.1')&&accept('203.0.119.254'));
 assert(!accept('203.0.111.254')&&!accept('203.0.120.1'));
 assert(!accept('203.0.116.1',wifi,false));
 const room={code:'123456',invite:'test-only'},rooms=new Map([[room.code,room]]);
 const check=(path,cookie,remoteAddress='203.0.120.1')=>requestAccess({
  headers:{host:wifi+':5224',cookie},socket:{localAddress:wifi,remoteAddress}
 },new URL(path,'http://'+wifi+':5224'),{nets,rooms,v6:[],port:5224});
 assert.equal(check('/'),null);
 assert.equal(check('/?invite=wrong&room=123456').expired,true);
 const grant=check('/?invite=test-only&room=123456');
 assert.equal(grant.room,room);
 assert.equal(check('/assets/test.js',grant.key).room,room);
 assert.equal(check('/coop',grant.key).room,room);
 assert.equal(check('/coop',grant.key,'203.0.120.2'),null);
 rooms.clear();
 assert.equal(check('/coop',grant.key),null);
 console.log('CROSS SUBNET OK: invitation, assets, socket, address binding and expiry');
 assert(!accept('192.168.1.2')&&!accept('203.0.115.10','192.168.1.1'));
 assert(accept('192.168.1.2','192.168.1.1'));
 assert(accept('127.0.0.1','127.0.0.1',false));
 assert(!accept('203.0.115.1','127.0.0.1'));
 console.log('SUBNET OK: Wi-Fi first, /21 boundaries, interface isolation, closed room, private LAN, loopback');
}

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
 const local='127.0.0.1',lan=ips.find(ip=>!ip.startsWith('['))??local;
 function client(ip,code,cookie){
  const c={log:[],states:[]};clients.push(c);
  const origin='http://'+ip+':'+port;
  class Socket extends WebSocket{
   constructor(url){super(url,{origin,headers:cookie?{Cookie:cookie}:{}});c.socket=this;}
  }
  c.link=openLink({Socket,address:'ws://'+ip+':'+port+'/coop',code,
   onState(type,m){c.states.push(type);if(type==='seat')c.seat=m;if(type==='end')c.end=m;},
   onData:m=>c.log.push(m)});
  return c;
 }
 const campus=lanNetworks().some(n=>n.address===lan&&!n.privateRange);
 const webStatus=async ip=>(await fetch('http://'+ip+':'+port+'/',{method:'HEAD'})).status;
 if(campus)assert.equal(await webStatus(lan),404,'no public WLAN page before hosting');
 const h=client(local);await until(()=>h.seat);
 assert.equal(await webStatus(lan),await webStatus(local),'same game available through the invitation');
 if(lan!==local){
  const remoteHost=client(lan);await until(()=>remoteHost.end);
  assert.match(remoteHost.end,/房主电脑/);
 }
 // IPv6 always exercises the invitation path, without a same-subnet exception.
 for(const ip of [lan,ips.find(ip=>ip.startsWith('['))].filter(ip=>ip&&ip!==local)){
  const host=client(local);await until(()=>host.seat);
  const base='http://'+ip+':'+port;
  const url=base+'/?invite='+host.seat.invite+'&room='+host.seat.code;
  assert.equal((await fetch(url.replace(host.seat.invite,'expired'))).status,410);
  const response=await fetch(url);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  await response.arrayBuffer();
  const modelPath='/models/enemies/raider.glb';
  const model=await fetch(base+modelPath,{headers:{cookie}});
  assert.equal(model.status,200);
  const payload=Buffer.from(await model.arrayBuffer());
  assert.equal(payload.toString('ascii',0,4),'glTF');
  assert.equal(Number(model.headers.get('x-file-size')),payload.length);
  const tag=model.headers.get('etag');
  assert(tag);
  assert.equal((await fetch(base+modelPath,{headers:{cookie,'if-none-match':tag}})).status,304);
  const original=await fetch('http://127.0.0.1:'+port+modelPath,{method:'HEAD'});
  assert(Number(model.headers.get('content-length'))<Number(original.headers.get('content-length')));
  const ready=()=>fetch(base+'/invite-ready',{headers:{cookie}}).then(r=>r.status);
  assert.equal(await ready(),204);
  await until(()=>host.states.includes('progress'));
  if(ip.startsWith('['))assert.equal(await webStatus(ip),404);
  const wrong=client(ip,h.seat.code,cookie);await until(()=>wrong.end);assert.match(wrong.end,/不存在/);
  const invited=client(ip,host.seat.code,cookie);
  await until(()=>invited.link.connected&&host.link.connected);
  assert(!invited.seat.invite);
  host.link.close();await until(()=>invited.end);
  assert.equal(await ready(),404);
  assert.equal((await fetch(url)).status,410);
  const after=path=>fetch(base+path,{headers:{cookie},method:'HEAD'}).then(r=>r.status);
  assert.equal(await after('/audio/effects.json'),200);
  if(ip.startsWith('[')){
   assert.equal(await after('/'),404);
   assert.equal(await after(modelPath),404);
   assert.equal((await fetch(base+'/audio/effects.json',{method:'HEAD'})).status,404);
  }
  console.log('INVITE OK',ip.startsWith('[')?'IPv6':'IPv4','room binding, progress and revocation');
 }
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
 if(campus)assert.equal(await webStatus(lan),404,'WLAN page closes with the last room');
 console.log('LINK OK',lan,'two reconnects, 202 messages in order, no duplicated actions, bad code and third player denied');
}finally{
 for(const c of clients)c.link.close();
 server.disconnect();
}
