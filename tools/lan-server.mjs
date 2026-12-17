// Serve only the compiled game. Do not expose the Vite server, source or saves.
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {extname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {local,lanNetworks,lanIPv6,requestAccess} from './lan-network.mjs';
import {randomBytes,randomInt} from 'node:crypto';
import {WebSocketServer} from 'ws';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
let nets=lanNetworks(),v6=lanIPv6(),updated=Date.now();
function networks(refresh=false){
 if(refresh||Date.now()-updated>=2000){nets=lanNetworks();v6=lanIPv6();updated=Date.now();}
 return nets;
}
const addresses=()=>[...networks(true).map(n=>n.address),...v6];
const rooms=new Map();
function access(req,url){
 return requestAccess(req,url,{nets:networks(),v6,rooms,port});
}
function progress(room,step){
 if(room&&!room.seats[1].claimed&&room.progress!==step){
  room.progress=step;send(room.seats[0].ws,{type:'progress',step});
 }
}
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.gz':'application/gzip','.ogg':'audio/ogg','.svg':'image/svg+xml','.json':'application/json','.gif':'image/gif'};
let port=process.send&&process.argv.includes('--verify')?0:5201;
const server=createServer((req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method))throw Error();
  const url=new URL(req.url,'http://localhost'),path=decodeURIComponent(url.pathname);
  const grant=access(req,url);
  if(!grant)throw Error();
  res.setHeader('Referrer-Policy','no-referrer');
  if(grant.expired){
   res.writeHead(410,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
   return res.end('邀请已过期或链接不完整。请让房主重新复制当前房间的完整链接。');
  }
  if(grant.first){
   res.setHeader('Set-Cookie',grant.key+'; HttpOnly; Path=/; SameSite=Lax');
   if(req.method==='GET')progress(grant.room,'page');
  }
  if(path==='/invite-ready'&&grant.room){
   progress(grant.room,'ready');
   return res.writeHead(204,{'Cache-Control':'no-store'}).end();
  }
  const file=resolve(root,path==='/'?'index.html':path.slice(1)),type=types[extname(file)];
  if(!file.startsWith(root)||!type||!statSync(file).isFile())throw Error();
  if(grant.room&&type==='text/javascript'&&grant.room.progress==='page')progress(grant.room,'loading');
  res.writeHead(200,{'Content-Type':type,'Cache-Control':grant.first?'no-store':'no-cache','X-Content-Type-Options':'nosniff'});
  createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{res.writeHead(404).end();}
});
const sockets=new WebSocketServer({server,path:'/coop',maxPayload:128*1024,verifyClient:({req,origin})=>{
 const ip=req.socket.remoteAddress,host=req.headers.host;
 const grant=access(req);
 req.invitedRoom=grant?.room;
 return !!grant&&
  (origin==='http://'+host||local(ip)&&origin==='http://127.0.0.1:5202');
}});
const send=(ws,msg)=>{if(ws?.readyState===1)ws.send(JSON.stringify(msg));};
function end(room,reason){
 rooms.delete(room.code);clearTimeout(room.expire);
 for(const seat of room.seats){send(seat.ws,{type:'end',reason});seat.ws?.close();}
}
function link(room){
 const both=room.seats.every(s=>s.ws?.readyState===1);
 if(!both)return;
 clearTimeout(room.expire);
 for(const s of room.seats)send(s.ws,{type:'linked'});
}
sockets.on('connection',(ws,req)=>{
 let room,seat,other;
 const fail=reason=>{send(ws,{type:'error',reason});ws.close();};
 const auth=setTimeout(()=>{if(!seat)ws.terminate();},8000);
 ws.alive=true;ws.on('pong',()=>{ws.alive=true;});ws.on('error',()=>ws.terminate());
 ws.on('message',data=>{
  let m;try{m=JSON.parse(data.toString());}catch{return fail('消息格式错误');}
  if(!m||typeof m.type!=='string')return;
  if(!seat){
   const host=m.type==='create';
   if(m.version!=='0.8.0')return fail('版本不同，请刷新页面');
   if(host){
    if(!local(req.socket.localAddress)||!local(req.socket.remoteAddress))return fail('请在房主电脑上创建房间');
    let code;do{code=String(randomInt(100000,1000000));}while(rooms.has(code));
    room={code,invite:randomBytes(18).toString('base64url'),seats:[0,1].map(()=>({token:randomBytes(20).toString('hex')}))};
    rooms.set(code,room);
   }else room=rooms.get(m.code);
   if(!room||req.invitedRoom&&room!==req.invitedRoom)return fail('房间不存在或已关闭');
   const i=host?0:m.type==='join'?1:room.seats.findIndex(s=>s.token===m.token);
   if(i<0||(!host&&m.type==='join'&&room.seats[i].claimed))return fail('房间已满或重连凭证无效');
   seat=room.seats[i];other=room.seats[1-i];
   const old=seat.ws;seat.ws=ws;seat.claimed=true;old?.terminate();
   send(ws,{type:'seat',host:i===0,code:room.code,token:seat.token,ips:i===0?addresses():[],invite:i===0?room.invite:undefined});
   link(room);return;
  }
  if(seat.ws!==ws||!rooms.has(room.code))return;
  if(m.type==='leave')return end(room,'队友已离开房间');
  if(m.type==='packet'&&other.ws?.readyState===1){
   if(other.ws.bufferedAmount>2097152)return other.ws.terminate();
   other.ws.send(data,{binary:false});
  }
 });
 ws.on('close',()=>{
  clearTimeout(auth);
  if(!seat||seat.ws!==ws||!rooms.has(room.code))return;
  seat.ws=null;send(other.ws,{type:'offline'});
  clearTimeout(room.expire);room.expire=setTimeout(()=>end(room,'重连超时'),30000);
 });
});
setInterval(()=>{for(const ws of sockets.clients){if(!ws.alive)ws.terminate();else{ws.alive=false;ws.ping();}}},5000).unref();
// Node uses a dual-stack socket where available and falls back to IPv4.
server.listen(port,()=>{
 port=server.address().port;
 console.log('奶蛙 v0.8.0 · 房主 http://127.0.0.1:'+port, addresses());
 if(process.send){
  process.send({port,ips:addresses()});
  process.on('disconnect',()=>{
   for(const r of rooms.values())end(r,'测试结束');
   for(const ws of sockets.clients)ws.terminate();
   sockets.close();server.close();
  });
 }
});
