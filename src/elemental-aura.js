import {earthShell} from './earth-shell.js';
import {resonance} from './resonance-fx.js';
import * as THREE from 'three';

const vertexShader=`
 uniform float age;
 attribute float phase;
 void main(){
  float angle=phase*57.599+age*1.35;
  float height=fract(phase+age*.52);
  float radius=.56+sin(height*3.14159265)*.15;
  vec3 offset=vec3(cos(angle)*radius,height*1.46,sin(angle)*radius);
  vec4 viewPosition=modelViewMatrix*vec4(position+offset,1.);
  gl_Position=projectionMatrix*viewPosition;
  gl_PointSize=max(3.,(23.+20.*sin(phase*41.)*sin(phase*41.))/max(1.,-viewPosition.z));
 }`;
const fragmentShader=`
 uniform vec3 tint;
 uniform float opacity;
 void main(){
  vec2 xy=gl_PointCoord-.5;float radius=length(xy);
  gl_FragColor=vec4(tint,opacity*(.14+.68*smoothstep(.27,.41,radius)+.9*(1.-smoothstep(.04,.15,length(xy+vec2(.16,.19)))))*(1.-smoothstep(.42,.5,radius)));
 }`;

export function createElementalAura(scene,player){
 const group=new THREE.Group();
 group.visible=false;
 player.add(group);
 const tide=resonance(group,'water');
 const burst=resonance(scene,'metal');
 const count=24,geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(count*3),3));
 geometry.setAttribute('phase',new THREE.Float32BufferAttribute(Array.from({length:count},(_,i)=>i/count),1));
 const uniforms={age:{value:0},tint:{value:new THREE.Color()},opacity:{value:0}};
 const motes=new THREE.Points(geometry,new THREE.ShaderMaterial({
  uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
 }));
 motes.frustumCulled=false;
 group.add(motes);
 const stone=earthShell(scene);
 const dummy=new THREE.Object3D();
 const vine=new THREE.Group();
 const vineMaterial=new THREE.MeshStandardMaterial({color:'#75974e',roughness:.82});
 const leafMaterial=new THREE.MeshStandardMaterial({color:'#b5d67a',roughness:.69});
 const stem=[];
 for(let i=0;i<=42;i++){
  const t=i/42,angle=t*Math.PI*5,r=.83-t*.25;
  stem.push(new THREE.Vector3(Math.cos(angle)*r,.04+t*.85,Math.sin(angle)*r));
 }
 vine.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stem),42,.033,5),vineMaterial));
 const leaf=new THREE.PlaneGeometry(2,2,2,8);
 const pos=leaf.attributes.position;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i);
  pos.setXYZ(i,x*(1-y*y),y,.55*(1-Math.abs(x))-y*y);
 }
 leaf.computeVertexNormals();
 leafMaterial.side=THREE.DoubleSide;
 const leaves=new THREE.InstancedMesh(leaf,leafMaterial,14);
 for(let i=0;i<leaves.count;i++){
  const index=i*3+2;
  dummy.position.copy(stem[index]);
  dummy.rotation.set(.5,Math.atan2(dummy.position.x,dummy.position.z),i%2?.65:-.65);
  dummy.scale.set(.085,.16,.04);dummy.updateMatrix();leaves.setMatrixAt(i,dummy.matrix);
 }
 vine.add(leaves);vine.visible=false;scene.add(vine);
 const shoots=resonance(scene,'wood');
 return {
  roll:stone.roll,
  update(effect,time,exit){
   const id=effect?.id;
   group.visible=id==='water';burst.root.visible=id==='metal';vine.visible=id==='wood'&&Boolean(effect.target);
   shoots.root.visible=vine.visible;
   const stoneRadius=id==='earth'?effect.stats.radius:
    exit?.elapsed<exit?.stats.crumbleDuration?exit.stats.radius*(1-exit.elapsed/exit.stats.crumbleDuration):0;
   stone.update(player.position,stoneRadius,time);
   if(!effect)return;
   const age=Math.max(0,time-effect.start);
   if(id==='water'){
    const fade=Math.min(1,age*8,Math.max(0,(effect.until-time)*4));
    tide.update(true,age,.89,1.48,fade*.78);
    uniforms.tint.value.set(effect.stats.accent);uniforms.opacity.value=fade*.84;uniforms.age.value=age;
   }else if(id==='metal'){
    const t=Math.min(1,age/effect.stats.duration);
    burst.root.position.set(effect.x,0,effect.z);
    burst.update(true,age,Math.max(.01,effect.stats.radius*(1-(1-t)**2)*1.13),.3+t*1.3,1-t*t);
   }else if(id==='wood'&&effect.target){
    const enemy=effect.target,scale=Math.max(.58,enemy.radius*1.25);
    vine.position.set(enemy.x,0,enemy.z);vine.rotation.y=.18*Math.sin(age*2);
    shoots.root.position.copy(vine.position);
    shoots.update(true,age,scale*1.14,enemy.bodyHeight,.45+.32*Math.cos(age*6.283));
    vine.scale.set(scale,Math.min(1,age*7)*Math.min(2,enemy.bodyHeight)*.7+.001,scale);
   }
  },
 };
}
