import {createHmac} from 'node:crypto';
import {isIPv4,isIPv6} from 'node:net';
import {networkInterfaces} from 'node:os';

export const normalize=ip=>ip?.startsWith('::ffff:')&&isIPv4(ip.slice(7))?ip.slice(7):ip;
export const local=ip=>normalize(ip)==='127.0.0.1';
export const authority=ip=>isIPv6(ip)?new URL('http://['+ip+']/').hostname:ip;

// Only advertise routable unicast addresses. Link-local IPv6 needs a client-side zone ID.
export function lanIPv6(interfaces=networkInterfaces()){
 const result=[];
 for(const [name,items] of Object.entries(interfaces)){
  if(/vmware|vethernet|virtual|loopback|vmnet|wsl|tunnel|vpn|tailscale/i.test(name))continue;
  for(const item of items??[]){
   if(item.internal||!isIPv6(item.address)||!/^(?:[23][0-9a-f]{3}|f[cd][0-9a-f]{2}):/i.test(item.address))continue;
   result.push(authority(item.address));
   break;
  }
 }
 return result;
}
const bits=ip=>ip.split('.').reduce((n,v)=>(n<<8)|Number(v),0);
const privateIP=ip=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

// A directly connected campus network can assign globally routable addresses.
// Compare the peer with the actual receiving interface, never with all local routes.
export function lanNetworks(interfaces=networkInterfaces()){
 const nets=[];
 for(const [name,items] of Object.entries(interfaces)){
  for(const {family,address,internal,netmask} of items??[]){
   if(internal||family!=='IPv4'||!isIPv4(address)||!isIPv4(netmask))continue;
   if(/^(0\.|127\.|169\.254\.)/.test(address)||Number(address.split('.')[0])>=224)continue;
   const mask=bits(netmask),prefix=Math.clz32(~mask),privateRange=privateIP(address);
   if(!prefix||mask!==(-1<<(32-prefix))||prefix===32)continue;
   // Ignore overly broad public/VPN routes and point-to-point tunnel hosts.
   if(!privateRange&&prefix<16)continue;
   const priority=/vmware|vethernet|virtual|loopback|vmnet|wsl|tunnel|vpn|tailscale/i.test(name)?2:
    /wi-?fi|wlan|无线|ethernet|以太网/i.test(name)?0:1;
   nets.push({address,mask,network:bits(address)&mask,privateRange,priority});
  }
 }
 return nets.sort((a,b)=>a.priority-b.priority);
}

export function allowsPeer(socket,nets,hosting){
 const {remoteAddress:peer,localAddress:dest}=socket;
 if(local(dest))return local(peer);
 if(!isIPv4(peer)||local(peer))return false;
 const net=nets.find(n=>n.address===dest);
 if(!net||(!hosting&&!net.privateRange))return false;
 return (bits(peer)&net.mask)===net.network;
}

const session=(room,ip)=>createHmac('sha256',room.invite).update(ip).digest('hex');
export function requestAccess(req,url,{nets,v6,rooms,port}){
 const cookie='naiwa'+port;
 const dest=normalize(req.socket.localAddress),peer=normalize(req.socket.remoteAddress);
 if(req.headers.host!==authority(dest)+':'+port)return null;
 if(local(dest))return local(peer)?{local:true}:null;
 if(!nets.some(n=>n.address===dest)&&!v6.includes(authority(dest)))return null;
 // A campus may route two Wi-Fi clients through different prefixes. Authorize
 // just this invitation and its assets, never a larger IP range.
 if((url?.pathname==='/'||url?.pathname==='/coop')&&url.searchParams.has('invite')){
  const room=rooms.get(url.searchParams.get('room'));
  if(!room||room.invite!==url.searchParams.get('invite'))return {expired:true};
  return {room,first:true,key:cookie+'='+room.code+'.'+session(room,peer)};
 }
 const value=req.headers.cookie?.split(/;\s*/).find(pair=>pair.startsWith(cookie+'='));
 const auth=value?.slice(cookie.length+1).match(/^(\d{6})\.([0-9a-f]{64})$/);
 const room=auth&&rooms.get(auth[1]);
 if(room&&session(room,peer)===auth[2])return {room};
 return allowsPeer({localAddress:dest,remoteAddress:peer},nets,rooms.size>0)?{}:null;
}
