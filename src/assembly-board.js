import {replayBends,turnBend,bendRows,addHinge,removeShapeCell,rotatedStateCells} from './equipment-bends.js';
import {EQUIPMENT,STARTING_LOADOUT,equipmentDefinition} from './equipment-catalog.js';
import {resolveEquipment,validEquipmentRoll,nextEquipmentUpgrade,previewEquipmentReforge} from './equipment-rolls.js';
import {shapeCells,shapeSize} from './equipment-shapes.js';

export const BOARD_SIZE=6;
export const ASSEMBLY_ATTRIBUTES=Object.freeze({
 health:'最大生命 +1 / 格',
 resistance:'物理抗性 +0.5%，全元素抗性 +0.75% / 格',
 attack:'伤害 +0.25 / 格',
 pose:'绷住上限 +1 / 格',
 regen:'绷住恢复 +0.25/s / 格',
});
export const ASSEMBLY_BOARD_REVISION=8;
/** Each ultimate supplies explicit masks; future workbenches may be asymmetric or have holes. */
export const ASSEMBLY_BOARDS=new Map();
export function assemblyBoardOffset(current,next){
 return {x:(next[0].length-current[0].length)/2,y:(next.length-current.length)/2};
}
export function registerAssemblyBoard(id,definition){
 if(!definition.levels?.length||definition.levels.some(mask=>!mask[0]?.length||mask.some(row=>row.length!==mask[0].length||/[^.#]/.test(row))))throw new Error('装配台掩码必须是矩形');
 for(let level=1;level<definition.levels.length;level++){
  const current=definition.levels[level-1],next=definition.levels[level],offset=assemblyBoardOffset(current,next);
  if(![offset.x,offset.y].every(value=>Number.isInteger(value)&&value>=0))throw new Error('底板只能以中心为基准扩大');
  for(let y=0;y<current.length;y++)for(let x=0;x<current[y].length;x++){
   if(current[y][x]==='#'&&next[y+offset.y][x+offset.x]!=='#')throw new Error('升级不能关闭已有开放格');
  }
 }
 ASSEMBLY_BOARDS.set(id,{...definition,levels:definition.levels.map(mask=>[...mask])});
}
// A digit marks the upgrade level that first opens the cell.
const boardLayouts={
 metal:['.33333', '.00001', '.00001', '.00001', '.00001', '.22222'],
 rage:['....0..', '..100..', '.0000..', '.10000.', '3200023', '321003.', '.3221..'],
 wood:['..21...', '.3000..', '300000.', '200000.', '.2101..', '..202..', '.31033.'],
 water:['...0...', '..101..', '.20001.', '200000.', '320002.', '.30003.', '.3123..'],
 earth:['...3...', '..313..', '.21002.', '.10001.', '3000003', '2000002', '..20...'],
 fistwind:['..3220.', '.32003.', '310002.', '.00000.', '.0001..', '..011..', '.203...'],
 rain:['..000..', '.10001.', '2000002', '2100013', '3.0.0.3', '3.2.2.3', '.......'],
 thunder:['..000..', '.10001.', '2000002', '.20002.', '.3101..', '.303...', '.323...'],
 electric:['...213.', '..3000.', '.1000..', '2000002', '.20002.', '3101...', '303....'],
};
for(const [id,layout] of Object.entries(boardLayouts)){
 const levels=Array.from({length:4},(_,level)=>layout.map(row=>
  row.replace(/\d/g,cell=>Number(cell)<=level?'#':'.')));
 registerAssemblyBoard(id,{levels});
}
const weatherBoardIds=new Set(['rain','thunder','electric']);
const itemById=equipmentDefinition;
const copy=value=>JSON.parse(JSON.stringify(value));
export class AssemblyLoadout{
 constructor(raw={},owned=null){
  raw=raw&&typeof raw==='object'?raw:{};this.owned=owned;this.sealed=copy(raw.sealed??{});this.ultimate=STARTING_LOADOUT.ultimate;this.boards={};this.rolls={};this.bends={};this.upgrades=copy(raw.upgrades??{});
  for(const [id,roll]of Object.entries(raw.rolls??{}))if(this.has(id)&&validEquipmentRoll(itemById(id),roll))this.rolls[id]=(id==='relic-lantern'||itemById(id).passives?.emptyForge)?{...copy(roll),shapeId:resolveEquipment(id,roll).shapeId}:copy(roll);
  for(const [id,history]of Object.entries(raw.bends??{})){try{if((raw.boardRevision??0)>=8&&this.has(id)&&itemById(id)&&!(itemById(id).passives?.emptyForge&&raw.rolls?.[id]?.shapeId!=='forge-square')&&!(id==='relic-lantern'&&raw.rolls?.[id]?.shapeId!==this.rolls[id]?.shapeId)&&(!raw.rolls?.[id]||validEquipmentRoll(itemById(id),raw.rolls[id]))){replayBends(resolveEquipment(id,this.rolls[id]).shape,history);this.bends[id]=[...history];}}catch{}}
  if(itemById(raw.ultimate)?.slot==='ultimate'&&ASSEMBLY_BOARDS.has(raw.ultimate)&&this.has(raw.ultimate))this.ultimate=raw.ultimate;
  for(const [id,value]of Object.entries(raw.boards??{})){
   if(!ASSEMBLY_BOARDS.has(id)||!value||typeof value!=='object')continue;
   const oldLevel=Math.max(0,Math.floor(Number(value.level)||0));
   const legacy=!raw.boardRevision&&['rage','fistwind'].includes(id)&&oldLevel>0;
   const level=Math.min(ASSEMBLY_BOARDS.get(id).levels.length-1,oldLevel+(legacy?1:0));
   const revision=raw.boardRevision??0;
   const legacyElemental=id!=='rage'&&id!=='fistwind'&&Object.hasOwn(boardLayouts,id)&&revision<(weatherBoardIds.has(id)?4:3);
   const centeredOffset=legacyElemental?1:0;
   const fireMoved=id==='rage'&&revision<6;
   const changedMask=revision<ASSEMBLY_BOARD_REVISION;
   const board=this.boards[id]={level,attribute:Object.hasOwn(ASSEMBLY_ATTRIBUTES,value.attribute)?value.attribute:'health',placements:[]},relocate=[];
   for(const p of (Array.isArray(value.placements)?value.placements:[])){
    if(!p||board.placements.some(existing=>existing.id===p.id))continue;
    const x=p.x+centeredOffset+(fireMoved?1:0),y=p.y+centeredOffset+(fireMoved?2:0);
    if(this.check(p.id,x,y,p.rotation??0,id).ok){
     board.placements.push({id:p.id,x,y,rotation:((p.rotation??0)%4+4)%4});
    }else if(changedMask||p.id==='relic-lantern'||itemById(p.id)?.passives?.emptyForge)relocate.push(p.id);
   }
   for(const item of new Set(relocate)){
    if(board.placements.some(p=>p.id===item)||!this.item(item)?.shape||!this.has(item))continue;
    const fit=this.firstFit(item,id);
    if(fit)board.placements.push({id:item,...fit});
   }
  }
  this.board();
 }
 hingeState(id){const item=resolveEquipment(id,this.rolls[id]);return item?.shape?replayBends(item.shape,this.bends[id]??[]):null;}
 item(id){const item=resolveEquipment(id,this.rolls[id],this.upgrades[id]);if(item?.shape){const state=this.hingeState(id);item.shape=bendRows(state);item.bendPivots=state.pivots.map(p=>{const c=state.cells.find(c=>c.id===p.id);return [c.x,c.y];});}return item;}
 modifyShape(id,hinge,trim){
  const old=this.bends[id]??[],state=this.hingeState(id);
  if(!this.has(id)||!state||old.length>254||!addHinge(state,hinge))return false;
  this.bends[id]=[...old,{add:hinge}];
  if(this.trimCell(id,trim))return true;
  this.bends[id]=old;return false;
 }
 reforgePreview(id,random){
  if(!this.has(id))return null;
  return previewEquipmentReforge(id,this.rolls[id],this.upgrades[id],random);
 }
 applyReforge(id,draft){
  const reforge=draft?.roll?.reforge;
  if(!this.has(id)||!reforge||reforge.rarity!==this.item(id)?.rarity)return false;
  const roll={...this.rolls[id],reforge};
  if(!validEquipmentRoll(itemById(id),roll))return false;
  this.rolls[id]=copy(roll);
  if(this.upgrades[id])this.upgrades[id]={...this.upgrades[id],passives:{}};
  return true;
 }
 upgradeItem(id){if(!this.has(id))return false;const next=nextEquipmentUpgrade(id,this.rolls[id],this.upgrades[id]);if(!next)return false;this.upgrades[id]=next;return true;}
 upgradePreview(id){const next=nextEquipmentUpgrade(id,this.rolls[id],this.upgrades[id]);return next?resolveEquipment(id,this.rolls[id],next):null;}
 trimCell(id,cell){if(!this.has(id))return false;const old=this.hingeState(id);if(!old)return false;const next=removeShapeCell(old,cell);if(!next)return false;for(const b of Object.values(this.boards))for(const p of b.placements)if(p.id===id){const before=rotatedStateCells(old,p.rotation),after=rotatedStateCells(next,p.rotation),ref=after[0],previous=before.find(c=>c.id===ref.id);p.x+=previous.x-ref.x;p.y+=previous.y-ref.y;}this.bends[id]=[...(this.bends[id]??[]),{remove:cell}];return true;}
 addHinges(changes){const backup=copy(this.bends);let total=0;try{for(const [id,ids]of Object.entries(changes)){if(!this.has(id)||!Array.isArray(ids))throw Error();for(const cell of ids){if(++total>1||!addHinge(this.hingeState(id),cell))throw Error();this.bends[id]=[...(this.bends[id]??[]),{add:cell}];}}return true;}catch{this.bends=backup;return false;}}

 bend(id,index){if(!this.has(id)||this.placements.some(p=>p.id===id))return false;const item=resolveEquipment(id,this.rolls[id]);if(!item?.shape||(this.bends[id]?.length??0)>=256)return false;const state=replayBends(item.shape,this.bends[id]??[]);if(!turnBend(state,index))return false;this.bends[id]=[...(this.bends[id]??[]),index];return true;}
 flip(id,rotation=0){if(!this.item(id)?.shape||!this.has(id)||this.placements.some(p=>p.id===id)||(this.bends[id]?.length??0)>=256)return false;this.bends[id]=[...(this.bends[id]??[]),{mirror:rotation%2?'y':'x'}];return true;}
 debugGrant(id,roll){if(!itemById(id))return false;if(itemById(id).slot!=='ultimate'&&!validEquipmentRoll(itemById(id),roll))return false;this.owned?.add(id);if(roll)this.rolls[id]={...roll};delete this.bends[id];for(const [ultimate,b]of Object.entries(this.boards))b.placements=b.placements.filter(p=>p.id!==id||this.check(p.id,p.x,p.y,p.rotation,ultimate).ok);return true;}

 grant(id,roll,upgrade){
  const item=itemById(id);
  if(!item||this.owned?.has(id))return false;
  this.owned?.add(id);
  if(validEquipmentRoll(item,roll)&&!this.rolls[id])this.rolls[id]=copy(roll);
  if(upgrade)this.upgrades[id]=copy(upgrade);
  return true;
 }
 has(id){return !this.owned||this.owned.has(id);}
 board(id=this.ultimate){if(!this.boards[id])this.boards[id]={level:0,attribute:'health',placements:[]};return this.boards[id];}
 mask(id=this.ultimate,level=this.board(id).level){
  const base=ASSEMBLY_BOARDS.get(id)?.levels[level]??Array(6).fill('......'),sealed=this.sealed[id];
  if(!sealed)return base;
  return base.map((row,y)=>[...row].map((c,x)=>sealed.includes(y*row.length+x)?'.':c).join(''));
 }
 signContract(random){
  if(this.sealed[this.ultimate])return false;
  const cells=[...this.mask().join('')].flatMap((c,i)=>c==='#'?[i]:[]);
  if(cells.length<3)return false;
  this.sealed[this.ultimate]=Array.from({length:3},()=>cells.splice(Math.floor(random()*cells.length),1)[0]);
  return true;
 }
 name(id=this.ultimate){const item=itemById(id),level=this.board(id).level;return (item?.name??id)+(level?`+${level}`:'');}
 selectUltimate(id){if(itemById(id)?.slot!=='ultimate'||!ASSEMBLY_BOARDS.has(id)||!this.has(id))return false;this.ultimate=id;this.board();return true;}
 check(id,x,y,rotation=0,ultimate=this.ultimate){
  const item=this.item(id);if(!item?.shape||item.slot==='ultimate'||!this.has(id))return {ok:false,reason:'未拥有这件装备'};
  if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isInteger(rotation))return {ok:false,reason:'请选择棋盘格'};
  const board=this.board(ultimate),mask=this.mask(ultimate),others=board.placements.filter(p=>p.id!==id);
  if(item.slot==='skill'&&others.some(p=>itemById(p.id)?.slot==='skill'))return {ok:false,reason:'装配台最多安装一个技能'};
  const occupied=new Set(others.flatMap(p=>shapeCells(this.item(p.id).shape,p.rotation).map(([dx,dy])=>`${p.x+dx},${p.y+dy}`)));
  const cells=shapeCells(item.shape,rotation).map(([dx,dy])=>[x+dx,y+dy]);
  if(cells.some(([cx,cy])=>cx<0||cy<0||cx>=mask[0].length||cy>=mask.length||!this.sealed[ultimate]&&mask[cy][cx]!=='#'))return {ok:false,reason:'装备只能放入绿色开放格'};
  if(cells.some(([cx,cy])=>occupied.has(`${cx},${cy}`)))return {ok:false,reason:'装备不能重叠'};
  const green=cells.filter(([cx,cy])=>mask[cy][cx]==='#').length;
  return {ok:true,cells,green,scale:Math.sqrt(green/cells.length)};
 }
 place(id,x,y,rotation=0){const result=this.check(id,x,y,rotation);if(!result.ok)return result;const b=this.board();b.placements=b.placements.filter(p=>p.id!==id);b.placements.push({id,x,y,rotation:((rotation%4)+4)%4});return result;}
 remove(id){const b=this.board(),before=b.placements.length;b.placements=b.placements.filter(p=>p.id!==id);return b.placements.length!==before;}
 clear(){this.board().placements=[];}
 firstFit(id,ultimate=this.ultimate){
  const mask=this.mask(ultimate);
  for(let rotation=0;rotation<4;rotation++)for(let y=0;y<mask.length;y++)for(let x=0;x<mask[0].length;x++)if(this.check(id,x,y,rotation,ultimate).ok)return {x,y,rotation};
  return null;
 }
 upgrade(id){
  if(!this.has(id)||itemById(id)?.slot!=='ultimate')return false;
  const definition=ASSEMBLY_BOARDS.get(id),board=this.board(id);
  const next=definition?.levels[board.level+1];
  if(!next)return false;
  const offset=assemblyBoardOffset(definition.levels[board.level],next);
  for(const placement of board.placements){placement.x+=offset.x;placement.y+=offset.y;}
  board.level++;
  return true;
 }
 upgradeChoices(){return EQUIPMENT.filter(item=>item.slot==='ultimate'&&this.has(item.id)&&ASSEMBLY_BOARDS.has(item.id)).map(item=>({item,level:this.board(item.id).level,maxLevel:ASSEMBLY_BOARDS.get(item.id).levels.length-1,name:this.name(item.id)}));}
 get placements(){return copy(this.board().placements);}
 get loadout(){const ids=this.board().placements.map(p=>p.id),skill=ids.find(id=>itemById(id)?.slot==='skill');const open=this.mask().reduce((sum,row)=>sum+[...row].filter(cell=>cell==='#').length,0);
 let used=0,basicCells=0;
 const scales={};
 for(const {id,x,y,rotation} of this.board().placements){
  const item=this.item(id),cells=shapeCells(item.shape,rotation),mask=this.mask();
  const green=cells.filter(([dx,dy])=>mask[y+dy][x+dx]==='#').length,scale=Math.sqrt(green/cells.length);
  used+=green;
  if(item.slot!=='skill'&&['white','green'].includes(item.rarity))basicCells+=green;
  if(scale<1)scales[id]=scale;
 }
 return {ultimate:this.ultimate,attribute:this.board().attribute,...(Object.keys(scales).length?{scales}:{}),occupiedCells:used,openCells:open,basicCells,emptyCells:Math.max(0,open-used),...(Object.keys(this.upgrades).length?{upgrades:copy(this.upgrades)}:{}),...(ids.length?{installed:ids}:{}),...(skill?{skill}:{}),...(ids.some(id=>this.rolls[id])?{rolls:Object.fromEntries(ids.filter(id=>this.rolls[id]).map(id=>[id,{...this.rolls[id]}]))}:{})};}
 snapshot(){return copy({boardRevision:ASSEMBLY_BOARD_REVISION,ultimate:this.ultimate,boards:this.boards,...(Object.keys(this.sealed).length?{sealed:this.sealed}:{}),rolls:this.rolls,bends:this.bends,upgrades:this.upgrades});}
}
export {shapeCells,shapeSize};
