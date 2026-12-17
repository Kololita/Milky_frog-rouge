import fs from 'node:fs/promises';
import {FIXED_SKILL_IDS} from '../src/equipment-shape-data.js';
const raw=(await fs.readFile(new URL('../docs/equipment/占地形状池.md',import.meta.url),'utf8')).replaceAll('\r','');
const catalog={},seen=new Set();
for(const [grade,min,max] of [['white',1,1],['green',2,2],['blue',3,3],['purple',4,5],['gold',6,7]]){
 const section=raw.split('## '+grade+'\n')[1].split(/^## /m)[0];
 const pool=catalog[grade]={};
 for(const [,id,body] of section.matchAll(/^### ([\w-]+)\n+`{3}\n([.#\n]+)`{3}/gm)){
  const rows=body.trim().split('\n'),n=body.split('#').length-1;
  if(seen.has(id)||n<min||n>max||rows.some(row=>row.length!==rows[0].length))throw Error(id);
  seen.add(id);pool[id]=rows;
 }
 if(!Object.keys(pool).length)throw Error(grade);
}
for(const [skill,id] of Object.entries(FIXED_SKILL_IDS))if(!catalog[skill==='shield'?'purple':'blue'][id])throw Error(skill);
const file=new URL('../src/equipment-shape-data.js',import.meta.url);
const suffix=(await fs.readFile(file,'utf8')).split('export const FIXED_SKILL_IDS=')[1];
await fs.writeFile(file,'export const SHAPE_CATALOG='+JSON.stringify(catalog,null,2)+';\nexport const FIXED_SKILL_IDS='+suffix);
