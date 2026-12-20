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
export const tunes={
 // title, affinity, lead, active span, power, posture, rest
 tide:['潮涌','water',1.18,.48,3.15,22,1.28],
 divide:['分潮','water',1.14,1.64,2.28,15,1.3],
 burst:['燃爆','fire',1.62,.13,4.65,35,1.62],
 seed:['熔囊','fire',1.66,.15,3.35,24,1.25],
 lance:['雷刺','electric',1.12,.31,3.64,25,1.16],
 rail:['引弦','electric',1.26,.51,3.6,25,1.33],
 sweep:['甩尾','normal',1.06,.42,2.9,20,1.08],
 ram:['弹撞','normal',1.10,.42,3.32,24,1.22],
 drop:['沉压','normal',1.48,.16,4.36,31,1.52]
};
export function aim(e,p){
 const m=e.move,{key}=m,a=angle(e,p),d=dist(e,p),start={x:e.x,z:e.z};
 e.heading=a;
 const reach=key==='rail'?11.5:key==='ram'?6.9:key==='drop'?8.2:12.5;
 const tip=inside(offset(start,a,clamp(d+(key==='rail'?2.15:key==='ram'?.59:0),1,reach)),key==='rail'||key==='ram'||key==='drop'?9.65:10.4);
 const len=clamp(d+1.25,4.6,10.4);
 const sites=key==='divide'?[-.46,0,.46].map(b=>inside(offset(start,a+b,len))):
   key==='seed'?[tip,...[-1,1].map(j=>inside(offset(offset(tip,a,1.12),a+PI*.5,j*3.18)))]:[];
 m.plan={start,tip,sites,a};
}
export const blastRadius=e=>4.28-.59*(e.move?.vents??0);
export const waterRadius=e=>e.phase===3?4.05:3.78;
export function sample(e,elapsed=e.elapsed){
 const m=e.move,clock=e.surge.clock,R=e.massRadius,form=e.form;
 const live=m?.plan&&['windup','recover','dazed'].includes(e.state);
 const k=live?m.key:null,A=live?m.plan:null,a=A?.a??e.heading;
 const t=!live?-3:e.state==='windup'?elapsed-e.hitAt:m.span+elapsed;
 const wind=live?ease((t+e.hitAt)/Math.max(.12,e.hitAt-.16)):0;
 const roll=Math.sin(4.2*clock+e.id*2.9);
 const h0=R*(form==='fire'?1.77:form==='electric'?1.4:1.31);
 let height=h0*(1+.062*roll),r=R/Math.sqrt(height/h0),base={x:e.x,z:e.z},y=0;
 const arms=[],orbs=[],contacts=[];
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
   const fire=k==='seed',out=fire?clamp((t+.74)/.74):ease(t/.62)*(1-ease((t-.94)/.69));
   const size=fire?.39:.59;
   const separation=fire?ease((t+1.32)/.55)*(1-ease(t/.05)):ease((t+.39)/.39)*(1-ease((t-1.46)/.18));
   for(let i=0;i<3;i++){
     const dest=A.sites[i],dir=angle(base,dest);
     const bud=offset(base,fire?a+(i===1?-1:i===2?1:0)*1.12:dir,R*(fire?.71:.77)*separation);
     const body=mix(bud,dest,out);
     const peak=fire?(h0*.78*(1-out)+3.05*Math.sin(PI*out)):.5;
     orbs.push({...body,y:peak,r:size*separation,thread:!fire});
     if(!fire&&t>=0&&t<1.58&&(t<.68||t>.94))disk(body,size,1.06,t<.68?0:1);
     if(fire&&t>=0&&t<.11)disk(dest,1.76,2.15,i);
   }
   r*=1-(fire?.065:.12)*separation;height*=1-.16*separation;
 }else if(k==='burst'){
   const charge=ease((t+e.hitAt)/(e.hitAt-.06));
   const blown=ease(t/.12);
   surge=charge*(1-blown)*(1-.23*(m.vents??0));
   r=R*(1+.52*surge-.18*blown*release);height=h0*(1+.48*surge-.67*blown*release);
   if(t>=0&&t<.12)disk(base,blastRadius(e),2.82);
 }else if(k==='lance'||k==='sweep'){
   const stab=k==='lance',q=stab?ease((t+.015)/.21):ease((t+.06)/.45);
   const draw=ease((t+.46)/.46),extend=draw*(1-ease((t-m.span+.02)/.35));
   const length=(stab?(.84+q*4.22):2.95)*extend;
   const dir=stab?a:a-1.89+3.78*q;
   r*=1-.18*extend;height*=1-.24*extend;
   for(let j=0;j<17;j++){
     const u=j/16,thickness=(stab?.47-.28*u:.52-.19*u)*extend;
     const pos=offset(base,dir+(stab?0:.68*(1-u)),length*u);
     const point={...pos,y:.76+.14*Math.sin(PI*u),r:thickness};
     arms.push(point);
     if(t>=0&&t<=m.span&&j>=3)disk(point,thickness,1.28);
   }
 }else if(k==='ram'||k==='rail'||k==='drop'){
   const jump=k==='drop',bolt=k==='rail';
   const s=jump?clamp((t+.6)/.6):ease(t/m.span);
   const stretch=Math.sin(PI*s);
   base=mix(A.start,A.tip,s);y=jump?3.06*stretch:0;
   const squish=jump?ease((t+.98)/.32)*(1-ease((t+.61)/.2))+.72*ease((t+.14)/.14)*(1-ease((t-.06)/.38)):
     load*(1-s);
   height=h0*(1-.49*squish+.27*(jump?stretch:0));
   r=jump?R+.26*squish+(2.55-R-.18)*ease((t+.1)/.1)*(1-ease((t-.14)/.4)):R/Math.sqrt(height/h0);
   if(bolt){
     r*=1-.55*stretch;height*=1-.41*stretch;
     for(let j=0;j<16;j++){
       const u=j/15,d=Math.min(3.8,dist(A.start,base))*stretch;
       const tip=offset(base,a,-d*u),width=r*(1-.71*u)*stretch;
       arms.push({...tip,r:width,y:.62});
       if(t>=0&&t<m.span)disk(tip,width,1.45);
     }
   }
   if(t>=0&&t<=m.span)disk(base,r,jump?1.04:1.78);
 }
 const stun=e.state==='dazed',fold=stun?clamp(1-elapsed/.65):0;
 if(stun){
   // Preserve the width reached at impact, then turn the advancing lip inward.
   const reflect=k==='tide'?1-ease(elapsed/.31):0;
   height=h0*(.48+.06*roll)*(1-.49*reflect);
   r=R*1.24+reflect*((e.recoil??R)-R*1.24);
   if(k==='lance'||k==='rail'){
     arms.length=0;
     for(let j=0;j<=16;j++){
       const u=j/16,q=offset(offset(base,a,Math.sin(PI*u)*e.bend*fold),a+PI/2,1.36*u*fold);
       arms.push({...q,r:(.49-.27*u)*fold,y:.62+fold*Math.sin(PI*u)});
     }
   }
   contacts.length=orbs.length=0;
 }
 if(e.state==='transition'){
   const f=clamp(e.surge.transition/1.65);r*=1+.45*Math.sin(PI*f);height*=.35+.65*f;
 }
 return {base,y,r,height,arms,orbs,contacts,surge,load,form,k,t,a};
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
   for(let i=0;i<32;i++)s[i]=clamp(s[i]+h*v[i]-mean/32,-.42,.31);
 }
}
export function contour(e,a){
 const x=(a/TAU+2)%1*32,i=Math.floor(x);
 return 1+e.gel[i]*(1-x+i)+e.gel[(i+1)%32]*(x-i);
}
