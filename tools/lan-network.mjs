import {isIPv4} from 'node:net';
import {networkInterfaces} from 'node:os';

export const local=ip=>ip==='127.0.0.1';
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
