import * as THREE from 'three';

// A continuous pair of torn water sheets follows the same seam as the ground decal.
export function addRuptureVolume(parent,time,delay){
 const uniforms={time,delay};
 const path='float seam(float z){return .13*sin(z*96.)+.055*sin(z*241.);}';
 for(const side of [-1,1]){
  const sheet=new THREE.Mesh(new THREE.PlaneGeometry(1,1,160,6),new THREE.ShaderMaterial({
   side:THREE.DoubleSide,transparent:true,depthWrite:false,uniforms,
   vertexShader:`uniform float time,delay;varying vec2 v;varying float strength;
   ${path}
   void main(){v=uv;float z=uv.x-.5;float age=time-delay-abs(z)*.14;
    float crest=.95+.32*sin(z*79.)+.24*cos(z*157.);
    float h=max(0.,age*(7.-13.*age))*crest;
    strength=smoothstep(0.,.06,age)*(1.-smoothstep(.34,.53,age));
    vec3 pt=vec3(seam(z)+${side.toFixed(1)}*(.012+uv.y*uv.y*h*.16),uv.y*h,z);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);}`,
   fragmentShader:`uniform float time;varying vec2 v;varying float strength;
    void main(){float striation=.5+.5*sin(v.x*371.+sin(v.x*143.+v.y*4.)*3.-time*8.);
     float foam=smoothstep(.76,1.,v.y+.10*striation);
     vec3 water=mix(vec3(.045,.29,.33),vec3(.44,.79,.81),striation);
     gl_FragColor=vec4(mix(water,vec3(.90,.98,1.),foam),strength*(.36+.27*striation+.28*foam));}`
  }));
  sheet.frustumCulled=false;parent.add(sheet);
 }
 const rockGeometry=new THREE.IcosahedronGeometry(1,0);
 const rocks=new THREE.InstancedMesh(rockGeometry,new THREE.MeshStandardMaterial({color:0x514c43,roughness:.82,flatShading:true}),80);
 const transform=new THREE.Object3D();
 rocks.frustumCulled=false;
 for(let i=0;i<rocks.count;i++){
  const z=(i+.5)/rocks.count-.5,side=i%2?1:-1;
  transform.position.set(.13*Math.sin(z*96)+.055*Math.sin(z*241)+side*.012,0,z);
  transform.scale.set(.045+(i%7)*.006,.015+(i%5)*.006,.004+(i%3)*.002);
  transform.rotation.set(i*.83,i*.17,i*.35);transform.updateMatrix();rocks.setMatrixAt(i,transform.matrix);
 }
 const sides=Float32Array.from({length:rocks.count},(_,i)=>i%2?1:-1);
 rockGeometry.setAttribute('bankSide',new THREE.InstancedBufferAttribute(sides,1));
 rocks.material.onBeforeCompile=shader=>{
  shader.uniforms.ruptureTime=time;
  shader.vertexShader='attribute float bankSide; uniform float ruptureTime;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   float age=ruptureTime-abs(instanceMatrix[3].z)*.64;
   float opening=smoothstep(0.,.13,age)*(1.-smoothstep(.86,1.1,ruptureTime));
   transformed*=opening;
   #include <project_vertex>
   mvPosition+=modelViewMatrix*vec4(bankSide*.13*opening,.008*opening,0.,0.);
   gl_Position=projectionMatrix*mvPosition;`);
 };
 parent.add(rocks);
}
