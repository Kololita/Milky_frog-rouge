// A portable Windows game made from the exact same Vite build as the host.
// No unpack step, local code updates or service installation on the other PC.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,statSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

if(process.platform!=='win32'||process.arch!=='x64'){
 console.log('Windows x64 launcher unavailable on this platform. Web play only.');
 process.exit(0);
}
const out=resolve('output/local-launcher'),sdk=resolve('output/launcher-sdk');
for(const folder of [out,sdk])mkdirSync(folder,{recursive:true});
const compiler=resolve(sdk,'node_modules/node-win-x64/bin/node.exe');
const version=JSON.parse(readFileSync('tools/launcher-sdk/package.json')).dependencies['node-win-x64'];
if(!existsSync(compiler)||execFileSync(compiler,['-v'],{encoding:'utf8'}).trim()!=='v'+version){
 for(const key of ['package.json','package-lock.json'])copyFileSync('tools/launcher-sdk/'+key,resolve(sdk,key));
 execFileSync(process.execPath,[process.env.npm_execpath,'ci','--prefix',sdk,'--ignore-scripts','--no-fund','--no-audit'],{stdio:'inherit'});
}
const license=resolve(sdk,'LICENSE');
if(!existsSync(license)){
 const res=await fetch('https://raw.githubusercontent.com/nodejs/node/v'+version+'/LICENSE');
 if(!res.ok)throw Error('Node license '+res.status);
 writeFileSync(license,Buffer.from(await res.arrayBuffer()));
}
if(createHash('sha256').update(readFileSync(license)).digest('hex')!=='1566d3e45ef9276ddbf693d9eb7e4fa60d25261c13f9feebb800158294d88cc8')throw Error('Unexpected Node license');
const main=resolve(out,'launcher.cjs');
await build({entryPoints:['desktop/local-runtime.mjs'],outfile:main,bundle:true,platform:'node',format:'cjs',target:'node26',
 define:{'import.meta.url':'"file:///embedded/"','process.env.WS_NO_BUFFER_UTIL':'"1"','process.env.WS_NO_UTF_8_VALIDATE':'"1"'}});
const metadata={},assets={'license/node':license,'license/three':resolve('node_modules/three/LICENSE'),'license/ws':resolve('node_modules/ws/LICENSE')};
const variants=JSON.parse(readFileSync('dist/.lan/index.json'));
for(const rel of readdirSync('dist',{recursive:true})){
 const key=rel.replaceAll('\\','/');
 if(key.startsWith('.')||key.includes('/.')||!statSync(resolve('dist',rel)).isFile())continue;
 const v=variants[key];
 assets['game/'+key]=v?resolve('dist/.lan',v.file):resolve('dist',rel);
 metadata[key]={type:v?.type,encoding:v?.encoding,decoded:v?.decoded};
}
if(!metadata['index.html'])throw Error('Run npm run build first');
assets.metadata=resolve(out,'metadata.json');
writeFileSync(assets.metadata,JSON.stringify(metadata));
const config=resolve(out,'sea.json'),output=resolve(out,'build.exe');
writeFileSync(config,JSON.stringify({main,output,assets,disableExperimentalSEAWarning:true,execArgvExtension:'none',useCodeCache:false,useSnapshot:false}));
execFileSync(compiler,['--build-sea',config],{stdio:'inherit'});
const final=resolve(out,'Naiwa-Local.exe');
renameSync(output,final);
console.log(final,Object.keys(metadata).length,'files,',statSync(final).size,'bytes');
