// One raster serves feet, evaporation, bounded conduction and the surface shader.
// Store a sparse history of stamps for late network snapshots. Durations use enemy time.
export const GRID=112,SPAN=22.4,CELL=SPAN/GRID;
const row=x=>Math.floor((x+SPAN/2)/CELL);
const world=i=>(i+.5)*CELL-SPAN/2;
const index=(x,z)=>row(z)*GRID+row(x);
export const WARNING=.85, LIVE=3, SPREAD=4.5;
const fringe=[];
for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)if(i*i+j*j<=25)fringe.push([i,j]);
const size=GRID*GRID;
export class TidalWater{
 constructor(){
   this.end=new Float64Array(size);this.zap=new Float64Array(size);
   this.fringe=new Float64Array(size);this.heat=new Float64Array(size);
   this.owner=new Uint32Array(size);this.fireId=new Uint32Array(size);
   this.hot=[];this.history=[];this.version=0;this.serial=0;
 }
 wet(p,now){return this.end[index(p.x,p.z)]>now;}
 burning(p,now){
   const end=this.heat[index(p.x,p.z)];
   return end>now&&now>=end-2.04;
 }
 area(now){
   let n=0;for(const t of this.end)if(t>now)n++;
   return n*CELL*CELL;
 }
 stamp(kind,p,r,now,life=14,source=0){
   const cmd=[kind,+p.x.toFixed(3),+p.z.toFixed(3),r,now,life,++this.serial,source];
   this.history=this.history.filter(v=>now-v[4]<22);
   this.history.push(cmd);this.apply(cmd);
 }
 apply([kind,x,z,r,t,life,id,source]){
   this.version++;
   this.prune(t);
   if(kind==='arc'){this.connect(x,z,t,id,source);return;}
   if(kind==='absorb'||kind==='ground'){
     this.hot=this.hot.filter(h=>h.id!==source);
     for(let k=0;k<size;k++)if(this.owner[k]===source){this.zap[k]=this.owner[k]=0;if(kind==='absorb')this.end[k]=0;}
     this.rebuild(t);return;
   }
   if(kind==='quench'){
     for(let k=0;k<size;k++)if(this.fireId[k]===source)this.heat[k]=0;
     return;
   }
   const wet=kind==='water';
   for(let j=Math.max(0,row(z-r-.4));j<=Math.min(GRID-1,row(z+r+.4));j++)
    for(let i=Math.max(0,row(x-r-.4));i<=Math.min(GRID-1,row(x+r+.4));i++){
      const a=world(i),b=world(j),k=j*GRID+i,u=a-x,v=b-z;
      const ripple=wet?.12*Math.sin(4*a+2*b)+.09*Math.cos(5*b-1.9*a):0;
      if(u*u+v*v>(r+ripple)**2||a*a+b*b>119.9)continue;
      if(wet)this.heat[k]=0;
      if(kind==='ember'||kind==='ring'){
       if(this.end[k]<=t&&(kind==='ember'||u*u+v*v>r*r*.34)){
         this.heat[k]=t+life;this.fireId[k]=source;
       }
      }
      this.end[k]=wet?Math.max(this.end[k],t+life):0;
      if(!wet)this.zap[k]=this.owner[k]=0;
    }
   if(!wet&&this.hot.length)this.rebuild(t);
   // Trim the oldest film first. Never flood the whole playable surface.
   if(wet&&this.area(t)>109){
     const oldest=[...new Set(this.end)].filter(a=>a>t+1).sort((a,b)=>a-b);
     for(const deadline of oldest){
       if(this.area(t+1)<=94||deadline===t+life)break;
       for(let k=0;k<size;k++)if(this.end[k]===deadline)this.end[k]=t+.8;
     }
   }
 }
 restore(history,serial){
   if(this.serial===serial)return;
   if(this.serial&&history.some(v=>v[6]===this.serial)){
     for(const cmd of history)if(cmd[6]>this.serial)this.apply(cmd);
   }else{
     for(const field of [this.end,this.zap,this.fringe,this.owner,this.heat,this.fireId])field.fill(0);
     this.hot=[];
     for(const cmd of history)this.apply(cmd);
   }
   this.serial=serial;this.history=history;
 }
 contact(p,r,t){
   for(let j=Math.max(0,row(p.z-r));j<=Math.min(GRID-1,row(p.z+r));j++)
    for(let i=Math.max(0,row(p.x-r));i<=Math.min(GRID-1,row(p.x+r));i++){
      const k=j*GRID+i;
      if(this.end[k]>t+.1&&this.zap[k]<=t&&Math.hypot(world(i)-p.x,world(j)-p.z)<=r)
        return {x:world(i),z:world(j)};
    }
 }
 connect(x,z,t,id,source){
   const k=index(x,z),cells=[k],until=t+WARNING+LIVE;
   this.zap[k]=until;
   for(let j=0;j<cells.length;j++){
     const n=cells[j];
     this.end[n]=until;this.owner[n]=id;
     for(const d of [1,-1,GRID,-GRID]){
       const v=n+d;
       if(this.end[v]>t&&this.zap[v]<=t&&Math.hypot(world(v%GRID)-x,world(Math.floor(v/GRID))-z)<=SPREAD){
         this.zap[v]=until;cells.push(v);
       }
     }
   }
   this.hot.push({id,t,until,source,cells,x,z,hits:new Set()});
   this.rebuild(t);
 }
 rebuild(t){
   this.fringe.fill(0);
   for(const zone of this.hot){
     zone.mask=new Set();
     for(const k of zone.cells){
       if(this.owner[k]!==zone.id||this.zap[k]<=t)continue;
       const x=k%GRID,y=Math.floor(k/GRID);
       for(const [u,v] of fringe){
         const i=x+u,j=y+v;
         if(i<0||j<0||i>=GRID||j>=GRID)continue;
         const n=i+j*GRID;
         zone.mask.add(n);this.fringe[n]=zone.until;
       }
     }
   }
 }
 // A short detour to the nearest charged cell, never to the dry fringe.
 approach(actor,t,speed){
   let goal,best=3.25;
   for(const z of this.hot){
     if(t<z.t+WARNING||z.source&&z.source===actor.spentSerial)continue;
     for(const k of z.cells){
       if(this.owner[k]!==z.id||this.zap[k]<=t)continue;
       const x=world(k%GRID),zPos=world(Math.floor(k/GRID));
       const d=Math.hypot(actor.x-x,actor.z-zPos);
       if(d<best&&d<speed*(z.until-t-.08)){best=d;goal={x,z:zPos};}
     }
   }
   return goal;
 }
 pulse(p,zone,now){return now>=zone.t+WARNING&&now<zone.until&&zone.mask.has(index(p.x,p.z));}
 charged(p,zone,now){const k=index(p.x,p.z);return this.owner[k]===zone.id&&this.zap[k]>now&&now>=zone.t+WARNING;}
 prune(now){this.hot=this.hot.filter(h=>now<h.until);}
}
