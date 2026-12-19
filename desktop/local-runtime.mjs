import {getAsset,getRawAsset} from 'node:sea';
import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {startLanHost} from './lan-host.mjs';

const url='http://127.0.0.1:5226/';
const files=JSON.parse(getAsset('metadata','utf8'));
function gameFile(key){
 if(!Object.hasOwn(files,key))return null;
 return {...files[key],bytes:Buffer.from(getRawAsset('game/'+key))};
}
const verify=process.argv.includes('--verify');
if(process.argv.includes('--licenses')){
 for(const name of ['node','ws','three'])console.log(getAsset('license/'+name,'utf8'));
}else startLanHost(5226,url.slice(0,-1),null,gameFile).then(host=>{
 if(verify){
  console.log('READY '+url);
  process.stdin.once('end',host.close);process.stdin.resume();
  return;
 }
 process.title='奶蛙 · 本地版';
 console.log('\n  奶蛙  /  v0.8.0\n\n  游戏已启动  '+url+
  '\n  请保留此窗口。关闭窗口将停止本地游戏和联机。\n\n  进入「双人远征」粘贴直连邀请码或邀请链接，或自己创建房间。\n');
 execFile(join(process.env.SystemRoot,'explorer.exe'),[url],()=>{});
 process.once('SIGINT',host.close);
}).catch(error=>{
 console.error(error.code==='EADDRINUSE'?'5226 端口已被占用。如果游戏已启动，请打开 '+url:'启动失败 '+error.message);
 process.exitCode=1;
 if(!verify){console.log('按回车退出');process.stdin.once('data',()=>process.stdin.pause());}
});
