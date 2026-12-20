// One raster serves feet, evaporation, bounded conduction and the surface shader.
// Store a sparse history of stamps for late network snapshots. Durations use enemy time.
export const GRID=112,SPAN=22.4,CELL=SPAN/GRID;
const row=x=>Math.floor((x+SPAN/2)/CELL);
const world=i=>(i+.5)*CELL-SPAN/2;
const index=(x,z)=>row(z)*GRID+row(x);
const size=GRID*GRID;
export class TidalWater{
 constructor(){
   this.end=new Float64Array(size);this.zap=new Float64Array(size);
   this.hot=[];this.history=[];this.version=0;this.serial=0;
 }
 wet(p,now){return this.end[index(p.x,p.z)]>now;}
 area(now){
   let n=0;for(const t of this.end)if(t>now)n++;
   return n*CELL*CELL;
 }
 stamp(kind,p,r,now,life=14){
   const cmd=[kind,+p.x.toFixed(3),+p.z.toFixed(3),r,now,life,++this.serial];
   this.history=this.history.filter(v=>now-v[4]<22);
   this.history.push(cmd);this.apply(cmd);
 }
 apply([kind,x,z,r,t,life,id]){
   this.version++;
   if(kind==='arc'){this.connect(x,z,t,id);return;}
   const wet=kind==='water';
   for(let j=Math.max(0,row(z-r-.4));j<=Math.min(GRID-1,row(z+r+.4));j++)
    for(let i=Math.max(0,row(x-r-.4));i<=Math.min(GRID-1,row(x+r+.4));i++){
      const a=world(i),b=world(j),k=j*GRID+i,u=a-x,v=b-z;
      const ripple=wet?.12*Math.sin(4*a+2*b)+.09*Math.cos(5*b-1.9*a):0;
      if(u*u+v*v>(r+ripple)**2||a*a+b*b>119.9)continue;
      this.end[k]=wet?Math.max(this.end[k],t+life):0;
      if(!wet)this.zap[k]=0;
    }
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
     this.end.fill(0);this.zap.fill(0);this.hot=[];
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
 connect(x,z,t,id){
   const k=index(x,z),q=[k],mask=new Set();
   // Only traverse wet neighbors in a 3.8 m radius around the first contact.
   this.zap[k]=t+.84;
   for(let j=0;j<q.length;j++){
     const n=q[j];
     this.end[n]=t+.84;
     for(const d of [1,-1,GRID,-GRID]){
       const v=n+d;
       if(this.end[v]>t&&this.zap[v]<=t&&Math.hypot(world(v%GRID)-x,world(Math.floor(v/GRID))-z)<=3.8){
         this.zap[v]=t+.84;q.push(v);
       }
     }
     for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)mask.add(n+u+v*GRID);
   }
   this.hot.push({id,t,mask,x,z,hits:new Set()});
 }
 pulse(p,zone,now){
   if(!zone.mask.has(index(p.x,p.z)))return false;
   // Steam may already have cut a hole in a charged surface.
   const n=index(p.x,p.z);
   for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)if(this.zap[n+u+v*GRID]>now)return true;
   return false;
 }
 prune(now){this.hot=this.hot.filter(h=>now<h.t+.84);}
}
