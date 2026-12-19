// A direct invite carries the host address and the room's existing capability.
// Validate it again in the local service. Never resolve DNS or follow redirects.
export function encodeInvite(link){
 return 'NW1-'+btoa(link).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function parseInvite(input){
 if(typeof input!=='string'||input.length>512)return null;
 try{
  const raw=input.startsWith('NW1-')?atob(input.slice(4).replaceAll('-','+').replaceAll('_','/')):input;
  const url=new URL(raw);
  if(url.protocol!=='http:'||url.username||url.password||url.pathname!=='/'||url.hash||
    !['5224','5226','5227'].includes(url.port))return null;
  const ip=url.hostname;
  if(ip.startsWith('[')){
   if(!/^\[(?:[23][a-f0-9]{3}|f[cd][0-9a-f]{2}):/.test(ip))return null;
  }else if(!/^\d+\.\d+\.\d+\.\d+$/.test(ip)||/^(?:0|127|169\.254)\./.test(ip)||Number(ip.split('.')[0])>=224)return null;
  const invite=url.searchParams.get('invite'),code=url.searchParams.get('room');
  if(!/^[\w-]{24}$/.test(invite)||!/^\d{6}$/.test(code))return null;
  return {target:url.host,invite,code};
 }catch{return null;}
}
