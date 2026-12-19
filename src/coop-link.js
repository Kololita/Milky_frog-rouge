// Reconnect the surviving game, never recreate the run from a seed mid-fight.
// Only durable commands are replayed. Poses and world samples supersede old ones.
export function openLink({code,invitation,recover,onState,onData,Socket=WebSocket,address}){
 let ws,seat,connected=false,closed=false,retry,until=0,seq=0,seen=0,last=0;
 const queue=new Map();
 function write(m){if(ws?.readyState===1)ws.send(JSON.stringify(m));}
 function send(data,volatile=false){
  if(closed)return;
  const m={type:'packet',data,ack:seen,epoch:seat?.epoch??0};
  if(!volatile){m.seq=++seq;queue.set(seq,m);}
  if(connected&&(!volatile||ws.bufferedAmount<32768))write(m);
 }
 function finish(reason){
  if(closed)return;
  closed=true;clearTimeout(retry);clearInterval(heartbeat);
  if(seat)write({type:'leave',epoch:seat.epoch});ws?.close();queue.clear();
  if(reason)onState('end',reason);
 }
 function connect(){
  ws=new Socket(address);
  ws.onopen=()=>{if(closed){ws.close();return;}write(seat?{type:'resume',code:seat.code,token:seat.token,version:'0.8.0'}:
    {type:recover?'recover':code?'join':'create',code,invitation,token:recover,version:'0.8.0'});};
  ws.onmessage=({data})=>{
   const m=JSON.parse(data);
   if(closed)return;
   if(m.type==='progress')onState('progress',m.step);
   if(seat&&(m.type==='recovered'||m.type==='seat'&&seat.epoch!==m.epoch)){
    connected=false;seat.epoch=m.epoch;seq=seen=0;queue.clear();
    onState('recovered');
   }
   if(m.type==='seat'){seat=m;onState('seat',seat);}
   if(m.type==='linked'){
    connected=true;last=performance.now();until=0;
    for(const p of queue.values())write(p);
    onState('linked');return;
   }
   if(m.type==='packet'){
    last=performance.now();
    for(const id of queue.keys()){if(id>m.ack)break;queue.delete(id);}
    if(m.seq){
     if(m.seq<=seen)return;
     if(m.seq!==seen+1){ws.close();return;}
     seen=m.seq;
    }
    if(m.data!=null)onData(m.data);
   }
   if(m.type==='offline'){connected=false;onState('offline');}
   if(m.type==='end'||m.type==='error')finish(m.reason);
  };
  ws.onclose=()=>{
   if(closed)return;
   connected=false;
   if(!seat)return finish('实时连接失败。请重新打开房主的完整邀请链接，并确认浏览器直连房主地址，未通过代理。');
   onState('offline');until||=performance.now()+115000;
   if(performance.now()>until)return finish('房间连接已中断');
   retry=setTimeout(connect,800);
  };
 }
 const heartbeat=setInterval(()=>{
  if(!connected)return;
  if(performance.now()-last>5500){ws.close();return;}
  send(null,true);
 },500);
 connect();
 return {send,close:()=>finish(),get connected(){return connected;}};
}
