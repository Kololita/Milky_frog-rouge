import {duration,shelves,pairs,retreatSpot} from './surge-stage.js';
import {Monster} from './monster.js';
import {AttackMove} from './enemy-move.js';
import {PLAYER_STATS} from './battle-values.js';
import {TidalWater,WARNING} from './surge-water.js';
const GROUND_WINDOW=.20;
import {angle,dist,inside,offset,mix,clamp,TAU,PI,LANDING,FLIGHT,blastRadius,sample,aim,tunes,scaleFor,formFor,contour,dent,relax} from './surge-shape.js';

const names=['','史莱姆牢大 · 潜渊','史莱姆牢大 · 双劫','史莱姆牢大 · 归一'];
const moves={water:['tide','divide','wash','ram','drop'],fire:['burst','seed','ram','drop'],
 electric:['cleave','rail','ram'],prism:Object.keys(tunes)};
const ranges={
 tide:[0,3.9,3],divide:[0,14,2.5],wash:[0,3.4,1.7],drop:[0,8.9,.94],ram:[1.7,7.2,1.65],
 burst:[0,4.5,3],seed:[3.9,14,3.55],cleave:[0,5.35,3.2],rail:[4.5,13,2.65]
};
function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
export function select(s,e,d){
 const choices=[],wet=s.phase===3?s.water.area(s.clock):0;let total=0;
 for(const k of moves[e.form]){
   const [lo,hi,w]=ranges[k];if(d<lo||d>hi)continue;
   let weight=w;
   if(e.cores&&tunes[k][1]==='electric')weight*=1.5;
   if(s.recent.at(-1)===k)weight*=.065;
   if(s.recent.at(-2)===k)weight*=s.phase===2?.19:.48;
   if(s.phase===2&&e.lastKey===k)weight*=.45;
   if(k==='divide'&&d<4)weight*=.24;
   if(e.ranged&&['seed','rail','divide'].includes(k))weight*=5;
   if(d>4.6&&['ram','drop'].includes(k))weight*=.64;
   if(s.phase===2&&k==='rail'&&d>4.5)weight*=1.84;
   if(s.phase===1&&k==='divide'&&d>8.8&&s.recent.at(-1)==='divide')weight=0;
   if(s.phase===3){
     if(s.recent.at(-1)==='tide'&&k==='cleave'||s.recent.at(-1)==='ram'&&k==='burst')weight*=3;
     if(tunes[k][1]==='water'&&wet<26)weight*=3.1;
     if(wet>18&&['electric','fire'].includes(tunes[k][1]))weight*=1.86;
     if(wet>18&&s.recent.at(-1)&&tunes[s.recent.at(-1)][1]==='water'&&['electric','fire'].includes(tunes[k][1]))weight*=1.64;
     if(tunes[k][1]==='normal')weight*=.73;
   }
   total+=weight;choices.push([k,total]);
 }
 const v=random(s)*total;
 return choices.find(x=>x[1]>v)?.[0]??null;
}
const elementalGuard={
 water:{fire:32,water:20,electric:10},
 fire:{electric:32,fire:20,water:10},
 electric:{water:32,electric:20,fire:10},
 prism:{water:32,fire:32,electric:32}
};
class SurgeActor extends Monster{
 get invulnerable(){return !!this.surge?.transition||super.invulnerable;}
 get damageTakenMultiplier(){return this.state==='dazed'?1.52:super.damageTakenMultiplier;}
 get resistances(){return {...super.resistances,...elementalGuard[this.form]};}
 contactRadius(p){return sample(this).r*contour(this,angle(this,p));}
 act(b,dt,p){this.surge.drive(this,b,dt,p);}
}
function setForm(s,e){
 e.surge=s;e.phase=s.phase;e.form=formFor(s.phase,e.id);e.massRadius=scaleFor(s.phase,e.id);
 e.cores=0;e.spentSerial=null;
 e.radius=e.massRadius*.73;e.uiHeight=e.massRadius*1.6+.27;e.bodyHeight=e.massRadius*1.5;
 e.gel=new Float32Array(32);e.gelV=new Float32Array(32);
 e.state='chase';e.elapsed=e.height=e.flash=0;e.move=null;e.heading=PI;e.maxHealth=s.max;
 e.ranged=e.form==='fire';e.leap=null;e.hits=new Set();e.bend=1;e.lastKey=null;
 Object.defineProperties(e,{
   health:{configurable:true,get(){return this.retired?0:s.hp;},set(v){if(!this.retired)s.hp=v;}},
   lastDamageAt:{configurable:true,get(){return s.lastDamage;},set(v){s.lastDamage=v;}}
 });
}
export class Surge{
 constructor(b){
   this.phase=1;this.hp=this.max=b.enemy.health;this.clock=0;this.next=1.58;this.turn=0;
   this.lead=b.enemy;this.active=null;this.transition=0;this.recent=[];this.serial=0;
   this.emberNext=[0,0];this.water=new TidalWater();this.fx=[];this.hint='';this.until=0;this.lastDamage=-Infinity;
   this.seed=(b.enemy.seed^Math.floor(Math.random()*0xffffffff))>>>0;
   this.claims=new Map();this.scene=null;this.spray=null;this.nextHop=0;
   setForm(this,b.enemy);b.enemyName=names[1];
 }
 pack(b){
   return {cores:b.enemies.map(e=>e.cores),phase:this.phase,scene:this.scene,spray:this.spray,leaps:b.enemies.map(e=>e.leap),transition:this.transition,active:this.active?.id,home:this.home,max:this.max,
    hint:this.hint,until:this.until,fx:this.fx,serial:this.water.serial,stamps:this.water.history,
    shapes:b.enemies.map(e=>[e.bend,e.recoil??e.massRadius,...Array.from(e.gel,x=>Math.round(x*100))])};
 }
 restore(b,s,t){
   if(this.phase!==s.phase){this.home=s.home;this.split(b,s.phase);}
   this.clock=t;this.scene=s.scene;this.spray=s.spray;this.transition=s.transition;this.max=s.max;this.hint=s.hint;this.until=s.until;
   this.fx=s.fx;this.active=b.enemies[s.active];this.water.restore(s.stamps,s.serial);
   for(const [i,e] of b.enemies.entries()){
     e.cores=s.cores?.[i]??0;e.leap=s.leaps[i];const shape=s.shapes[i];e.bend=shape[0];e.recoil=shape[1];for(let j=0;j<32;j++)e.gel[j]=shape[j+2]/100;
   }
 }
 get floor(){return Math.round(this.max*[0,.67,.32,0][this.phase]*100)/100;}
 say(msg,d=1.25){this.hint=msg;this.until=this.clock+d;}
 fxAt(b,kind,p,r,life=.55){
   this.fx.push({kind,x:p.x,z:p.z,r,t:this.clock,life});
   b.emit('surgeFx',{kind,x:p.x,z:p.z});
 }
 cap(b,e,n,source,label,p,level,remote=false){
   if(this.transition||e.retired||!this.hp||n<=0)return 0;
   if(!remote){
     if(this.at!==b.time){this.at=b.time;this.claims.clear();}
     const key=source+'-'+label,prev=this.claims.get(key);
     if(prev&&prev!==e)return 0;
     this.claims.set(key,e);
   }
   dent(e,p,level>=2?7:3.2);
   if(level>=2&&e.state==='windup'&&e.move?.key==='burst'&&e.hitAt-e.elapsed>.24){
     e.ventHit={a:p?angle(e,p):e.heading,until:this.clock+.18};
   }
   const dealt=Math.max(0,Math.min(n,this.hp-this.floor));
   if(b.coop&&!b.coop.host)return dealt;
   if(this.hp-dealt<=this.floor+1e-6){
     this.active=null;
     if(this.phase===3){
       this.fxAt(b,'break',e,3,1.25);e.move=null;
     }else{
       this.begin(b,this.phase===1?'relay':'union');
       b.emit('bossTransitionStarted');
     }
   }
   return dealt;
 }
 begin(b,kind){
   this.scene={kind,at:this.clock,from:b.enemies.map(e=>({x:e.x,z:e.z,y:e.height})),
     goal:kind==='arrival'?{x:this.lead.x,z:this.lead.z}:{x:0,z:0}};
   if(kind==='union'){
     const players=[this.hero,b.coop?.peer].filter(Boolean);
     // Use the centre when free, otherwise land on the clear side of the court.
     for(const goal of [{x:0,z:0},{x:0,z:3.42},{x:3.42,z:0},{x:-3.42,z:0},{x:0,z:-3.42}]){
       if(players.every(p=>dist(goal,p)>2.73)){this.scene.goal=goal;break;}
     }
   }
   this.active=null;this.transition=duration[kind];this.spray=null;
   this.fx=[];this.water=new TidalWater();
   this.say({arrival:'潜渊 · 水灵入场',relay:'水归瀑台 · 火雷接阵',union:'三灵归一 · 潮色示招'}[kind],this.transition);
   for(const e of b.enemies){
     e.cores=0;e.state='transition';e.move=e.leap=null;e.elapsed=e.height=e.flash=e.knockX=e.knockZ=0;
   }
 }
 previewRelay(b){
   this.hp=Math.round(this.max*.67*100)/100;
   this.begin(b,'relay');
 }
 advanceScene(b,dt){
   const {kind,at,goal}=this.scene,age=this.clock-at;
   const passed=t=>age+1e-8>=t&&age-dt+1e-8<t;
   if(kind==='arrival'&&passed(1.40))this.fxAt(b,'water',goal,1.84);
   if(kind==='relay'){
     if(passed(1.5))b.emit('surgeFx',{kind:'water'});
     if(passed(1.85))this.fxAt(b,'fire',pairs[0],1.5);
     if(passed(2.12))this.fxAt(b,'electric',pairs[1],1.45);
   }
   if(kind==='union'&&passed(1.82)){
     this.fxAt(b,'break',goal,3.16,.76);
     this.fxAt(b,'electric',goal,2.32,.61);
   }
   this.transition=Math.max(0,duration[kind]-age);
   if(this.transition>0)return;
   this.scene=null;
   if(kind==='arrival'){
     this.lead.state='chase';this.next=this.clock+.67;
   }else{
     this.home=goal;this.enter(b,kind==='relay'?2:3,false);
   }
 }
 split(b,phase){
   const root=this.lead;
   this.emberNext=[0,0];this.phase=phase;this.transition=0;this.scene=null;this.spray=null;this.nextHop=this.clock+2;
   if(phase===2){
     this.water=new TidalWater();this.fx=[];
     this.nextRain=this.clock+2.3;this.rainCount=0;
     this.rainSeed=this.seed^0x5e37;
   }
   this.turn=0;this.recent=[];this.next=this.clock+(phase===3?1.17:.91);
   this.active=null;this.second=false;
   if(phase===2){
     const other=b.createEnemy(root.encounter,1);b.enemies=[root,other];
     for(const e of b.enemies){
       setForm(this,e);Object.assign(e,pairs[e.id]);
     }
   }else{
     for(const actor of b.enemies)if(actor!==root)actor.retired=true;
     b.enemies=[root];setForm(this,root);Object.assign(root,this.home);
   }
   b.focusEnemy(root);b.enemyName=names[phase];this.until=0;
 }
 enter(b,phase,preview=true){
   if(preview){this.hp=Math.round(this.max*(phase===2?.67:.32)*100)/100;this.home={x:0,z:3.8};}
   this.split(b,phase);
   if(phase===3){
     this.fxAt(b,'break',this.home,2.6,.75);
     if(!preview)this.scatter(this.home,PI,5);
   }
 }
 pool(p,r,life=17){if(this.phase===2)return;this.water.stamp('water',inside(p,10.35),r,this.clock,life);}
 // The perch is scenery. Only the host schedules sprays, independently of
 // attack rolls. Guests receive the flight and the resulting water stamps.
 rainFromShelf(b,p){
   const t=this.clock;
   if(t<this.nextRain||this.spray)return;
   const area=this.water.area(t);
   if(area>45){this.nextRain=t+1;return;}
   const rng={seed:this.rainSeed},sites=[];
   const players=[];
   this.both(b,p,v=>players.push(v));
   if(!players.length)return;
   const focus=players[this.rainCount++%players.length];
   const a=random(rng)*TAU;
   sites.push(inside(offset(focus,a,1.42),9));
   // Prefer empty ground. At least one landing remains within a step of a hero.
   const count=area<16?4:3;
   for(let i=1;i<count;i++){
     let best,score=-Infinity;
     for(let j=0;j<10;j++){
       const q=offset({x:0,z:0},a+TAU*(i+random(rng)*.68)/count,3+random(rng)*5.4);
       const gap=Math.min(...sites.map(v=>dist(v,q)));
       const value=Math.min(6,gap)-Math.max(0,4.35-gap)*4-(this.water.contact(q,1.94,t)?6:0)-.19*dist(q,focus);
       if(value>score){best=q;score=value;}
     }
     sites.push(best);
   }
   this.spray={perch:true,from:shelves.water,sites,launch:t+.43,land:t+1.68,delays:[0,.13,.215,.36],landed:0};
   this.nextRain=t+6+3*random(rng);this.rainSeed=rng.seed;
 }
 tick(b,dt,p){
   this.clock=b.enemyTime;this.hero={x:p.x,z:p.z};
   const t=this.clock;
   this.fx=this.fx.filter(f=>t<f.t+f.life);this.water.prune(t);
   for(const actor of b.enemies)relax(actor,dt);
   if(!this.hp)return;
   if(this.scene){this.advanceScene(b,dt);return;}
   if(this.phase===2)this.rainFromShelf(b,p);
   const spray=this.spray;
   if(spray?.perch){
     while(spray.landed<spray.sites.length&&t>=spray.land-.36+spray.delays[spray.landed]){
       const q=spray.sites[spray.landed++];
       this.water.stamp('water',q,1.94,t,15);
       this.fxAt(b,'rain',q,1.43,.42);
     }
     if(spray.landed===spray.sites.length)this.spray=null;
   }else if(spray&&t>=spray.land){
     for(const q of spray.sites){this.pool(q,1.84,18);this.fxAt(b,'rain',q,1.43,.42);}
     this.spray=null;
   }
   if(this.active&&this.active.state!=='windup'){this.next=Math.max(t+.55,this.active.dazeUntil+.08);this.active=null;}
   this.both(b,p,(v,who)=>{
     if((v.height??0)>.26||t<this.emberNext[who]||!this.water.burning(v,t)||b.rainAt(v))return;
     this.emberNext[who]=t+.5;
     this.contact(b,this.lead,v,who,new AttackMove({element:'fire',delivery:'ranged',label:'余燃',ember:true,
       motionMultiplier:.54,poseDamage:0,impactLevel:0,unblockable:true,reach:1,halfAngle:PI}),this.lead);
   });
   for(const zone of this.water.hot){
     if(t-zone.t<WARNING)continue;
     const strike=!zone.fired&&t>=zone.fireAt;
     if(strike)zone.fired=true;
     this.both(b,p,(v,who)=>{
       if(!this.water.hot.includes(zone)||zone.hits.has(who))return;
       const core=this.water.pulse(v,zone,t);
       if(!core&&!(strike&&this.water.branchAt(v,zone)))return;
       const hit=new AttackMove({element:'electric',delivery:'ranged',label:core?'水面放电':'分叉闪电',
         poolId:zone.id,motionMultiplier:1.86*(core?1:.65),poseDamage:core?12:8,impactLevel:1,
         heightMin:0,heightMax:.51,reach:.3,halfAngle:PI});
       // Clear the pulse on a successful jump too, so landing cannot retroactively hit.
       zone.hits.add(who);
       if((v.height??0)>.39)return;
       if(who)zone.replyUntil=t+.25;
       this.contact(b,this.phase===2?b.enemies[1]:this.lead,v,who,hit,this.lead);
     });
     const actor=this.phase===2?b.enemies[1]:this.lead;
     if((zone.branches.size&&t<zone.fireAt+.16)||t-zone.t<WARNING+GROUND_WINDOW||t<zone.replyUntil||this.phase<2||actor.cores||actor.leap||actor.state==='windup'||actor.state==='dazed'||actor.state==='recover'||
        (zone.source&&zone.source===actor.spentSerial)||!this.water.charged(actor,zone,t))continue;
     this.water.stamp('absorb',zone,0,t,0,zone.id);
     actor.cores=2;
     this.fxAt(b,'electric',actor,1.7,.7);this.say('引雷入体 · 双核充能',1.05);
   }
 }
 both(b,p,fn){
   if(b.player.health>0)fn(b.coop?.ai?b.coop.local:p,0);
   if(b.coop?.peer?.hp>0)fn(b.coop.peer,1);
 }
 contact(b,e,p,who,m,source){
   const origin={x:source.x,z:source.z,heading:angle(source,p),attackPower:e.attackPower*e.damageMultiplier*(e.cores?(this.phase===2?1.15:1.10):1)};
   if(who)b.coop.strike(e,m,origin,true);
   else b.strikePlayer(p,m,0,origin,true);
 }
 start(b,e,p,key){
   const [label,element,lead,span,motionMultiplier,poseDamage,recovery]=tunes[key];
   const ranged=['seed','divide','rail'].includes(key);
   const prep=lead-(key==='drop'?0:this.phase===3?.14:this.phase===2?.065:0);
   this.serial++;this.turn++;this.active=e;this.recent.push(key);this.recent=this.recent.slice(-3);
   e.move=new AttackMove({key,serial:this.serial,label,element,span,motion:'surge-'+key,prepare:prep,
     swing:span,motionMultiplier,poseDamage,recovery,recoveryDamageTaken:1.18,impactLevel:key==='drop'?2:1,
     delivery:ranged?'ranged':'melee',unblockable:key==='drop',reach:1,halfAngle:PI,skipWarning:true,
     lockLead:key==='seed'?.74:key==='drop'?FLIGHT:key==='cleave'?.52:key==='rail'?.53:key==='divide'?.39:.34,
     heightMin:0,heightMax:2.5,aimThroughout:true});
   e.move.enhanced=!!e.cores&&element==='electric';
   if(e.move.enhanced)e.move.label='强化·'+label;
   e.state='windup';e.elapsed=0;e.telegraph=e.hitAt=prep;e.windup=prep+span;e.swingDuration=span;
   e.hitResolved=false;e.ventHit=null;e.move.vents=0;e.hits.clear();e.discharge=false;e.splashed=false;e.impact=false;
   e.ranged=false;
   if(this.phase===2){
     const next=b.enemies[1-e.id];
     next.ranged=next.form==='fire'?next.lastKey!=='seed'&&random(this)<.84:
       key!=='seed'&&next.lastKey!=='rail'&&random(this)<.52;
   }
   e.lastKey=key;aim(e,p);this.until=0;
   b.emit('monsterMove',{motion:e.move.motion,label});
 }
 ground(b,e,id,p,remote=false){
   if(b.coop&&!b.coop.host){b.coop.notify('gelGround',e,{poolId:id});return;}
   const zone=this.water.hot.find(z=>z.id===id);
   if(!zone||remote&&!(this.clock<=zone.replyUntil))return;
   this.water.stamp('ground',zone,0,this.clock,0,id);
   this.fxAt(b,'parry',p,1.1);this.say('完美格挡 · 雷池消散',1);
 }
 parry(b,e,serial,p){
   if(!e?.move||e.move.serial!==serial||e.move.unblockable||this.transition||!this.hp||
      !['windup','recover'].includes(e.state)||e.state==='recover'&&e.elapsed>.32)return;
   if(b.coop&&!b.coop.host){b.coop.notify('gelParry',e,{serial});return;}
   const k=e.move.key;
   for(const z of this.water.hot){
     if(z.source===serial||Math.abs(this.clock-z.t-WARNING)<=GROUND_WINDOW)
       this.water.stamp('ground',z,0,this.clock,0,z.id);
   }
   if(k==='seed')return;
   if(e.move.enhanced){e.cores=0;e.spentSerial=serial;this.fxAt(b,'break',e,1.85);}
   if(k==='burst')this.water.stamp('quench',e,0,this.clock,0,serial);
   const recoil={tide:'潮头反卷',divide:'断流',burst:'震散火囊',cleave:'截断落雷',rail:'引弦折返'};
   const duration=k==='burst'?1.76:k==='divide'?1.05:recoil[k]?1.42:1.13;
   e.recoil=sample(e).r;e.bend=clamp(dist(e,p),.9,4.8);e.state='dazed';e.elapsed=e.height=0;e.dazeUntil=this.clock+duration;
   e.hitResolved=true;this.active=null;this.next=e.dazeUntil+(this.phase===1?.54:this.phase===2?.40:.23);this.second=false;
   this.nextHop=Math.max(this.nextHop,this.next+.5);
   this.say('完美格挡 · '+(e.move.enhanced?'电核破碎':recoil[k]??'失衡'),duration);
   this.fxAt(b,'parry',p,.99);dent(e,p,9.2);
 }
 scatter(from,a,count=4){
   if(this.phase===2)return;
   const sites=[];
   for(let j=0;j<count;j++){
     const dir=a+TAU*(j+(count===5?0:.5))/count;
     const q=inside(offset(from,dir,j%2?4.64:3.23),9.65);
     if(!sites.some(p=>dist(p,q)<2.38))sites.push(q);
   }
   this.spray={from:{x:from.x,z:from.z},sites,land:this.clock+.79};
 }
 hop(e,p,b){
   if(this.forced||this.clock<this.nextHop||b.rootedEnemy(e))return false;
   const to=retreatSpot(e,p,random(this)<.5?-1:1,b.enemies.find(v=>v!==e));
   if(!to)return false;
   e.leap={from:{x:e.x,z:e.z},to,at:this.clock};
   this.nextHop=this.clock+(this.phase===1?9.6:this.phase===2?4.5:7.75);
   this.next=Math.max(this.next,this.clock+.87);
   e.state='bound';e.elapsed=0;e.heading=angle(e,p);
   e.ranged=true;
   if(this.phase!==2){
     this.scatter(e,e.heading);this.fxAt(b,'water',e,1.25);
     this.say('散潮 · 追击',.88);
   }else this.fxAt(b,e.form,e,.84,.33);
   return true;
 }
 walk(e,p,dt,b){
   if(e.cores)dt*=this.phase===2?1.20:1.12;
   const duo=this.phase===2,chosen=!duo||e.id===this.turn%2;
   const d=dist(e,p),go=chosen&&!this.active;
   const waiting=this.clock<this.next||!go;
   if(!e.cores&&(e.form==='electric'||e.form==='prism')&&!this.forced&&!b.rootedEnemy(e)){
     const speed=duo?2.54:2.3;
     const target=this.water.approach(e,this.clock,speed);
     if(target&&(waiting||dist(e,target)<1.45)){
       e.state='chase';e.heading=angle(e,p);
       Object.assign(e,mix(e,target,clamp(speed*dt/Math.max(.01,dist(e,target)))));
       return;
     }
   }
   if(duo&&this.active){
     // Fire can take the outside lane while lightning holds melee range.
     const far=e.ranged,range=far?7.15:3.6,side=e.id?1:-1;
     const away=angle(p,e);
     e.heading=angle(e,p);
     const goal=inside(offset(p,away+side*.37,range),9.65);
     if(d<range-.25||d>range+.35)Object.assign(e,mix(e,goal,clamp(2.54*dt/Math.max(.01,dist(e,goal)))));
     return;
   }
   if(!waiting){
     const canWithdraw=d<(e.form==='electric'?4.53:3.95)&&this.turn>0&&this.clock>=this.nextHop;
     const retreat=canWithdraw&&(duo?e.ranged:this.phase===1?this.turn>=2&&random(this)<.68:
       this.water.area(this.clock)<27||(!this.second&&random(this)<.29));
     if(retreat&&this.hop(e,p,b))return;
     const key=this.forced??select(this,e,d);this.forced=null;
     if(key&&!((key==='ram'||key==='rail')&&b.rootedEnemy(e))){this.start(b,e,p,key);return;}
   }
   const side=duo?(e.id?1:-1):0;
   const dir=angle(p,e)+side*(chosen?.04:.32),range=chosen?(e.ranged?6.68:2.18):5.4;
   const goal=inside(offset(p,dir,range),9.72),speed=chosen?(d>5?3.05:1.89):1.55;
   const u=clamp(speed*dt/Math.max(.001,dist(e,goal)));
   e.heading=angle(e,p);e.state='chase';
   Object.assign(e,mix(e,goal,u));
 }
 drive(e,b,dt,p){
   if(this.transition||!this.hp)return;
   if(e.leap){
     const u=clamp((this.clock-e.leap.at-.12)/.61);
     if(b.rootedEnemy(e))e.leap.to={x:e.x,z:e.z};
     else Object.assign(e,mix(e.leap.from,e.leap.to,u));
     e.height=1.8*4*u*(1-u);e.heading=angle(e,p);
     e.bodyHeight=sample(e).height;
     if(this.clock-e.leap.at<.86)return;
     e.leap=null;e.height=0;e.state='chase';
   }
   if(e.state!=='windup'){
     e.bodyHeight=sample(e).height;
     if(e.state==='recover'&&e.elapsed<e.recovery)return;
     e.move=null;e.height=0;this.walk(e,p,dt,b);return;
   }
   const m=e.move,k=m.key,t=e.elapsed-e.hitAt;
   if(!m.echo&&t< -m.lockLead)aim(e,p);
   if(k==='burst'&&e.ventHit&&this.clock<e.ventHit.until&&m.vents<2&&contour(e,e.ventHit.a)<.837){
     m.vents++;
     this.fxAt(b,'steam',offset(e,e.ventHit.a,sample(e).r),.72);
     e.ventHit=null;this.say('火囊泄压 · 爆炸范围缩小',.72);
   }
   if(b.rootedEnemy(e)&&['ram','rail','drop'].includes(k))m.plan.tip=m.plan.start;
   const body=sample(e);e.height=body.y;
   Object.assign(e,body.base);
   e.bodyHeight=Math.max(.38,body.height);
   const from=Math.max(0,t-dt);
   if(t>=0){
     // Never skip the tip of a moving attack on a long frame.
     const end=Math.min(m.span,t),n=Math.max(1,Math.ceil((end-from)*100));
     for(let j=0;j<=n;j++){
       const at=from+(end-from)*j/n;
       this.resolve(e,b,p,sample(e,e.hitAt+at));
       if(e.state!=='windup'||this.transition||!this.hp)return;
     }
   }
   if(t<m.span)return;
   if(m.enhanced&&!m.echo){
     // Preserve the actor, serial, turn and shared cooldown across both passes.
     m.echo=true;e.hits.clear();e.elapsed=0;e.impact=false;
     const rail=k==='rail';
     if(rail){
       const {start,tip,a}=m.plan;
       m.plan={...m.plan,start:tip,tip:start,a:a+PI};e.heading=a+PI;
       m.label='引弦 · 折返';
     }else{
       m.label='霆斧 · 分雷';m.span=m.swing=e.swingDuration=.45;
     }
     m.motionMultiplier*=rail?.78:.65;
     e.hitAt=e.telegraph=m.prepare=rail?.79:.62;e.windup=e.hitAt+m.span;
     this.until=0;b.emit('monsterMove',{motion:m.motion,label:m.label});return;
   }
   if(m.enhanced){e.cores=Math.max(0,e.cores-1);e.spentSerial=m.serial;}
   e.state='recover';e.elapsed=e.height=0;e.hitResolved=true;this.active=null;
   const heavy=k==='drop'||k==='burst'||m.enhanced;
   const finisher=this.second;
   const pair=!heavy&&this.phase===3&&!this.second&&random(this)<.5;
   this.second=pair;
   const rest=this.phase===1?m.recovery+.43:this.phase===2?m.recovery*.80:m.recovery*.73;
   // Preserve the slam and ordinary combo drinking windows.
   e.recovery=pair?.53:this.phase>1&&(heavy||finisher)?Math.max(rest*.94,this.phase===2?1.47:1.55):rest*.94;
   if(this.phase>1&&(k==='burst'||m.enhanced))e.recovery*=.5;
   this.next=this.clock+e.recovery+(this.phase===2?.30:0);
 }
 resolve(e,b,p,shape){
   const m=e.move,k=m.key,{start,sites}=m.plan;
   if(!e.impact){
     e.impact=true;
     if(k!=='seed')this.fxAt(b,k==='drop'?'rock':m.element,shape.base,k==='burst'?blastRadius(e):k==='drop'?LANDING:.86);
   }
   let victims=[];
   this.both(b,p,(v,who)=>{
     for(const z of shape.contacts){
       const id=who*3+(k==='divide'?z.id:0);
       if(e.hits.has(id)||(v.height??0)+.15>z.top)continue;
       const r=['tide','ram'].includes(k)?z.r*contour(e,angle(z,v)):z.r;
       if(dist(v,z)>r+PLAYER_STATS.radius)continue;
       e.hits.add(id);
       if(m.element==='fire'&&(this.water.wet(v,this.clock)||b.rainAt(v))){
         this.say('踏水避火');this.fxAt(b,'steam',v,1.43,1.03);break;
       }
       victims.push({v,who,origin:k==='divide'&&z.id===1?sites.reduce((a,c)=>dist(c,v)<dist(a,v)?c:a):start});
       break;
     }
   });
   for(const {v,who,origin} of victims){
     this.contact(b,e,v,who,m,origin);
     if(e.state!=='windup')break;
   }
   if(e.state!=='windup'||this.transition||!this.hp)return;
   if(!e.splashed&&m.element==='fire'){
     e.splashed=true;
     for(const z of shape.contacts){
       const wet=this.water.contact(z,z.r,this.clock);
       if(wet){
         this.fxAt(b,'steam',wet,Math.min(2.2,z.r),1.07);
         if(this.clock>=this.until)this.say('水汽升腾 · 火焰熄灭',.94);
       }
       this.water.stamp(k==='burst'?'ring':'ember',z,z.r,this.clock,2.5,m.serial);
       if(k==='seed')this.fxAt(b,'fire',z,z.r);
     }
   }
   if(!e.splashed&&(k==='divide'&&shape.t>=m.plan.flight||k==='wash'&&shape.t>=.30||k==='tide'&&shape.t>=.37||k==='drop'&&e.form==='water')){
     e.splashed=true;
     const points=k==='divide'?sites:k==='wash'?[-.67,.67].map(a=>offset(shape.base,shape.a+a,2.92)):k==='tide'?[-1,0,1].map(j=>offset(shape.base,shape.a+j*1.49,shape.r*.74)):[shape.base];

     if(k==='divide')for(const dest of sites)this.pool(mix(start,dest,.53),1.48);
     for(const q of points){this.pool(q,k==='drop'?2.28:k==='wash'?1.85:k==='tide'?2.13:1.97);this.fxAt(b,'water',q,1.24);}
   }
   if(m.element==='electric'&&!e.discharge){
     for(const z of shape.contacts){
       const point=this.water.contact(z,z.r,this.clock);
       if(!point)continue;
       this.water.stamp('arc',point,0,this.clock,0,m.serial);e.discharge=true;
       this.fxAt(b,'electric',point,1.16);this.say('水面带电 · 跳起或离开',1.12);break;
     }
   }
 }
}
export const SURGE={id:'surge',kind:'boss',Actor:SurgeActor,createSurge:b=>new Surge(b),
 stats:{...Monster.defaults,visual:'surge',name:'史莱姆牢大',health:2106,attackPower:6.35,permanentSuperArmor:true,
  spawn:{x:0,z:4.85,heading:PI},bodyHeight:2.05,bodyPlan:'nonhumanoid',backThrowable:false,respawn:Infinity,
  radius:1.03,noticeRange:35,speed:2.55,turnRate:3.2,windupTurnRate:3.8,
  resistances:{melee:10,ranged:7,normal:16,water:10,fire:10,electric:10}}};
