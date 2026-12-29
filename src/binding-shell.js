import * as T from 'three';
import {createGpuHealthBar} from './gpu-health-bar.js';

// Reuse the raider's geometry, bone palette and pose. Cracks stay on the surface
// even when the camera orbits. No new skeleton, textures or per-frame readback.
export function createBindingShell(group,health,model){
 const bar=createGpuHealthBar({width:.9,height:.054,fillWidth:.84,fillHeight:.032,background:'#322414',color:'#ffd677'});
 health.add(bar.group);bar.group.position.y=-.085;
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  uniforms:{wear:{value:0},pulse:{value:0}},
  vertexShader:`
   #include <common>
   #include <skinning_pars_vertex>
   varying vec3 vP;
   varying float rim;
   void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec3 n=normalize(transformedNormal);
    vec3 eye=(modelViewMatrix*vec4(transformed,1.)).xyz;
    rim=pow(1.-abs(dot(n,normalize(eye))),2.);
    vP=(modelMatrix*vec4(transformed,1.)).xyz;
    gl_Position=projectionMatrix*vec4(eye+.016*n,1.);
   }`,
  fragmentShader:`
   varying vec3 vP;
   varying float rim;
   uniform float wear,pulse;
   vec2 site(vec2 cell){
    vec3 q=fract(cell.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return .13+.74*fract((q.xx+q.yz)*q.zy);
   }
   void main(){
    vec2 p=vec2(vP.x+.57*vP.z,vP.y-.42*vP.z)*4.8;
    p+=.05*sin(p.yx*8.)+.016*sin(p.yx*25.);
    vec2 cell=floor(p),uv=fract(p),d=vec2(8.);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec2 o=vec2(float(i),float(j));
     vec2 v=o+site(cell+o)-uv;
     float r=dot(v,v);
     d=vec2(min(d.x,r),min(d.y,max(d.x,r)));
    }
    float edge=d.y-d.x;
    float seam=1.-smoothstep(.012,.035+wear*.064,edge);
    seam*=smoothstep(.06,.32,wear+.18+.24*sin(p.y*1.6+p.x));
    float intensity=clamp(rim*1.6+seam+.48*pulse,0.,1.);
    vec3 col=mix(vec3(.55,.19,.018),vec3(1.,.76,.24),intensity);
    col+=vec3(.62,.52,.5)*seam*(.4+wear+pulse);
    gl_FragColor=vec4(col,.24+.72*intensity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const meshes=[];
 model.traverse(m=>{if(m.isMesh)meshes.push(m);});
 const layers=meshes.map(m=>{
  const copy=m.clone(false);
  copy.name='定身壳';copy.material=material;copy.castShadow=false;copy.receiveShadow=false;
  copy.renderOrder=2;copy.frustumCulled=false;m.parent.add(copy);
  return copy;
 });
 const chips=new T.InstancedMesh(new T.TetrahedronGeometry(1),new T.MeshBasicMaterial({
  color:'#ffdc89',transparent:true,depthWrite:false,side:T.DoubleSide
 }),46);
 chips.frustumCulled=false;group.add(chips);
 const pose=new T.Object3D();
 let elapsed=Infinity;
 return (fraction,flash,dt,broken)=>{
  for(const m of layers)m.visible=fraction>0;
  bar.group.visible=fraction>0;bar.setFraction(fraction);
  material.uniforms.wear.value=1-fraction;
  material.uniforms.pulse.value=Math.min(1,flash*7);
  elapsed=broken?0:elapsed+dt;
  chips.visible=elapsed<.52;
  if(!chips.visible)return;
  const t=elapsed;
  chips.material.opacity=1-(t/.52)**2;
  for(let i=0;i<chips.count;i++){
   const a=i*2.4,u=(i*17%47)/47,r=.24+t*(.6+1.7*u);
   pose.position.set(Math.sin(a)*r,.28+(i%11)*.101+(1.5+u)*t-5*t*t,Math.cos(a)*r);
   pose.rotation.set(i+t*11,a+t*7,t*5+i);
   pose.scale.set(.022,.038+.05*u,.012);
   pose.updateMatrix();chips.setMatrixAt(i,pose.matrix);
  }
  chips.instanceMatrix.needsUpdate=true;
 };
}
