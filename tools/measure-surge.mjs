// Reproducible test policies. These hit real combat frames but do not estimate human win rates.
import {Battle} from '../src/battle.js';
import {angle,dist,offset,mix,clamp} from '../src/surge-shape.js';
const fps=30,hz=1/fps,rounds=6;
for(const policy of ['press','retreat']){
 for(const phase of [1,2,3]){
   const casts={},rows=[];let idle=0,overlap=0,parry=0,rest=0,attacks=0,burn=0;
   for(let seed=0;seed<rounds;seed++){
     const b=new Battle();b.reset('surge',{ascension:4});const s=b.surge;
     if(phase>1)s.enter(b,phase);
     s.seed=1395+seed*15231;
     const p={x:0,z:0,heading:0,height:0,invulnerable:true};
     for(let frame=0;frame<fps*65;frame++){
       const e=s.active??b.enemies[s.phase===2?s.turn%2:0],d=dist(e,p);
       const dest=policy==='press'?offset(e,angle(e,p),1.8):offset({x:0,z:0},frame*.016,9.2);
       Object.assign(p,mix(p,dest,clamp(4.3*hz/(dist(p,dest)||1))));
       p.heading=angle(p,e);
       b.update(hz,p);
       for(const event of b.takeEvents()){
         if(event.type==='monsterMove'){
           const k=event.motion.slice(6);casts[k]=(casts[k]??0)+1;
           if(e.move.delivery==='melee'&&!e.move.unblockable)parry++;
           if(k==='burst'||k==='seed')burn++;
           attacks++;
         }
       }
       if(frame%15===0)rows.push(s.water.area(s.clock));
       if(b.enemies.filter(v=>v.state==='windup').length>1)overlap++;
       if(!s.active)idle++;
       if(!s.active&&d<2.6)rest++;
     }
   }
   const total=fps*65*rounds;
   console.log(policy,phase,JSON.stringify(casts), 'attacks/min',Math.round(attacks*60/(65*rounds)),
     'melee%',Math.round(100*parry/attacks),'overlap',overlap,'rest%',Math.round(rest*100/total),
     'water mean/peak/dry%',[Math.round(rows.reduce((a,c)=>a+c,0)/rows.length),Math.round(Math.max(...rows)),Math.round(100*rows.filter(n=>n<1).length/rows.length)]);
 }
}

// Same geared-neutral, damage-immune pursuit bot in both fights, identical attack
// timing. This measures how much time is lost to movement and boss transitions.
for(const mode of ['samurai','surge']){
 const elapsed=[],actions=[];
 for(let seed=1;seed<=4;seed++){
   const b=new Battle();b.reset(mode,{ascension:4});
   b.enemy.seed=seed*11521;if(b.surge)b.surge.seed=b.enemy.seed;
   const p={x:0,z:0,height:0,heading:0,invulnerable:true};
   let combo=0,ready=0,start=0,n=0;
   for(let frame=0;frame<fps*240&&!b.allDefeated;frame++){
     const e=b.nearestEnemy(p),d=dist(e,p);
     p.heading=angle(p,e);
     if(d>1.49)Object.assign(p,offset(p,p.heading,Math.min(3.9*hz,d-1.49)));
     if(b.time>=ready&&d<2.4){
       const i=combo++%4;
       b.beginAttack('Attack'+(i+1));start=b.time;ready=start+[.52,.6,.93,1.03][i];
     }
     b.resolveAttack(b.time-start,p);b.update(hz,p);
     for(const event of b.takeEvents())if(event.type==='monsterMove'||event.type==='bossSwing')n++;
   }
   elapsed.push(b.time.toFixed(1));actions.push(n);
 }
 console.log(mode,'seconds',elapsed,'actions',actions);
}
