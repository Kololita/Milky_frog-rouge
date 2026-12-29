// Serve only the compiled game. Do not expose the Vite server, source or saves.
import {createServer} from 'node:http';
import {createReadStream,statSync,readFileSync,existsSync} from 'node:fs';
import {extname,resolve,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {local,lanNetworks,lanIPv6,requestAccess} from './lan-network.mjs';
import {gunzipSync} from 'node:zlib';
import {createHash,randomBytes,randomInt} from 'node:crypto';
import {createDiscovery} from './lan-discovery.mjs';
import {WebSocketServer} from 'ws';
export async function startLanHost(port,localOrigin,launcher=null,embedded=null,reserved=new Map()){
const root=embedded?'':fileURLToPath(new URL('../dist/',import.meta.url));
// Vite embeds content hashes for the game's JS/CSS in index.html.
const index=embedded?embedded('index.html').bytes:existsSync(resolve(root,'index.html'))?readFileSync(resolve(root,'index.html')):null;
const build=index?createHash('sha256').update(index).digest('hex'):null;
const landing=launcher?readFileSync(new URL('./local-page.html',import.meta.url),'utf8'):null;
const manifest=resolve(root,'.lan/index.json');
const variants=!embedded&&existsSync(manifest)?JSON.parse(readFileSync(manifest,'utf8')):{};
let nets=lanNetworks(),v6=lanIPv6(),updated=Date.now();
function networks(refresh=false){
 if(refresh||Date.now()-updated>=2000){nets=lanNetworks();v6=lanIPv6();updated=Date.now();}
 return nets;
}
const addresses=()=>[...networks(true).map(n=>n.address),...v6];
const rooms=new Map();
function reserve(room){
 // Dormant invitations grant no HTTP or socket access until explicitly reopened.
 const record={token:room.seats[0].token,invite:room.invite};
 reserved.set(room.code,record);
 setTimeout(()=>{if(reserved.get(room.code)===record)reserved.delete(room.code);},600000).unref();
}
let discovery;
// Invited tabs can still lazy-load music and images while playing solo.
// This grant never opens a room, page, game script or socket.
const media=new Map();
const mediaKey=(req,cookie)=>req.headers.host+'|'+req.socket.remoteAddress+'|'+cookie;
function access(req,url){
 return requestAccess(req,url,{nets:networks(),v6,rooms,port});
}
function progress(room,step){
 if(room&&!room.seats[1].claimed&&room.progress!==step){
  room.progress=step;send(room.seats[0].ws,{type:'progress',step});
 }
}
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.gz':'application/gzip','.ogg':'audio/ogg','.svg':'image/svg+xml','.json':'application/json','.gif':'image/gif'};
const server=createServer((req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method))throw Error();
  const url=new URL(req.url,'http://localhost'),path=decodeURIComponent(url.pathname);
  let grant=access(req,url);
  if(!grant&&/^\/(audio|images|textures)\/[\w./-]+$/.test(path)&&!path.includes('..')&&/\.(ogg|json|webp|jpg|png|gif|svg)$/i.test(path)){
   const cookie=req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith('naiwa'+port+'='));
   if(cookie&&media.get(mediaKey(req,cookie))>Date.now())grant={};
  }
  if(!grant)throw Error();
  res.setHeader('Referrer-Policy','no-referrer');
  if(grant.expired){
   res.writeHead(410,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
   return res.end('邀请已过期或链接不完整。请让房主重新复制当前房间的完整链接。');
  }
  if(grant.first){
   for(const [key,until] of media)if(until<Date.now())media.delete(key);
   if(media.size>=128)media.delete(media.keys().next().value);
   media.set(mediaKey(req,grant.key),Date.now()+12*60*60*1000);
   res.setHeader('Set-Cookie',grant.key+'; HttpOnly; Path=/; SameSite=Lax');
   if(req.method==='GET')progress(grant.room,'page');
  }
  // Only the distribution host offers a launcher. No directory listing,
  // arbitrary path parameters, source checkout, or personal saves.
  if(launcher&&existsSync(launcher)){
   const size=statSync(launcher).size;
   if(path==='/local' || (path==='/'&&!grant.local&&url.searchParams.get('play')!=='1')){
    const html=landing.replaceAll('%SIZE%',(size/1048576).toFixed(1));
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
     'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
    return res.end(req.method==='HEAD'?undefined:html);
   }
   if(path==='/Naiwa-Local.exe'){
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':size,
     'Content-Disposition':'attachment; filename="Naiwa-Local.exe"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
    if(req.method==='HEAD')return res.end();
    const file=createReadStream(launcher);res.once('close',()=>file.destroy());
    file.on('error',()=>res.destroy()).pipe(res);return;
   }
  }
  if(path==='/invite-ready'&&grant.room){
   progress(grant.room,'ready');
   return res.writeHead(204,{'Cache-Control':'no-store'}).end();
  }
  if(embedded){
   const key=path==='/'?'index.html':path.slice(1),type=types[extname(key)];
   const item=type&&embedded(key);
   if(!item)throw Error();
   if(grant.room&&type==='text/javascript'&&grant.room.progress==='page')progress(grant.room,'loading');
   let bytes=item.bytes;
   if(item.encoding){
    res.setHeader('Vary','Accept-Encoding');
    if(/\bgzip\b/i.test(req.headers['accept-encoding']??''))res.setHeader('Content-Encoding',item.encoding);
    else bytes=gunzipSync(bytes);
   }
   res.writeHead(200,{'Cache-Control':'private, no-cache','Content-Type':item.type??type,
    'Content-Length':bytes.length,'X-File-Size':item.decoded??bytes.length,'X-Content-Type-Options':'nosniff'});
   return res.end(req.method==='HEAD'?undefined:bytes);
  }
  const file=resolve(root,path==='/'?'index.html':path.slice(1)),type=types[extname(file)];
  const key=relative(root,file).split(sep).join('/');
  if(!file.startsWith(root)||!type||key.startsWith('.lan/')||!statSync(file).isFile())throw Error();
  if(grant.room&&type==='text/javascript'&&grant.room.progress==='page')progress(grant.room,'loading');
  // The original files stay local. Only serve a smaller variant after checking
  // the invitation, including on a cache revalidation.
  const candidate=!grant.local&&variants[key];
  const variant=candidate&&(!candidate.encoding||/\bgzip\b/i.test(req.headers['accept-encoding']??''))?candidate:null;
  const source=variant?resolve(root,'.lan',variant.file):file;
  const stat=statSync(source);
  const tag=variant?.etag??('W/"'+stat.size+'-'+stat.mtimeMs+'"');
  if(candidate?.encoding)res.setHeader('Vary','Accept-Encoding');
  if(type.startsWith('text/html'))res.setHeader('Cache-Control','no-store');
  else{
   res.setHeader('Cache-Control','private, no-cache');
   res.setHeader('ETag',tag);
   if(req.headers['if-none-match']===tag){res.writeHead(304);res.end();return;}
  }
  if(variant?.encoding)res.setHeader('Content-Encoding',variant.encoding);
  res.writeHead(200,{'Content-Type':variant?.type??type,'Content-Length':stat.size,
   'X-File-Size':variant?.decoded??stat.size,'X-Content-Type-Options':'nosniff'});
  if(req.method==='HEAD'){res.end();return;}
  const input=createReadStream(source);
  res.once('close',()=>input.destroy());
  input.on('error',()=>res.destroy()).pipe(res);
 }catch{res.writeHead(404).end();}
});
// Bind before attaching ws, which otherwise re-emits EADDRINUSE as an unhandled error.
// Node uses a dual-stack socket where available and falls back to IPv4.
await new Promise((resolve,reject)=>{
 server.once('error',reject);
 server.listen(port,resolve);
});
const sockets=new WebSocketServer({server,path:'/coop',maxPayload:128*1024,verifyClient:({req,origin})=>{
 const ip=req.socket.remoteAddress,host=req.headers.host;
 const grant=access(req,new URL(req.url,'http://localhost'));
 req.invitedRoom=grant?.room;
 return !!grant&&!grant.expired&&
  (origin==='http://'+host||local(ip)&&origin===localOrigin);
}});
const send=(ws,msg)=>{if(ws?.readyState===1)ws.send(JSON.stringify(msg));};
function end(room,reason){
 if(rooms.get(room.code)!==room)return;
 reserve(room);rooms.delete(room.code);discovery.update();clearTimeout(room.expire);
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
 ws.on('message',function direct(data){
  let m;try{m=JSON.parse(data.toString());}catch{return fail('消息格式错误');}
  if(!m||typeof m.type!=='string')return;
  if(!seat){
   const recover=m.type==='recover',host=m.type==='create'||recover;
   if(m.version!=='0.8.1')return fail('版本不同，请刷新页面');
   if(host){
    if(!local(req.socket.localAddress)||!local(req.socket.remoteAddress))return fail('请在房主电脑上创建房间');
    let code=m.code,invite,guest,epoch=0;
    if(recover){
     const current=rooms.get(code),prior=reserved.get(code);
     if(typeof m.token!=='string'||m.token!==(current?.seats[0].token??prior?.token))return fail('原房间已过期，请重新建房。');
     if(current?.seats[0].ws?.readyState===1)return fail('原房间仍在另一个窗口中，请先返回原窗口。');
     invite=current?.invite??prior.invite;
     reserved.delete(code);
     if(current){
      clearTimeout(current.expire);
      epoch=current.epoch+1;
      // Keep the guest's connection. A fresh host page cannot replay an
      // in-memory fight, so both return to the lobby and compare checkpoints.
      if(current.seats[1].ws?.readyState===1)guest=current.seats[1];
     }
    }else{
     do{code=String(randomInt(100000,1000000));}while(rooms.has(code)||reserved.has(code));
    }
    const fresh=()=>({token:randomBytes(20).toString('hex')});
    room={code,invite:invite??randomBytes(18).toString('base64url'),epoch,seats:[fresh(),guest??fresh()]};
    if(guest){
     guest.attach(room);
     send(guest.ws,{type:'recovered',epoch});
    }
    rooms.set(code,room);discovery.update();
   }else room=rooms.get(m.code);
   if((!room||m.invitation)&&local(req.socket.localAddress)&&local(req.socket.remoteAddress)&&
      (m.type==='join'||m.type==='resume')&&typeof m.code==='string'&&/^\d{6}$/.test(m.code)){
    ws.off('message',direct);clearTimeout(auth);
    discovery.join(ws,{...m,build},fail).catch(()=>fail('房间查找失败，请尝试邀请链接。'));
    return;
   }
   if(!room||req.invitedRoom&&room!==req.invitedRoom)return fail('房间不存在或已关闭');
   if(!host&&build&&m.build&&m.build!==build)return fail('双方游戏代码版本不同，请从房主的邀请页重新下载本地版。');
   const i=host?0:m.type==='join'?1:m.type==='resume'?room.seats.findIndex(s=>s.token===m.token):-1;
   if(i===0&&!host&&(!local(req.socket.localAddress)||!local(req.socket.remoteAddress)))return fail('请在房主电脑上恢复房间');
   if(i<0||(!host&&m.type==='join'&&room.seats[i].claimed))return fail('房间已满或重连凭证无效');
   seat=room.seats[i];
   seat.attach=next=>{room=next;other=room.seats[1-i];};
   seat.attach(room);
   const old=seat.ws;seat.ws=ws;seat.claimed=true;old?.terminate();
   send(ws,{type:'seat',epoch:room.epoch,host:i===0,code:room.code,token:seat.token,ips:i===0?addresses():[],invite:i===0?room.invite:undefined});
   link(room);return;
  }
  if(seat.ws!==ws||rooms.get(room.code)!==room||(m.epoch??0)!==room.epoch)return;
  if(m.type==='leave')return end(room,'队友已离开房间');
  if(m.type==='packet'&&other.ws?.readyState===1){
   // Drop stale, replaceable samples before they can queue behind a slow Wi-Fi client.
   // Commands, parries, event messages and final snapshots always have a sequence.
   if(!m.seq&&other.ws.bufferedAmount>32768)return;
   if(other.ws.bufferedAmount>2097152)return other.ws.terminate();
   other.ws.send(data,{binary:false});
  }
 });
 ws.on('close',()=>{
  clearTimeout(auth);
  if(!seat||seat.ws!==ws||rooms.get(room.code)!==room)return;
  seat.ws=null;send(other.ws,{type:'offline'});
  clearTimeout(room.expire);room.expire=setTimeout(()=>end(room,'重连超时'),120000);
 });
});
const heartbeat=setInterval(()=>{for(const ws of sockets.clients){if(!ws.alive)ws.terminate();else{ws.alive=false;ws.ping();}}},5000).unref();
port=server.address().port;
discovery=createDiscovery(rooms,networks,port);
return {port,ips:addresses(),close(){
 clearInterval(heartbeat);
 for(const r of rooms.values())end(r,'房间已关闭');
 for(const ws of sockets.clients)ws.terminate();
 discovery.close();sockets.close();server.close();server.closeAllConnections();
}};
}
