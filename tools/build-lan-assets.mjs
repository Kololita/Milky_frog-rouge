// Produce small HTTP variants for invited guests. The desktop game and the
// loopback host continue to read the original Vite files, including all GLBs.
import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

const dist=process.argv[2]??'dist',out=join(dist,'.lan');
const version='webp-94-v1';
const hash=data=>createHash('sha256').update(data).digest('hex');
const webp=data=>sharp(data).webp({quality:94,alphaQuality:100,smartSubsample:true,effort:3}).toBuffer();
const align=n=>(n+3)&~3;

// Repack embedded PNGs only. Preserve vertex/index data, joints, animations,
// material settings and the resolution of every texture.
async function compactModel(source){
 const jsonLength=source.readUInt32LE(12);
 const doc=JSON.parse(source.subarray(20,20+jsonLength));
 if(!doc.images?.length)return source;
 const bin=source.subarray(28+jsonLength);
 const images=new Map(doc.images.filter(i=>i.mimeType==='image/png').map(i=>[i.bufferView,i]));
 if(!images.size)return source;
 if(doc.buffers.length!==1||doc.buffers[0].uri)throw Error('Expected a single GLB buffer');
 const chunks=[];
 let size=0;
 for(const [index,view] of doc.bufferViews.entries()){
  const start=view.byteOffset??0;
  let bytes=bin.subarray(start,start+view.byteLength);
  const image=images.get(index);
  if(image&&bytes.length>=64000){
   const encoded=await webp(bytes);
   if(encoded.length<bytes.length){bytes=encoded;image.mimeType='image/webp';}
  }
  view.byteOffset=size;view.byteLength=bytes.length;
  chunks.push(bytes,Buffer.alloc(align(bytes.length)-bytes.length));size+=align(bytes.length);
 }
 doc.buffers[0].byteLength=size;
 const json=Buffer.from(JSON.stringify(doc));
 const header=Buffer.from(source.subarray(0,20));
 const bh=Buffer.alloc(8);bh.writeUInt32LE(size);bh.write('BIN',4);
 header.writeUInt32LE(28+align(json.length)+size,8);
 header.writeUInt32LE(align(json.length),12);
 return Buffer.concat([header,json,Buffer.alloc(align(json.length)-json.length,32),bh,...chunks]);
}

const manifest={};
// A second LAN launch should not transcode all the same textures again.
const cache=join('output','lan-assets',version);
await mkdir(cache,{recursive:true});
let cached=0;
let original=0,packed=0;
await mkdir(out,{recursive:true});
for(const rel of await readdir(dist,{recursive:true})){
 const key=rel.replaceAll('\\','/'),ext=extname(key);
 if(!['.glb','.png','.js','.css','.svg','.json'].includes(ext)||key.startsWith('.lan/'))continue;
 const path=join(dist,rel);
 if((await stat(path)).size<(ext==='.png'?90000:2048))continue;
 const data=await readFile(path),id=hash(data);
 const file=id+'.bin';
 const saved=join(cache,file);
 try{
  const meta=JSON.parse(await readFile(saved+'.json','utf8'));
  const previous=await readFile(saved);
  if(meta.digest===hash(previous)&&meta.entry.file===file){
   await writeFile(join(out,file),previous);
   manifest[key]=meta.entry;
   original+=data.length;packed+=previous.length;cached++;
   continue;
  }
 }catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}
 let payload=data,type,encoding;
 if(ext==='.png'){payload=await webp(data);type='image/webp';}
 else if(key.startsWith('models/enemies/'))payload=await compactModel(data);
 const decoded=payload.length;
 if(!type){
  const zipped=gzipSync(payload,{level:6});
  if(zipped.length<payload.length*.99){payload=zipped;encoding='gzip';}
 }
 if(payload.length>=data.length)continue;
 await writeFile(join(out,file),payload);
 manifest[key]={file,decoded,type,encoding,etag:'"'+version+'-'+id+'"'};
 await writeFile(saved,payload);
 await writeFile(saved+'.json',JSON.stringify({entry:manifest[key],digest:hash(payload)}));
 original+=data.length;packed+=payload.length;
}
await writeFile(join(out,'index.json'),JSON.stringify(manifest));
console.log('LAN variants',Object.keys(manifest).length,'files:',original,'->',packed,'bytes,',cached,'cache hits');
