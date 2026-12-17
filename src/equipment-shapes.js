import {SHAPE_CATALOG,FIXED_SKILL_IDS,OLD_SHAPES} from './equipment-shape-data.js';
import {createBendState,hingeCandidates,addHinge,bendRows} from './equipment-bends.js';
/** Unit-square shapes shared by equipment type and rarity. Rotation never changes power. */
export function shapeCells(shape,rotation=0){
 let cells=shape.flatMap((row,y)=>[...row].flatMap((cell,x)=>(cell==='#'||cell==='*')?[[x,y]]:[]));
 for(let i=0;i<((rotation%4)+4)%4;i++)cells=cells.map(([x,y])=>[-y,x]);
 const minX=Math.min(...cells.map(c=>c[0])),minY=Math.min(...cells.map(c=>c[1]));
 return cells.map(([x,y])=>[x-minX,y-minY]);
}
export function shapeSize(cells){return {width:Math.max(...cells.map(c=>c[0]))+1,height:Math.max(...cells.map(c=>c[1]))+1};}
export const SHAPE_TYPE_LABELS={armor:'护甲',weapon:'武器',accessory:'护符',skill:'技能'};
export const equipmentShapeType=item=>({armor:'armor',gloves:'weapon',charm:'accessory',skill:'skill'})[item.slot];

export const SHAPES={},SHAPE_POOLS={};
const pools={};
for(const [rarity,entries] of Object.entries(SHAPE_CATALOG)){
 pools[rarity]=Object.entries(entries).map(([key,shape])=>{
  const id='compact-'+key;
  const size=shapeSize(shapeCells(shape));
  const hinges=['purple','gold'].includes(rarity)&&Math.max(size.width,size.height)>=4
   ?hingeCandidates(createBendState(shape)):[];
  return SHAPES[id]={id,rarity,shape,hinges};
 });
}
for(const type of Object.keys(SHAPE_TYPE_LABELS))
 SHAPE_POOLS[type]=Object.fromEntries(Object.entries(pools).map(([grade,list])=>[grade,list.map(s=>s.id)]));
export const FIXED_SKILL_SHAPES=Object.fromEntries(Object.entries(FIXED_SKILL_IDS).map(([key,id])=>[key,SHAPES['compact-'+id].shape]));
const forgeSquare={...SHAPES['compact-square'],id:'forge-square',rarity:'gold'};
export function shapePoolFor(item){
 if(item.passives?.emptyForge)return [forgeSquare];
 const fixed=FIXED_SKILL_IDS[item.id];
 return fixed?[SHAPES['compact-'+fixed]]:pools[item.rarity]??[];
}
export const defaultShapeFor=item=>shapePoolFor(item)[0]?.shape;
export function shapeForRoll(item,id){
 if(!item||typeof id!=='string'||!id)return;
 const pool=shapePoolFor(item);
 if(OLD_SHAPES.has(id))return pool[0];
 const [base,pivot,...extra]=id.split(':');
 if(item.passives?.emptyForge&&SHAPES[base]?.rarity==='gold')return forgeSquare;
 const entry=pool.find(s=>s.id===base);
 if(!entry||pivot===undefined)return entry;
 if(extra.length||!/^\d+$/.test(pivot)||!entry.hinges.includes(Number(pivot)))return;
 return {...entry,id,shape:bendRows(addHinge(createBendState(entry.shape),Number(pivot)))};
}
