import {fileURLToPath} from 'node:url';
import {startLanHost} from '../desktop/lan-host.mjs';
const verifying=process.send&&process.argv.includes('--verify');
const launcher=fileURLToPath(new URL('../output/local-launcher/Naiwa-Local.exe',import.meta.url));
const host=await startLanHost(verifying?0:5224,'http://127.0.0.1:5225',verifying?null:launcher);
console.log('奶蛙 v0.8.0 · 房主 http://127.0.0.1:'+host.port,host.ips);
if(verifying){
 process.send({port:host.port,ips:host.ips});
 process.on('disconnect',host.close);
}
