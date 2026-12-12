import {useGpuBillboard} from './gpu-billboard.js';
import * as THREE from 'three';
import {ATTACK_STATS} from './battle-values.js';
import {equipmentIconUrl} from './equipment.js';
import {equipmentDefinition} from './equipment-catalog.js';
import {SKILL_STATS} from './skills.js';

const outlines={
 fist:[[-.12,-.13],[-.17,0],[-.14,.12],[-.07,.16],[0,.14],[.07,.16],[.14,.11],[.15,-.02],[.09,-.13],[-.12,-.13]],
 palm:[[-.09,-.15],[-.15,-.02],[-.21,.05],[-.19,.11],[-.12,.08],[-.12,.25],[-.07,.27],[-.04,.10],[-.02,.32],[.03,.32],[.04,.10],[.09,.28],[.14,.26],[.12,.08],[.17,.20],[.21,.17],[.16,-.02],[.09,-.15],[-.09,-.15]],
};
export function skillIconOpacity(elapsed){
 const smooth=t=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u);};
 return smooth(elapsed/.12)*(1-smooth((elapsed-.75)/.25));
}
export function createSkillEffects(scene,model,player,doc,actions){
 const effects=new THREE.Group();effects.name='长臂虚影';effects.userData.cameraOcclusion=false;scene.add(effects);
 const geometry=Object.fromEntries(Object.entries(outlines).map(([name,points])=>{
  const path=new THREE.CurvePath();
  for(let i=1;i<points.length;i++)path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i-1],0),new THREE.Vector3(...points[i],0)));
  const tube=new THREE.TubeGeometry(path,96,.019,8,false);
  const tint=[],color=new THREE.Color(),ivory=new THREE.Color(0xfffadc);
  for(let i=0;i<tube.attributes.position.count;i++){
   const v=tube.attributes.uv.getY(i);
   color.set(0xffad19).lerp(ivory,Math.max(0,Math.sin(v*6.283)));
   tint.push(color.r,color.g,color.b);
  }
  tube.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  return [name,tube];
 }));
 const castUniforms={age:{value:0},tint:{value:new THREE.Color()},shape:{value:0}};
 const cast=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
  uniforms:castUniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
  vertexShader:`
   uniform float age,shape;
   varying vec2 p;varying float fade;
   void main(){
    float i=float(gl_InstanceID),seed=fract(i*.618);
    float f=clamp(age*1.27-seed*.24,0.,1.);
    float a=i*2.39996+f*1.9;
    float r=shape==1.?.68:(shape==2.?1.13-f*.92:.32+.65*f);
    vec3 center=vec3(cos(a)*r,.08+f*(1.+.68*seed),sin(a)*r);
    vec4 eye=modelViewMatrix*vec4(center,1.);
    p=uv*2.-1.;
    fade=sin(f*3.141593);
    eye.xy+=position.xy*fade*(shape==1.?vec2(.32,.36):vec2(.14,.32));
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`
   varying vec2 p;varying float fade;uniform vec3 tint;uniform float shape;
   void main(){
    vec2 q=abs(p);
    float d=shape==1.?abs(max(q.x,dot(q,vec2(.5,.866)))-.7):q.x+.52*q.y;
    float flash=exp(-d*12.);
    gl_FragColor=vec4(tint+vec3(.48*flash),fade*(flash+.43*exp(-d*4.))*(1.-smoothstep(.85,1.,max(q.x,q.y))));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 }),26);
 cast.frustumCulled=false;cast.visible=false;cast.name='skill-activation';player.add(cast);
 const hands=['handL','handR'].map(name=>model.getObjectByName(name));
 const reach={
  reachOrigin:{value:new THREE.Vector3()},
  reachDirection:{value:new THREE.Vector3()},
  reachDistance:{value:0},
 };
 const lines=hands.map(()=>{const line=new THREE.Mesh(geometry.fist,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.95,depthTest:false,depthWrite:false,toneMapped:false}));useGpuBillboard(line,reach);line.renderOrder=40;line.scale.setScalar(1.3);line.visible=false;effects.add(line);return line;});
 const energy=doc.getElementById?.('player-energy'),icons=new Map(),loader=new THREE.TextureLoader();
 const iconUniforms={iconMap:{value:null},iconAge:{value:0},screenSize:{value:new THREE.Vector2(1,1)}};
 const icon=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
  uniforms:iconUniforms,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:`
   uniform vec2 screenSize;
   varying vec2 iconUv;
   void main(){
    iconUv=(uv-.5)*(72./54.)+.5;
    vec4 anchor=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
    anchor.xy+=(position.xy*144.+vec2(0.,54.))*anchor.w/screenSize;
    gl_Position=anchor;
   }`,
  fragmentShader:`
   uniform sampler2D iconMap;
   uniform float iconAge;
   varying vec2 iconUv;
   float iconMask(vec2 p){
    if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return 0.;
    return texture2D(iconMap,p).a;
   }
   void main(){
    vec4 color=texture2D(iconMap,iconUv);
    color.a=iconMask(iconUv);
    float glow=0.;
    for(int i=0;i<8;i++){
     float a=float(i)*.78539816;
     vec2 offset=vec2(cos(a),sin(a))*.105;
     glow+=iconMask(iconUv+offset)*.045;
    }
    float alpha=color.a+glow*(1.-color.a);
    vec3 rgb=(color.rgb*color.a+vec3(1.,.77,.36)*glow*(1.-color.a))/max(.0001,alpha);
    float fade=smoothstep(0.,.12,iconAge)*(1.-smoothstep(.75,1.,iconAge));
    gl_FragColor=vec4(rgb,alpha*fade);
    #include <colorspace_fragment>
   }`,
 }));
 icon.name='技能激活图标';icon.frustumCulled=false;icon.renderOrder=41;icon.visible=false;effects.add(icon);
 icon.onBeforeRender=renderer=>{
  iconUniforms.screenSize.value.set(Math.max(1,renderer.domElement.clientWidth),Math.max(1,renderer.domElement.clientHeight));
 };
 const point=new THREE.Vector3();let iconUntil=0,liftUntil=0,owner;
 const saved=new Map(),restored=new Map(),targets=[];
 const clip=actions.Jump?.getClip();
 for(const name of ['upper_armR','forearmR','handR']){
  const bone=model.getObjectByName(name),track=clip?.tracks.find(t=>t.name===`${name}.quaternion`);
  if(bone&&track)targets.push([bone,new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(clip.duration*.48))]);
 }
 function prepare(){for(const [bone,q] of saved)bone.quaternion.copy(q);saved.clear();}
 function clear(){prepare();iconUntil=liftUntil=0;cast.visible=false;for(const line of lines)line.visible=false;icon.visible=false;energy?.classList.remove('draining-skill');}
 return {lines,prepare,clear,cancelPose(){prepare();liftUntil=0;},
  async preload(renderer,budget){
   for(const id of Object.keys(SKILL_STATS)){
    const texture=await loader.loadAsync(equipmentIconUrl(equipmentDefinition(id).icon));
    texture.colorSpace=THREE.SRGBColorSpace;
    icons.set(id,texture);
    renderer.initTexture(texture);
    await budget.checkpoint();
   }
  },
  update(battle,camera,events,gesture,currentAction,allowLift=true){
   for(const event of events)if(event.type==='skillStarted'){
    castUniforms.tint.value.set(event.id==='shield'?0xbfeaff:event.id==='drain'?0x35baff:0xffb533);
    castUniforms.shape.value=event.id==='shield'?1:event.id==='drain'||event.id==='focus'?2:0;
    iconUntil=battle.time+1;liftUntil=allowLift?battle.time+.22:0;owner=currentAction;
    if(!icons.has(event.id)){
     const texture=loader.load(equipmentIconUrl(equipmentDefinition(event.id).icon));
     texture.colorSpace=THREE.SRGBColorSpace;
     icons.set(event.id,texture);
    }
    iconUniforms.iconMap.value=icons.get(event.id);
   }
   const alive=battle.player.health>0;
   if(alive&&battle.time<liftUntil&&owner===currentAction){
    const weight=Math.min(1,(liftUntil-battle.time)/.12);
    for(const [bone,target] of targets){let q=restored.get(bone);if(!q){q=new THREE.Quaternion();restored.set(bone,q);}q.copy(bone.quaternion);saved.set(bone,q);bone.quaternion.slerp(target,weight);}
   }else liftUntil=0;
   icon.visible=alive&&battle.time<iconUntil;
   cast.visible=icon.visible;
   if(icon.visible){
    castUniforms.age.value=battle.time-(iconUntil-1);
    icon.position.copy(player.position);icon.position.y+=2;
    iconUniforms.iconAge.value=battle.time-(iconUntil-1);
   }
   energy?.classList.toggle('draining-skill',alive&&battle.time<battle.player.drainUntil);
   for(const line of lines)line.visible=false;
   const stats=ATTACK_STATS[gesture?.name];
   if(!alive||battle.time>=battle.player.longarmUntil||!stats||battle.backThrow)return;
   const time=gesture.action.time;
   let hit=-1,nearest=Infinity;
   for(let i=0;i<stats.times.length;i++){const distance=Math.abs(time-stats.times[i]);if(time>=stats.times[i]-.16&&time<=stats.times[i]+.24&&distance<nearest){hit=i;nearest=distance;}}
   if(hit<0)return;
   const palm=['Attack4','CounterWave','RunAttack'].includes(gesture.name),both=['RunAttack','AirAttack'].includes(gesture.name);
   const index=gesture.name==='Attack1'||gesture.name==='Attack3'&&hit%2===0?0:1;
   const heading=player.rotation.y,fx=Math.sin(heading),fz=Math.cos(heading),range=stats.range*battle.attackRangeMultiplier;
   reach.reachOrigin.value.copy(player.position);
   reach.reachDirection.value.set(fx,0,fz);
   reach.reachDistance.value=range;
   player.updateMatrixWorld(true);
   for(let i=0;i<lines.length;i++){
    if(!both&&i!==index||!hands[i])continue;
    hands[i].getWorldPosition(point);
    lines[i].position.copy(point);
    lines[i].geometry=palm?geometry.palm:geometry.fist;
    lines[i].material.opacity=Math.max(.45,.95*(1-Math.abs(time-stats.times[hit])/.32));lines[i].visible=true;
   }
  },
 };
}
