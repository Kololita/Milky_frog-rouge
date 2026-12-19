import {createFlames} from './flame-view.js';
import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {atlas,modelParts,lathe,surface} from './celestial-model.js';
import {mountainSky} from './observatory.js';
import {createRouteGates,createSplitMeter} from './route-gates.js';
import {BOON_SECONDS,SOLO_BOON_SECONDS,ROUTE_HINT} from './coop-route.js';

const tau=Math.PI*2,clamp=T.MathUtils.clamp;
const gold=surface(0xf3b952,.6,.33),wood=surface(0x773628),ink=surface(0x281b36),cream=surface(0xffdaa4);
const glow=color=>new T.MeshBasicMaterial({color});
const amber=glow(0xffc55f);
function floorShade(parent,x,z,rx,rz){
 const plane=add(parent,new T.PlaneGeometry(rx*2,rz*2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.06,.032,.09,.54*(1.-smoothstep(.15,1.,dot(p,p))));}'
 }),x,.012,z);
 plane.rotation.x=-Math.PI/2;
 return plane;
}
function add(parent,geometry,material,x=0,y=0,z=0){
 const mesh=new T.Mesh(geometry,material);
 mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function sign(parent,x,z,tint){
 const hinge=new T.Group();hinge.position.set(x,0,z);parent.add(hinge);
 const parts=modelParts();
 for(const side of [-1,1]){
  parts.box(wood,.13,1.94,.13,side*1.36,.97,0);
  parts.box(gold,.19,.16,.19,side*1.36,.19,0);
  parts.part(gold,new T.OctahedronGeometry(.16),side*1.36,2.13,0);
 }
 parts.box(ink,3.94,1.54,.18,0,1.29,.05,.08);
 parts.box(gold,4.04,.08,.24,0,2.04,0);
 parts.box(gold,4.04,.08,.24,0,.52,0);
 parts.build(hinge,'祝福告示');
 const canvas=document.createElement('canvas');canvas.width=960;canvas.height=360;
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 add(hinge,new T.PlaneGeometry(3.85,1.44),new T.MeshBasicMaterial({map,toneMapped:false}),0,1.29,.15);
 function write({name,description}){
  ctx.fillStyle='#251832';ctx.fillRect(0,0,960,360);
  ctx.strokeStyle=tint;ctx.lineWidth=6;ctx.strokeRect(9,9,942,342);
  ctx.fillStyle=tint;ctx.textAlign='center';ctx.font='bold 80px "Microsoft YaHei", sans-serif';ctx.fillText(name,480,101,900);
  ctx.font='bold 60px "Microsoft YaHei", sans-serif';ctx.fillStyle='#fff3da';
  const rows=[description];
  if(ctx.measureText(description).width>870){
   const comma=description.indexOf('，')+1;
   let split=comma>=description.length*.32&&comma<=description.length*.65?comma:Math.ceil(description.length/2);
   while(/[0-9%]/.test(description[split]))split++;
   rows.splice(0,1,description.slice(0,split),description.slice(split));
  }
  rows.forEach((line,i)=>ctx.fillText(line,480,248+(i-(rows.length-1)/2)*70,900));
  map.needsUpdate=true;
 }
 return {hinge,write};
}
function buildCourt(scene,texture){
 const sky=mountainSky(texture.load('peaks'));scene.add(sky);
 const dial=texture.load('dial');
 const floor=add(scene,new T.CircleGeometry(10.5,128),surface(0xbcb0cc,.16,.66,{map:dial,bumpMap:dial,bumpScale:.024}));
 floor.rotation.x=-Math.PI/2;
 const parts=modelParts();
 for(let i=0;i<32;i++){
  const a=i*tau/32,x=Math.sin(a)*10,z=Math.cos(a)*10;
  if(z>5)continue;
  parts.part(ink,new T.CylinderGeometry(.14,.23,1.08,8),x,.54,z);
  parts.part(gold,new T.CylinderGeometry(.22,.21,.08,8),x,1.07,z);
  parts.part(amber,new T.OctahedronGeometry(.19),x,1.26,z);
  if(Math.cos(a+tau/32)*10<=5)for(const h of [.42,.89]){
   parts.part(wood,new T.BoxGeometry(2,.09,.13).translate(0,h,9.96).rotateY(a+tau/64));
  }
  if(i%2===0&&Math.abs(x)>4){
   parts.part(wood,new T.CylinderGeometry(.094,.15,2.2,8),x,1.1,z);
   for(const y of [1.84,2.06,2.92])parts.part(gold,new T.CylinderGeometry(.29,.26,.08,8),x,y,z);
   parts.part(ink,new T.CylinderGeometry(.43,.19,.2,8),x,2,z);
   parts.part(amber,new T.CylinderGeometry(.35,.25,.78,8),x,2.5,z);
   for(let k=0;k<8;k++){
    const bar=new T.CylinderGeometry(.024,.024,.8,5).rotateX(.128).translate(0,0,.31).rotateY(k*tau/8);
    parts.part(wood,bar,x,2.5,z);
   }
   parts.part(ink,lathe([[0,0],[.56,0],[.58,.09],[.43,.11],[.18,.24],[.05,.42],[0,.42]],8),x,2.89,z);
   parts.part(gold,new T.OctahedronGeometry(.14).scale(.7,1.52,.7),x,3.39,z);
  }
 }
 parts.build(scene,'云庭栏杆');
 const starPositions=[];
 for(let i=0;i<190;i++)starPositions.push(Math.sin(i*17.9)*9,3+3*Math.sin(i*3.6),Math.cos(i*11.3)*7);
 const stars=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(starPositions,3)),
  new T.PointsMaterial({color:0xffdb92,size:.035,transparent:true,opacity:.78,depthWrite:false}));
 scene.add(stars);
 const sun=new T.DirectionalLight(0xffe4c9,2.4);sun.position.set(5,10,6);
 const ambient=new T.HemisphereLight(0xffedff,0xbb94b6,1.7);scene.add(sun,ambient);
 const rim=new T.DirectionalLight(0xb7dfff,2);rim.position.set(-4,5,-5);scene.add(rim);
 return {stars,light(type){
  const night=type==='rest',dusk=type==='event';
  sky.rotation.y=({shop:.39,rest:-1.18,event:-.76})[type]??-.34;
  sky.material.uniforms.tint.value.setHex(night?0x406bc7:dusk?0xd29def:0xffffff);
  sun.intensity=night?.35:dusk?1.25:2.4;
  ambient.intensity=night?.69:1.7;
  rim.intensity=night?1.34:2;
  floor.material.color.setHex(night?0x7978a1:dusk?0xab81ba:type==='shop'?0xe6c699:0xbcb0cc);
 }};

}
function shrineProps(scene){
 const props={};
 for(const kind of ['shop','rest','event']){
  const group=new T.Group();props[kind]=group;scene.add(group);
  const b=modelParts();
  if(kind==='shop'){
   floorShade(group,0,0,4.6,1.6);
   b.box(surface(0x18606c),4,.013,1.75,0,.009,1.53);
   for(const side of [-1,1]){
    b.box(gold,.04,.009,1.73,side*1.88,.02,1.53);
    b.box(gold,3.8,.009,.037,0,.02,1.53+side*.77);
    for(let k=0;k<17;k++)b.box(cream,.23,.012,.028,side*2.1,.012,.75+k*.097);
   }
   for(let i=-3;i<=3;i++){
    b.part(gold,new T.BoxGeometry(.24,.012,.24).rotateY(Math.PI/4),i*.49,.02,1.58);
    b.part(ink,new T.BoxGeometry(.17,.012,.17).rotateY(Math.PI/4),i*.49,.03,1.58);
   }
   const silk=surface(0x177683);
   for(const x of [-2.32,2.32]){
    b.box(wood,.19,3.04,.2,x,1.52,0);
    b.part(amber,new T.SphereGeometry(.25,12,8).scale(1,1.44,1),x,2.22,.52);
    b.box(gold,.3,.1,.3,x,1.89,.52);
    for(let i=0;i<(x<0?2:3);i++){
     const h=.3+i*.61;
     b.box(wood,.83,.59,.64,x*1.35,h,0,.04);
     for(const side of [-1,1]){
      b.box(ink,.87,.065,.68,x*1.35,h+side*.208,0);
      b.box(gold,.062,.57,.7,x*1.35+side*.29,h,0);
     }
     b.box(gold,.12,.16,.05,x*1.35,h,.34);
    }
   }
   b.box(wood,4.9,1,1.35,0,.5,0,.06);
   b.box(gold,5,.08,1.4,0,1.04,0);
   for(let i=-2;i<=2;i++){
    b.box(ink,.9,.72,.056,i*.952,.52,.68,.025);
    b.box(wood,.83,.65,.058,i*.952,.52,.7,.025);
    b.part(gold,new T.BoxGeometry(.24,.24,.04).rotateZ(.785),i*.952,.52,.74);
    b.part(silk,new T.BoxGeometry(.17,.17,.04).rotateZ(.785),i*.952,.52,.76);
   }
   b.box(gold,4.92,.047,.065,0,.096,.68);
   for(let i=-4;i<=4;i++){
    b.box(gold,.596,.05,.11,i*.595,2.43,1.24);
    b.part(gold,new T.OctahedronGeometry(.07),i*.595,2.32,1.24);
    b.part(i%2?silk:cream,new T.BoxGeometry(.596,.14,2.6).rotateX(.22),i*.595,3.09,0);
    b.box(i%2?silk:cream,.596,.39,.09,i*.595,2.63,1.24,.042);
    b.part([silk,wood,gold][(i+6)%3],lathe([[0,0],[.17,0],[.24,.23],[.11,.36],[.13,.46],[0,.46]],12),i*.49,1.09,.03);
    b.part(gold,new T.CylinderGeometry(.114,.114,.09,12),i*.49,1.57,.03);
   }
  }else if(kind==='rest'){
   floorShade(group,0,0,1.64,1.37);
   for(const side of [-1,1]){
    const x=side*3.88;
    b.box(wood,.11,3.44,.11,x,1.72,-1.9);
    b.part(gold,new T.OctahedronGeometry(.18),x,3.5,-1.9);
   }
   const line=new T.CatmullRomCurve3([-3.88,0,3.88].map(x=>new T.Vector3(x,x?3.36:2.47,-1.9)));
   b.part(wood,new T.TubeGeometry(line,30,.023,5,false));
   const paper=glow(0xff9457);
   for(let i=-4;i<=4;i++){
    const {x,y,z}=line.getPoint(.5+i*.111);
    b.part(i%2?amber:paper,new T.SphereGeometry(.192,12,9).scale(1,1.29,1),x,y-.3,z);
    for(const h of [.07,.53])b.part(gold,new T.CylinderGeometry(.12,.12,.095,8),x,y-h,z);
    b.part(wood,new T.CylinderGeometry(.014,.035,.21,6),x,y-.67,z);
   }
   group.userData.benches=[-2.23,2.23];
   for(const bench of group.userData.benches){
    floorShade(group,bench,0,1.53,.76);
    for(const x of [-.72,.72])b.box(gold,.085,.2,.7,bench+x,.54,0);
    b.box(wood,1.9,.18,.68,bench,.54,0,.055);
    for(const x of [-.67,.67])b.box(ink,.18,.5,.47,bench+x,.25,0);
   }
   for(let i=0;i<12;i++)b.part(ink,new T.DodecahedronGeometry(.255),Math.cos(i*tau/12)*.86,.14,Math.sin(i*tau/12)*.86);
   for(let i=0;i<5;i++)b.part(wood,new T.CylinderGeometry(.105,.13,1.54,8).rotateZ(.99).rotateY(i*tau/5),0,.4,0);
   const flame=createFlames(group,{count:40,radius:.16,height:.52});
   flame.root.scale.set(1.85,2.15,1.85);group.userData.flame=flame;
   const light=new T.PointLight(0xff8031,8,6);light.position.y=1.5;group.add(light);
  }else{
   floorShade(group,0,0,2.1,2);
   b.part(ink,lathe([[0,0],[1.45,0],[1.4,.18],[1,.3],[.69,.9],[1.17,1.1],[1.1,1.25],[0,1.25]]));
   for(const y of [.21,1.19])b.part(gold,new T.CylinderGeometry(1.19,1.2,.07,32),0,y,0);
   for(let i=0;i<12;i++){
    const a=tau*i/12;
    b.part(gold,new T.BoxGeometry(.095,.52,.06).rotateX(-.41).translate(0,0,.87).rotateY(a),0,.59,0);
    b.part(amber,new T.OctahedronGeometry(.085).translate(0,0,1.16).rotateY(a),0,1.09,0);
   }
   for(const x of [-2.45,2.45]){
    b.part(ink,new T.CylinderGeometry(.18,.33,2.22,6),x,1.11,-.8);
    for(const y of [.22,1.97,2.24])b.part(gold,new T.CylinderGeometry(.32,.34,.09,6),x,y,-.8);
    b.part(amber,new T.OctahedronGeometry(.27).scale(1,1.85,1),x,2.86,-.8);
   }
   const light=new T.PointLight(0xff983c,12,6);light.position.y=2.5;group.add(light);
   const relic=new T.Group();group.add(relic);group.userData.relic=relic;
   add(relic,new T.OctahedronGeometry(.45),amber).scale.y=1.45;
   for(let i=0;i<3;i++)add(relic,new T.TorusGeometry(.76+i*.13,.035,8,56),gold).rotation.set(i*.83,i,0);
  }
  b.build(group,'旅途设施');group.position.z=-1.7;
 }
 return props;
}

