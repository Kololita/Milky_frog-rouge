import {createSocket} from 'node:dgram';
import {createHmac,randomBytes} from 'node:crypto';
import {WebSocket} from 'ws';
import {parseInvite} from '../src/coop-invite.js';
import {allowsPeer} from './lan-network.mjs';

const PORT=45986,GROUP='239.255.79.80';
const proof=(code,s)=>createHmac('sha256',code).update(s).digest('hex').slice(0,32);
const broadcast=n=>[24,16,8,0].map(shift=>(n.network|~n.mask)>>>shift&255).join('.');
const nearby=(net,peer)=>allowsPeer({localAddress:net.address,remoteAddress:peer},[net],true);
const stop=s=>{try{s.close();}catch{}};
const interfaces=nets=>nets.filter(n=>n.priority!==2&&n.mask!==-2);
const ignore=()=>{};

// Only actual hosts listen, and only while a room exists. Queries carry a fresh
// nonce, never the invitation, seat credentials or the literal room number.
function listen(rooms,networks,port){
 const socket=createSocket({type:'udp4',reuseAddr:true});
 socket.on('error',()=>stop(socket));
 let since=0,count=0;
 socket.on('message',(data,from)=>{
  if(data.length!==64||!rooms.size)return;
  const query=/^NAIWA1 ([a-f0-9]{24}) ([a-f0-9]{32})$/.exec(data.toString());
  if(!query||!interfaces(networks()).some(n=>nearby(n,from.address)))return;
  if(Date.now()-since>1000){since=Date.now();count=0;}
  if(++count>80)return;
  for(const {code,seats} of rooms.values()){
   if(!seats[0].ws||proof(code,'find:'+query[1])!==query[2])continue;
   const response=proof(code,'here:'+query[1]+':'+port);
   socket.send('NAIWA1 '+port+' '+response,from.port,from.address,ignore);
   break;
  }
 });
 socket.bind(PORT,'0.0.0.0',()=>{
  for(const net of interfaces(networks()))try{socket.addMembership(GROUP,net.address);}catch{}
 });
 return ()=>stop(socket);
}

function find(code,nets,ws){
 return new Promise(resolve=>{
  const nonce=randomBytes(12).toString('hex');
  const query='NAIWA1 '+nonce+' '+proof(code,'find:'+nonce);
  const sockets=[],timers=[];
  let done=false;
  const abort=()=>finish(null);
  function finish(target){
   if(done)return;
   done=true;ws.off('close',abort);
   for(const t of timers)clearTimeout(t);
   for(const s of sockets)stop(s);
   resolve(target);
  }
  ws.once('close',abort);
  for(const net of interfaces(nets)){
   const s=createSocket('udp4');sockets.push(s);
   s.on('error',ignore);
   s.on('message',(data,from)=>{
    if(done||from.port!==PORT||data.length>64||!nearby(net,from.address))return;
    const reply=/^NAIWA1 (\d{4,5}) ([a-f0-9]{32})$/.exec(data.toString());
    if(!reply||+reply[1]<1024||+reply[1]>65535||reply[2]!==proof(code,'here:'+nonce+':'+reply[1]))return;
    finish(from.address+':'+reply[1]);
   });
   s.bind(0,net.address,()=>{
    if(done)return stop(s);
    try{s.setBroadcast(true);}catch{}
    try{s.setMulticastInterface(net.address);s.setMulticastTTL(1);}catch{}
    for(const delay of [0,350,950])timers.push(setTimeout(()=>{
     if(done)return;
     for(const dest of [broadcast(net),GROUP])s.send(query,PORT,dest,ignore);
    },delay));
   });
  }
  timers.push(setTimeout(abort,1650));
 });
}

// Keep the renderer connected to its own loopback service. The local game
// service relays to the discovered host, including Electron's ephemeral port.
export function createDiscovery(rooms,networks,port){
 const routes=new Map();
 let release;
 function update(){
  if(rooms.size&&!release)release=listen(rooms,networks,port);
  if(!rooms.size&&release){release();release=null;}
 }
 async function join(ws,m,fail){
  const reconnect=m.type==='resume';
  let token=reconnect?m.token:null;
  const route=routes.get(token);
  const direct=m.invitation?parseInvite(m.invitation):null;
  if(m.invitation&&(!direct||direct.code!==m.code))return fail('邀请无效，请复制房主当前的完整邀请链接或直连邀请码。');
  const target=reconnect?(route?.code===m.code&&route.target):direct?.target??await find(m.code,networks(true),ws);
  const invite=reconnect?route?.invite:direct?.invite;
  if(ws.readyState!==1)return;
  if(!target)return fail('未找到房间。请核对六位房间码和局域网，校园网限制广播时可用邀请链接。');
  const peer=new WebSocket('ws://'+target+'/coop'+(invite?'?room='+m.code+'&invite='+invite:''),{origin:'http://'+target,handshakeTimeout:3000,
   perMessageDeflate:false,maxPayload:128*1024});
  const send=(socket,data)=>{
   if(socket.readyState!==1)return;
   if(socket.bufferedAmount>2097152)return socket.terminate();
   socket.send(data,{binary:false});
  };
  let seated=false;
  peer.on('error',()=>{if(!reconnect&&!seated)fail(invite?'直连失败，请检查房主是否在线、邀请是否过期，或改用 IPv6 备用链接。':'已找到房间，但连接失败。请尝试房主的邀请链接。');});
  peer.on('open',()=>send(peer,JSON.stringify({type:m.type,version:m.version,build:m.build,code:m.code,...(reconnect?{token}:{})})));
  peer.on('message',data=>{
   if(!seated){
    let reply;
    try{reply=JSON.parse(data);}catch{return peer.terminate();}
    if(reply.type==='seat'&&!reply.host&&reply.code===m.code&&/^[a-f0-9]{40}$/.test(reply.token)){
     seated=true;token=reply.token;
     routes.set(token,{target,invite,code:m.code,peer});
    }else if(reply.type!=='error')return peer.terminate();
   }
   send(ws,data);
  });
  ws.on('message',data=>send(peer,data));
  peer.on('close',()=>ws.close());
  ws.on('close',()=>{
   peer.close();
   if(seated)setTimeout(()=>{if(routes.get(token)?.peer===peer)routes.delete(token);},130000).unref();
  });
 }
 return {update,join,close(){release?.();routes.clear();}};
}
