// Shared moving primitives, sampled by the renderer, guard contacts and water.
export const PI=Math.PI,TAU=2*PI;
export const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
export function ease(n){const f=clamp(n);return f*f*(3-2*f);}
export const dist=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z);
export const angle=(p,q)=>Math.atan2(q.x-p.x,q.z-p.z);
export const offset=(p,a,d)=>({x:p.x+Math.sin(a)*d,z:p.z+Math.cos(a)*d});
export function inside(p,r=10.35){
 const f=Math.min(1,r/(Math.hypot(p.x,p.z)||1));return {x:p.x*f,z:p.z*f};
}
export function mix(p,q,u){return {x:p.x+(q.x-p.x)*u,z:p.z+(q.z-p.z)*u};}
export const scaleFor=(phase,id)=>phase===1?1.43:phase===3?1.56:id===0?1.1:1.02;
export const formFor=(phase,id)=>phase===2?(id===0?'fire':'electric'):phase===1?'water':'prism';
export const LANDING=1.79,FLIGHT=1.22;
export const tunes={
 // title, affinity, lead, active span, power, posture, rest
 tide:['潮涌','water',1.18,.48,3.15,22,1.28],
 divide:['分潮','water',1.14,1.64,2.28,15,1.3],
 burst:['燃爆','fire',1.62,.13,4.65,35,1.62],
 seed:['熔囊','fire',1.66,.15,3.35,24,1.25],
 cleave:['霆斧','electric',1.52,.22,3.25,22,1.64],
 rail:['引弦','electric',1.26,.61,3.6,25,1.33],
 wash:['拍岸','water',1.24,.36,2.56,17,1.35],
 ram:['弹撞','normal',1.10,.42,3.32,24,1.22],
 drop:['沉压','normal',2.13,.15,3.83,27,1.95]
};
export const DIVIDE_RADIUS=.34;
export function aim(e,p){
 const m=e.move,{key}=m,a=angle(e,p),d=dist(e,p),start={x:e.x,z:e.z};
 e.heading=a;
 const reach=key==='rail'?11.5:key==='ram'?6.9:key==='drop'?8.2:12.5;
 const tip=inside(offset(start,a,clamp(d+(key==='rail'?2.15:key==='ram'?.59:0),1,reach)),key==='rail'||key==='ram'||key==='drop'?9.65:10.4);
 const len=clamp(d+2.65,6.5,13);
 const sites=key==='divide'?[-.70,0,.70].map(b=>inside(offset(start,a+b,len))):
   key==='seed'?[tip,...[-1,1].map(j=>inside(offset(offset(tip,a,1.12),a+PI*.5,j*3.18)))]:[];
 const flight=key==='divide'?clamp(.29+Math.max(...sites.map(q=>dist(q,start)))*.05,.6,1):0;
 if(flight){m.span=m.swing=e.swingDuration=2*flight+.36;e.windup=e.hitAt+m.span;}
 m.plan={start,tip,sites,a,flight};
}
export const blastRadius=e=>4.8-.59*(e.move?.vents??0);
export const waterRadius=e=>e.phase===3?4.05:3.78;
export function sample(e,elapsed=e.elapsed){
 const m=e.move,clock=e.surge.clock,R=e.massRadius,form=e.form;
 const live=m?.plan&&['windup','recover','dazed'].includes(e.state);
 const k=live?m.key:null,A=live?m.plan:null,a=A?.a??e.heading;
 const t=!live?-3:e.state==='windup'?elapsed-e.hitAt:m.span+elapsed;
 const wind=live?ease((t+e.hitAt)/Math.max(.12,e.hitAt-.16)):0;
 const roll=Math.sin(4.2*clock+e.id*2.9);
 const h0=R*(form==='fire'?1.52:form==='electric'?1.31:1.27);
 let height=h0*(1+.028*roll),r=R/Math.sqrt(height/h0),base={x:e.x,z:e.z},y=0;
 const orbs=[],contacts=[];let stretchZ=1,lean=0;
 const disk=(p,r,top,id=0)=>contacts.push({...p,r,top,id});
 const release=live?1-ease((t-m.span)/.45):0;
 const load=wind*release;
 let surge=0;
 if(k==='tide'){
   const expand=ease((t+.035)/.38)*(1-ease((t-.38)/.48));
   r=R*(1-.13*load)+(waterRadius(e)-R*.87)*expand;
   height=h0*(R/r)**2;
   if(t>=0&&t<=m.span)disk(base,r,.63);
 }else if(k==='divide'||k==='seed'){
   const flight=A.flight,back=flight+.34;
   const fire=k==='seed',out=fire?clamp((t+.74)/.74):ease(t/flight)*(1-ease((t-back)/flight));
   const size=fire?.39:DIVIDE_RADIUS;
   const separation=fire?ease((t+1.32)/.55)*(1-ease(t/.05)):ease((t+.39)/.39)*(1-ease((t-m.span+.15)/.22));
   for(let i=0;i<3;i++){
     const dest=A.sites[i],dir=angle(base,dest);
     const bud=offset(base,fire?a+(i===1?-1:i===2?1:0)*1.12:dir,R*(fire?.71:.77)*separation);
     const body=mix(bud,dest,out);
     const peak=fire?(h0*.78*(1-out)+3.05*Math.sin(PI*out)):size*.94+.033*Math.sin(PI*out);
     orbs.push({...body,y:peak,r:size*separation});
     if(!fire&&t>=0&&t<m.span-.08&&(t<flight+.04||t>back))disk(body,size*separation,peak+size*.94*separation,t<back?0:1);
     if(fire&&t>=0&&t<.11)disk(dest,1.76,2.15,i);
   }
   r*=1-(fire?.065:.12)*separation;height*=1-.16*separation;
 }else if(k==='burst'){
   const charge=ease((t+e.hitAt)/(e.hitAt-.06));
   const blown=ease(t/.12);
   surge=charge*(1-blown)*(1-.23*(m.vents??0));
   r=R*(1+.52*surge-.18*blown*release);height=h0*(1+.48*surge-.67*blown*release);
   if(t>=0&&t<.12)disk(base,blastRadius(e),2.82);
 }else if(k==='cleave'&&m.echo){
   const center=offset(A.start,a,2.35);
   if(t>=0&&t<m.span)for(const sign of [-1,1])disk(offset(center,a+sign*PI/2,4.2*t/m.span),.64,.61);
 }else if(k==='cleave'){
   // The entire bell lifts and folds over its leading edge. The lightning
   // strikes the marked lane from above, with no appendage or projectile.
   const lift=ease((t+1.32)/.86)*(1-ease((t+.29)/.29));
   const impact=ease((t+.22)/.22)*(1-ease((t-.09)/.49));
   height=h0*(1+.94*lift-.51*impact);
   r=R*(1+.12*lift+.17*impact);stretchZ=1-.55*lift+.36*impact;
   lean=.22*lift+1.11*ease((t+.39)/.33)*(1-ease((t+.06)/.23));
   if(t>=0&&t<m.span)for(let j=0;j<=18;j++)disk(offset(base,a,j*4.32/18),.85,3.6);
 }else if(k==='wash'){
   const fold=ease((t+.23)/.26)*(1-ease((t-.19)/.45));
   height=h0*(1+.18*load-.55*fold);r=R*(1+.29*fold);
   lean=.34*fold;
   if(t>=0&&t<m.span){
     const reach=1.05+1.90*ease(t/.31);
     for(let j=-10;j<=10;j++)disk(offset(base,a+j*.124,reach),.41,1.21);
   }
 }else if(k==='ram'||k==='rail'||k==='drop'){
   const jump=k==='drop',bolt=k==='rail';
   const s=jump?clamp((t+FLIGHT)/FLIGHT):ease(t/m.span);
   const stretch=Math.sin(PI*s);
   base=mix(A.start,A.tip,s);y=jump?3.15*4*s*(1-s):0;
   const squish=jump?ease((t+FLIGHT+.48)/.43)*(1-ease((t+FLIGHT)/.2))+.72*ease((t+.14)/.14)*(1-ease((t-.06)/.38)):
     load*(1-s);
   height=h0*(1-.49*squish+.27*(jump?stretch:0));
   r=jump?R+.26*squish+(LANDING-R-.18)*ease((t+.1)/.1)*(1-ease((t-.14)/.4)):R/Math.sqrt(height/h0);
   if(bolt){
     // Compress lengthwise on the draw. The free end snaps out first,
     // then the rear catches up, overshoots, and settles like a spring.
     const draw=ease((t+.61)/.43)*(1-ease((t+.09)/.15));
     const pull=Math.sin(PI*clamp(t/m.span))**.74;
     const rebound=ease((t-m.span+.075)/.14)*(1-ease((t-m.span-.036)/.28));
     const length=Math.min(R*2.58,dist(A.start,A.tip)*.39);
     // Constrain both ends to the advertised lane, including the recovery snap.
     const travel=dist(A.start,A.tip);
     const half=R*(1-.48*draw-.38*rebound)+Math.min(length*pull,travel*Math.min(s,1-s));
     r=R*(1+.24*draw-.54*pull+.32*rebound);
     height=h0*(1-.16*draw-.49*pull+.24*rebound);
     stretchZ=half/r;
     if(t>=0&&t<m.span)for(let j=-12;j<=12;j++){
       const u=j/12;
       disk(offset(base,a,half*u),r*Math.sqrt(1-u*u),height+.08);
     }
   }
   if(!bolt&&t>=0&&t<=m.span)disk(base,r,jump?1.04:1.78);
 }
 const stun=e.state==='dazed';
 if(stun){
   // Preserve the width reached at impact, then turn the advancing lip inward.
   const reflect=k==='tide'?1-ease(elapsed/.31):0;
   height=h0*(.48+.06*roll)*(1-.49*reflect);
   r=R*1.24+reflect*((e.recoil??R)-R*1.24);
   stretchZ=1;lean=0;contacts.length=orbs.length=0;
 }
 if(e.leap){
   const age=clock-e.leap.at,u=clamp((age-.12)/.61);
   const compression=1+.25*Math.sin(PI*u)-.38*Math.sin(PI*clamp(age/.18))-.34*Math.sin(PI*clamp((age-.685)/.2));
   y=1.8*4*u*(1-u);height*=compression;r/=Math.sqrt(compression);
 }
 return {base,y,r,height,stretchZ,lean,orbs,contacts,surge,load,form,k,t,a};
}

// The impulse ring is integrated independently of frame rate. Local indentation
// redistributes pressure around the rest of the contour and changes contact.
export function dent(e,origin,amplitude){
 const a=origin?angle(e,origin):e.heading;
 for(let j=0;j<32;j++)e.gelV[j]-=amplitude*Math.exp(6*(Math.cos(j*TAU/32-a)-1));
}
export function relax(e,dt){
 const s=e.gel,v=e.gelV;
 for(let step=0;step<Math.ceil(dt*120);step++){
   const h=dt/Math.ceil(dt*120);
   let mean=0;
   for(let i=0;i<32;i++){
     const shear=s[(i+31)%32]+s[(i+1)%32]-2*s[i];
     v[i]+=h*(185*shear-170*s[i]-11*v[i]);mean+=s[i]+h*v[i];
   }
   for(let i=0;i<32;i++)s[i]=clamp(s[i]+h*v[i]-mean/32,-.22,.13);
 }
}
export function contour(e,a){
 const x=(a/TAU+2)%1*32,i=Math.floor(x);
 return 1+e.gel[i]*(1-x+i)+e.gel[(i+1)%32]*(x-i);
}
