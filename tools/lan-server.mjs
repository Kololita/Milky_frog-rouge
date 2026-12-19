import {startLanHost} from '../desktop/lan-host.mjs';
const verifying=process.send&&process.argv.includes('--verify');
const host=await startLanHost(verifying?0:5219,'http://127.0.0.1:5220');
console.log('奶蛙 v0.8.0 · 房主 http://127.0.0.1:'+host.port,host.ips);
if(verifying){
 process.send({port:host.port,ips:host.ips});
 process.on('disconnect',host.close);
}
