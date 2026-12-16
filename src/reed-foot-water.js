import * as THREE from 'three';

export function createFootWater(field, clock, bankDistance){
 const count=16;
 const impacts=Array.from({length:count},()=>new THREE.Vector4(0,0,-100,0));
 const tracks=[{},{}],ripples={value:false};
 let next=0,last=-Infinity,lastSplash=-Infinity;
 const coords=[];
 for(let i=0;i<count;i++)for(let k=0;k<18;k++)coords.push(i,k*2.39996,(k*13%19)/19);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{impulses:{value:impacts},clock},
  vertexShader:`uniform vec4 impulses[16];uniform float clock;varying float fade;
   void main(){vec4 hit=impulses[int(position.x)];float t=max(0.,clock-hit.z);
    float speed=.55+position.z*.85;
    vec2 offset=vec2(cos(position.y),sin(position.y))*speed*t;
    float h=t*((1.3+position.z)*sqrt(hit.w)-4.9*t);
    fade=step(.0001,h)*.76;
    vec4 view=modelViewMatrix*vec4(hit.x+offset.x,max(0.,h)+.009,hit.y+offset.y,1.);
    gl_Position=projectionMatrix*view;gl_PointSize=clamp(27./max(1.,-view.z),1.,6.);
   }`,
  fragmentShader:`varying float fade;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.85,.95,1.,fade*(1.-smoothstep(.18,.5,d)));}`
 });
 const drops=new THREE.Points(geometry,material);drops.frustumCulled=false;drops.renderOrder=3;drops.visible=false;field.add(drops);
 function track(actor,state,time){
  if(!actor){state.ready=false;return;}
  const {x,z,heading=0,height=0}=actor;
  const wet=height<.13&&bankDistance(x,z)<-.04;
  const travel=Math.hypot(x-state.x,z-state.z);
  if(!state.ready||travel>2){state.distance=0;state.side=1;}
  else if(wet){
   state.distance+=travel;
   if(!state.wet||state.distance>.55){
    state.side*=-1;
    const px=x+Math.cos(heading)*.14*state.side,pz=z-Math.sin(heading)*.14*state.side;
    if(bankDistance(px,pz)<0){
     impacts[next].set(px,pz,time,Math.min(1.8,.45+travel/Math.max(.01,time-last)*.14+(state.height>.13?.65:0)));
     lastSplash=time;
     next=(next+1)%count;
    }
    state.distance=0;
   }
  }
  Object.assign(state,{ready:true,x,z,wet,height});
 }
 return {impacts,ripples,update(time,hero,foe){
  if(time<last||!field.visible){
   if(Number.isFinite(lastSplash))for(const hit of impacts)hit.z=-100;
   lastSplash=-Infinity;
   for(const state of tracks)state.ready=false;
  }
  if(field.visible){track(hero,tracks[0],time);track(foe,tracks[1],time);}
  // Maximum airborne time is 2.3 * sqrt(1.8) / 4.9 seconds.
  drops.visible=time-lastSplash<.64;
  ripples.value=time-lastSplash<=2.3;
  last=time;
 }};
}