const PAD_RADIUS=1.42;
function divineFrog(parent,asset){
 const spirit=new T.Group(),body=clone(asset.model);
 spirit.add(body);parent.add(spirit);
 body.traverse(part=>{
  if(!part.isMesh)return;
  const mat=part.material;
  if(/eyelid|teeth|tongue|oral|unified gold/i.test(mat.name))return;
  const skin=part.material=mat.clone();
  skin.roughness=.46;
  skin.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 pigment=diffuseColor.rgb;
    float mask=smoothstep(.015,.16,pigment.r-pigment.b)*smoothstep(.0,.09,pigment.r);
    diffuseColor.rgb=mix(pigment,vec3(.39,.095,.78)*(.35+.78*pigment.r),mask);
   `);
  };
 });
 const mixer=new T.AnimationMixer(body);
 mixer.clipAction(asset.actions.Idle.getClip()).play();
 const arms=['upper_armL','upper_armR'].map(name=>body.getObjectByName(name)).filter(Boolean);
 const q=new T.Quaternion(),axis=new T.Vector3(0,0,1);
 const halo=new T.Group();spirit.add(halo);halo.position.set(0,1.04,-.5);halo.scale.setScalar(.84);
 for(const r of [1.19,1.25,1.46])add(halo,new T.TorusGeometry(r,.012,8,96),amber);
 const gems=modelParts();
 for(let i=0;i<24;i++){
  const a=tau*i/24;
  gems.part(i%2?amber:gold,new T.OctahedronGeometry(.074).scale(.58,i%3?1.55:3.5,.58).translate(0,1.35,0).rotateZ(a));
 }
 gems.build(halo,'神光');
 const crown=modelParts();
 for(let k=0;k<7;k++){
  const a=k*tau/7;
  crown.part(gold,new T.OctahedronGeometry(.06).scale(.7,1.6,.7).translate(0,0,.164).rotateY(a),0,1.65,0);
 }
 crown.part(gold,new T.CylinderGeometry(.17,.15,.052,20),0,1.6,0);
 crown.build(spirit,'冕旒');
 spirit.scale.setScalar(1.96);
 return {spirit,animate(t,dt,depart){
  for(const arm of arms)if(arm.userData.basePose)arm.quaternion.copy(arm.userData.basePose);
  mixer.update(dt);
  for(const arm of arms){
   (arm.userData.basePose??=new T.Quaternion()).copy(arm.quaternion);
   arm.parent.getWorldQuaternion(q);
   axis.set(0,0,1).applyQuaternion(q.invert());
   arm.quaternion.premultiply(q.setFromAxisAngle(axis,(arm.name.endsWith('L')?1:-1)*(.78+.14*Math.sin(t*1.84)+depart*.5)));
  }
  halo.rotation.z=t*.21;
  spirit.scale.setScalar(1.96*(1-T.MathUtils.smoothstep(depart,.62,1)));
  spirit.position.set(-7.5*depart,1.43+.14*Math.sin(t*1.8)+2.6*depart,-5.65);
  spirit.rotation.y=Math.sin(t*.78)*.16+depart*.72;
  spirit.rotation.z=.035*Math.cos(t*1.35);
 }};
}
export function createJourneyStage(app,asset){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.1,120);
 const textures=atlas(),court=buildCourt(scene,textures),{stars}=court,props=shrineProps(scene);
 const gates=createRouteGates(scene,textures),god=divineFrog(scene,asset);
 const floorShadow=floorShade(scene,0,0,.84,.61);
 const choice=new T.Group();scene.add(choice);
 const pads=['#81f8e1','#ffe7a1','#ffa69b'].map((color,i)=>{
  const x=(i-1)*4.34,board=sign(choice,x,-1.51,color);
  const mark=new T.Group();choice.add(mark);mark.position.set(x,.03,.55);
  const pool=add(mark,new T.CircleGeometry(PAD_RADIUS,72),new T.MeshBasicMaterial({color,transparent:true,opacity:.15,depthWrite:false}));
  pool.rotation.x=-Math.PI/2;
  for(const r of [1.29,PAD_RADIUS])add(mark,new T.TorusGeometry(r,.019,6,80),glow(color)).rotation.x=Math.PI/2;
  const ring=add(mark,new T.RingGeometry(1.05,1.22,120),glow(color),0,.012,0);
  ring.rotation.x=-Math.PI/2;
  const split=createSplitMeter(mark,1.025,1.23);
  split.frame.rotation.x=-Math.PI/2;
  split.frame.position.y=.018;
  return {...board,mark,ring,pool,split};
 });
 const hud=document.createElement('div');hud.className='journey-hud';app.append(hud);hud.hidden=true;
 const prompt=document.createElement('div');prompt.className='interaction-prompt';hud.append(prompt);
 const back=document.createElement('button');hud.append(back);
 back.textContent='返回职业';back.type='button';
 let origin,reveal=1;
 let state,selected=-1,elapsed=0,departure=0,t=0,locked=false;
 const held=new Set();
 function close(){
  state=null;held.clear();hud.hidden=true;app.classList.remove('on-journey');
 }
 function show(next){
  held.clear();selected=-1;elapsed=departure=0;locked=false;
  court.light(next.room??next.type);
  const offering=next.type==='boon';
  state=next;hud.hidden=false;back.hidden=!offering||!next.back;back.onclick=next.back??null;
  app.classList.remove('on-map','on-home','on-rest');app.classList.add('on-journey');
  const arriving=next.type==='exit'&&origin;
  reveal=arriving?0:1;
  god.spirit.visible=offering||Boolean(arriving);
  choice.visible=offering;
  for(const [kind,prop] of Object.entries(props))prop.visible=kind===next.type;
  if(offering)pads.forEach((pad,i)=>{
   pad.ring.visible=!next.route;pad.split.frame.visible=!!next.route;
   if(next.route)pad.split.show(0,0);
   pad.write(next.options[i]);pad.hinge.rotation.x=-.14;pad.hinge.scale.setScalar(1);pad.mark.visible=pad.hinge.visible=true;
  });
  const exits=next.nodes??[];
  gates.set(exits,(i,n)=>({x:(i-(n-1)*.5)*Math.min(4.85,13/(n-1||1)),z:-4.25,scale:Math.min(1.47,6.2/n)}),next.guideId,!!next.route);
  const pos=next.player.position;
  if(arriving)pos.copy(origin);
  else pos.set((next.side??0)*.88,0,4.15);
  origin=null;
  next.player.rotation.y=Math.PI;
 }
 function sit(){
  if(state?.type!=='rest'||state.seated)return;
  held.clear();prompt.hidden=true;
  const {player}=state;
  const bench=props.rest.userData.benches[Number(player.position.x>0)];
  state.seated={bench,age:0};
  // Match the clip's seated hip height to the 0.63 m bench top.
  player.position.set(bench,.455,props.rest.position.z+.14);
  player.rotation.y=-Math.sign(bench)*.18;
 }
 function canInteract(pos){
  return Math.hypot(Math.max(0,Math.abs(pos.x)-(state.type==='shop'?2.4:1)),pos.z+1.7)<3.5;
 }
 function update(delta,aspect,stick,interact='E'){
  const dt=Math.min(delta,.1);
  const {player,type,options,choose}=state;
  const pos=player.position;
  t+=dt;stars.rotation.y=t*.036;stars.position.y=.2*Math.sin(t*.54);
  const dx=stick?.r?stick.x:+held.has('KeyD')-held.has('KeyA'),dz=stick?.r?stick.y:+held.has('KeyS')-held.has('KeyW');
  const speed=Math.hypot(dx,dz),boon=type==='boon',exit=type==='exit';
  // Both lane centres must stay inside the central pad when holding forward.
  const frontLimit=boon?(state.side?-.45:-.76):state.route?-4.48:-5.1;
  const moving=!state.seated&&!state.committed&&!locked&&speed>0;
  const startX=pos.x,startZ=pos.z;
  if(moving){
   const step=dt*(stick?.r||1)*(held.has('ShiftLeft')?5.6:3.6)/speed;
   const width=type==='event'?3.18:3.95;
   const x=clamp(pos.x+dx*step,-7.38,7.38);
   const z=clamp(pos.z+dz*step,frontLimit,5.25);
   const blocked=(x,z)=>!boon&&!exit&&Math.abs(x)<width&&Math.abs(z+1.7)<1.9;
   if(!blocked(x,pos.z))pos.x=x;
   if(!blocked(pos.x,z))pos.z=z;
   const angle=Math.atan2(dx,dz)-player.rotation.y;
   player.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*19));
  }
  floorShadow.position.set(pos.x,.016,pos.z);
  const flame=props.rest.userData.flame,relic=props.event.userData.relic;
  flame.update(type==='rest',t,1.28);
  relic.position.y=2.53+.16*Math.sin(t*1.65);relic.rotation.set(.23,t,.24);
  if(boon){
   const inside=pads.findIndex(({mark})=>Math.hypot(pos.x-mark.position.x,pos.z-mark.position.z)<=PAD_RADIUS);
   const joint=state.route;
   if(!locked&&joint){
    selected=inside;
    joint.update('boon',dt,options[inside],id=>{
     selected=options.findIndex(option=>option.id===id);
     locked=true;held.clear();
    },BOON_SECONDS);
   }else if(!locked){
    if(inside!==selected){elapsed=0;selected=inside;}
    else if(selected>=0)elapsed+=delta;
    if(elapsed>=SOLO_BOON_SECONDS){locked=true;back.hidden=true;held.clear();}
   }
   if(locked)departure+=dt;
   god.animate(t,dt,0);
   pads.forEach((pad,i)=>{
    const active=selected===i;
    const meter=joint?.state,peer=meter?.peer?.id===options[i].id;
    pad.pool.material.opacity=(active||peer) ? .42 : .15+.04*Math.sin(t*2.5);
    if(joint){
     const full=locked&&active;
     pad.split.show(full?1:active?meter?.fill??0:0,full?1:peer?meter.peer.fill:0);
    }else pad.ring.geometry.setDrawRange(0,active?Math.min(120,Math.floor(elapsed/SOLO_BOON_SECONDS*120))*6:0);
    pad.mark.visible=!locked||active;
    const fall=clamp(departure/.69,0,1);
    if(active)pad.hinge.scale.setScalar(1-T.MathUtils.smoothstep(departure,.39,.8));
    else pad.hinge.rotation.x=-.14-1.42*fall*fall;
   });
   if(departure>=.81){origin=pos.clone();choose(options[selected]);return false;}
  }else if(exit){
   reveal=Math.min(1,reveal+dt/1.42);
   god.spirit.visible=reveal<1;
   if(god.spirit.visible)god.animate(t,dt,T.MathUtils.smoothstep(reveal,0,1));
   gates.update(t,T.MathUtils.smoothstep(reveal,0,.84));
   if(state.route){
    const {route,routeKey,nodes,go}=state;
    const target=reveal>=.95?gates.nearest(pos,true):null;
    gates.meters(route.update(routeKey,dt,target,id=>go(nodes.find(node=>node.id===id))));
   }
  }
  const action=state.seated?'':exit?(gates.nearest(pos)?'进入传送门':''):state.interact&&canInteract(pos)?({shop:'进入商店',rest:'休息',event:'查看事件'}[type]??'交互'):'';
  const hint=boon&&state.route?(locked?'已选中「'+options[selected].name+'」':'同一赠礼站满约 '+BOON_SECONDS.toFixed(1)+' 秒 · 金色是你，青色是队友'):
   exit&&state.route?ROUTE_HINT:state.committed?'已就位 · 等待队友确认':
   state.peerReady?.()?(action?'队友已就位 · 按 '+interact+' 一起进入':'队友已就位 · 靠近后按 '+interact):
   action?'按 '+interact+' '+action+(state.side&&state.interact?' · 双人确认':''):'';
  prompt.hidden=!hint;
  if(prompt.textContent!==hint)prompt.textContent=hint;
  camera.aspect=aspect;
  const factor=Math.max(1,1.53/aspect);
  const seat=state.seated;
  if(seat)seat.age+=dt;
  const blend=seat?T.MathUtils.smoothstep(seat.age,0,.6):0;
  const focusX=(seat?.bench??0)*blend;
  camera.position.set(focusX, factor*(7.6-4.45*blend),13.15*factor*(1-blend)+(5.6*factor+pos.z)*blend);
  const baseY=boon?1.65:1.03+.62*(1-T.MathUtils.smoothstep(reveal,0,1));
  camera.lookAt(focusX*.79,baseY+(1.65-baseY)*blend,pos.z*blend);
  camera.updateProjectionMatrix();
  return pos.x!==startX||pos.z!==startZ;
 }
 return {scene,camera,show,close,update,sit,ready:textures.ready(),get state(){return state;},
  pause(){held.clear();},
  key(code,down,repeat){
   if(!down){held.delete(code);return;}
   if(!state||state.seated||state.committed||locked||repeat)return;
   if(code==='KeyE'){
    const {player,type,interact,go}=state;
    if(type==='exit'){
     if(state.route)return;
     const target=gates.nearest(player.position);
     if(target)go(target);
    }else if(interact&&canInteract(player.position)){
     if(state.side)state.committed=true;
     held.clear();interact();
    }
   }else held.add(code);
  }
 };
}
