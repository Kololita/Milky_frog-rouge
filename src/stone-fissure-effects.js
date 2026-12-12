import * as THREE from 'three';

let waterMaps;
function getWaterMaps(){
 if(!waterMaps){
  const loader=typeof document==='undefined'?{load:()=>new THREE.Texture()}:new THREE.TextureLoader();
  const panorama=loader.load('./textures/stone-platform/prairie.webp');
  const slate=loader.load('./textures/stone-platform/slate.webp');
  for(const map of [panorama,slate])map.colorSpace=THREE.SRGBColorSpace;
  panorama.wrapS=THREE.MirroredRepeatWrapping;
  slate.wrapS=slate.wrapT=THREE.RepeatWrapping;
  waterMaps={panorama:{value:panorama},slate:{value:slate}};
 }
 return waterMaps;
}

export const FAULT_OPEN_SPEED=21;
const HALF_WIDTH=.55;
const RIM_BLEND=.95;
export const faultCenter=(z,half)=>{
 const blend=THREE.MathUtils.smoothstep(half-Math.abs(z),0,RIM_BLEND);
 return (.21*Math.sin(1.8*z+.8*Math.cos(2.7*z))+.12*Math.sin(5.6*z)+.046*Math.cos(13.1*z))*blend;
};
export const faultWidth=z=>HALF_WIDTH+.09*Math.sin(4.7*z)+.07*Math.cos(8.2*z);
export const faultShapeGLSL=`
 float faultCenter(float z,float halfSpan){
  return (.21*sin(1.8*z+.8*cos(2.7*z))+.12*sin(5.6*z)+.046*cos(13.1*z))*smoothstep(0.,${RIM_BLEND},halfSpan-abs(z));
 }
 float faultWidth(float z){return ${HALF_WIDTH}+.09*sin(4.7*z)+.07*cos(8.2*z);}
`;
export const faultPathGLSL=`
 uniform vec3 faultSize;
 ${faultShapeGLSL}
 float seam(float z){return faultCenter(z*faultSize.y,faultSize.y*.5)/faultSize.x;}
 float distanceFromImpact(float z){return abs(z*faultSize.y-faultSize.z);}
`;
// Water escapes through local vents along the fracture.
export function addRuptureVolume(parent,time,delay,faultSize){
 const uniforms={time,delay,faultSize,...getWaterMaps()};

 {
  const jetGeometry=new THREE.CylinderGeometry(1,1,1,8,20,true);
  const count=156;
  const seeds=new Float32Array(count*4);
  for(let i=0;i<count;i++){
   const vent=Math.floor(i/6);
   seeds.set([(vent+.5+.28*Math.sin(vent*35.7))/26-.5,
    (i*.618034)%1,(i*.754878)%1,(i*.414214)%1],i*4);
  }
  jetGeometry.setAttribute('vent',new THREE.InstancedBufferAttribute(seeds,4));
  const sheet=new THREE.InstancedMesh(jetGeometry,new THREE.ShaderMaterial({
   side:THREE.DoubleSide,transparent:true,depthWrite:false,uniforms,
   vertexShader:`uniform float time,delay;attribute vec4 vent;varying vec2 v;varying float strength;varying vec3 world;
   ${faultPathGLSL}
   void main(){
    float z=vent.x+(vent.w-.5)*.018;
    float age=time-delay-distanceFromImpact(z)/85.-vent.y*.045;
    float flight=max(0.,age-(1.-uv.y)*(.22+.18*vent.w));
    float speed=5.2+vent.z*4.75;
    float height=max(0.,flight*(speed-14.*flight))*smoothstep(.0,.4,uv.y);
    float azimuth=6.28318*vent.y;
    float whirl=uv.y*19.-time*22.+azimuth;
    float radius=(.065+.135*vent.w)*(1.-.28*uv.y)*(.84+.16*sin(whirl)+.17*cos(whirl*2.3));
    azimuth+=.18*sin(whirl*.63)+.09*cos(whirl*1.3);
    radius*=smoothstep(0.,.035,flight)*(1.-smoothstep(.91,1.,uv.y));
    float spread=flight*(1.2+vent.z*1.8)*uv.y+.21*(vent.w-.5);
     vec3 pt=vec3(seam(z)+(spread*cos(azimuth)+position.x*radius)/faultSize.x,height-.63*pow(1.-uv.y,3.),
                 z+(spread*sin(azimuth)+position.z*radius)/faultSize.y);
    v=vec2(z+.5+position.x*.002,uv.y);
    strength=smoothstep(0.,.013,height)*(1.-smoothstep(.28,.5,time-delay));
    world=(modelMatrix*vec4(pt,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
   fragmentShader:`uniform float time;uniform sampler2D panorama,slate;
    varying vec2 v;varying float strength;varying vec3 world;
    void main(){
     if(strength<.005)discard;
     float fold=sin(v.x*237.+3.*sin(v.x*91.+v.y*4.)-v.y*9.+time*12.);
     vec3 n=normalize(cross(dFdx(world),dFdy(world)));
     vec3 eye=normalize(cameraPosition-world);
     n=faceforward(n,-eye,n);
     n=normalize(n+vec3(.09*fold,.045*sin(v.y*16.+v.x*51.),.065*fold));
     vec3 ray=reflect(-eye,n);
     vec3 sky=texture2D(panorama,vec2(fract((atan(ray.x,ray.z)-.68)/6.2831853)*4.,clamp(.5+ray.y,.01,.99))).rgb;
     vec3 bed=texture2D(slate,world.xz/8.+n.xz*.045).rgb;
     float fresnel=.025+.975*pow(1.-clamp(dot(eye,n),0.,1.),5.);
     float foam=texture2D(slate,world.xz*.72+vec2(world.y*.55-time*1.2,v.x*5.)).r;
     float froth=smoothstep(.52,1.,v.y+.19*fold+.19*sin(v.x*519.-time*17.)+foam*.6);
     float breakup=texture2D(slate,world.xz*1.7+vec2(world.y*.44,world.y-time*2.)).r;
     float holes=smoothstep(.28,.85,v.y)*smoothstep(.04,.36,breakup+.23*fold);
     float crest=1.-smoothstep(.58,1.,v.y+.12*fold);
     vec3 liquid=mix(bed*vec3(.61,.78,.79)+vec3(.045,.115,.14),sky,.34+.66*fresnel);
     liquid+=vec3(1.,.74,.43)*pow(max(0.,dot(ray,normalize(vec3(-12.,4.6,6.)))),50.)*2.;
     gl_FragColor=vec4(mix(liquid,vec3(.76,.79,.76),froth*.84),strength*(.22+.28*fresnel+.23*froth)*(1.-holes)*crest);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  }),count);
  sheet.frustumCulled=false;parent.add(sheet);
 }
 // Fine entrained spray lingers around the crests after the dense jets fall.
 const mistGeometry=new THREE.BufferGeometry();
 const mistSeeds=[];
 for(let i=0;i<210;i++)mistSeeds.push((i*.618034)%1,(i*.754878)%1,(i*.414214)%1);
 mistGeometry.setAttribute('position',new THREE.Float32BufferAttribute(mistSeeds,3));
 const mist=new THREE.Points(mistGeometry,new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms,
  vertexShader:`uniform float time,delay;varying float density,phase;
   ${faultPathGLSL}
   void main(){
    float vent=floor(position.x*26.);
    float z=(vent+.5+.28*sin(vent*35.7))/26.-.5;
    float t=max(0.,time-delay-.045-distanceFromImpact(z)/85.-position.y*.13);
    phase=position.z*36.;
    float h=t*(4.4+2.6*position.y-7.*t);
    vec3 pt=vec3(seam(z)+t*2.*cos(phase)/faultSize.x,max(0.,h),z+t*1.76*sin(phase)/faultSize.y);
    vec4 eye=modelViewMatrix*vec4(pt,1.);
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp((80.+t*360.)/max(1.,-eye.z),1.,84.);
    density=smoothstep(.0,.1,t)*(1.-smoothstep(.22,.45,t))*(1.-smoothstep(.34,.5,time-delay));
   }`,
  fragmentShader:`varying float density,phase;
   void main(){
    vec2 q=2.*gl_PointCoord-1.;
    float grain=.5+.5*sin(q.x*9.+phase+2.*sin(q.y*6.-phase));
    float wisps=(1.-smoothstep(.16,1.,length(q)+.16*grain))*grain;
    gl_FragColor=vec4(.84,.84,.80,.19*wisps*density);
   }`
 }));
 mist.frustumCulled=false;parent.add(mist);
 // A short, low plume of mineral dust follows the moving fracture tip.
 const dust=new THREE.Points(mistGeometry,new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms,
  vertexShader:`uniform float time; varying float alpha,seed;
   ${faultPathGLSL}
   void main(){
    float z=position.x-.5;
    float t=max(0.,time-distanceFromImpact(z)/${FAULT_OPEN_SPEED.toFixed(1)}-position.y*.055);
    float side=sign(position.z-.5);
    seed=position.y*31.;
    float drift=(faultWidth(z*faultSize.y)+t*(.35+position.y*1.3))*side;
    vec4 eye=modelViewMatrix*vec4(seam(z)+drift/faultSize.x,t*(.4+position.z*.82),z,1.);
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp((58.+t*430.)/max(1.,-eye.z),1.,112.);
    alpha=.32*smoothstep(0.,.035,t)*(1.-smoothstep(.075,.48,t))*(1.-smoothstep(.92,1.1,time));
   }`,
  fragmentShader:`varying float alpha,seed;
   void main(){
    vec2 q=2.*gl_PointCoord-1.;
    float billow=sin(7.*q.x+seed+sin(q.y*8.))*cos(q.y*6.-seed);
    gl_FragColor=vec4(.61,.57,.49,alpha*(1.-smoothstep(.08,1.,length(q)+billow*.12))*(.76+.24*billow));
   }`
 }));
 dust.frustumCulled=false;parent.add(dust);
 const rockGeometry=new THREE.IcosahedronGeometry(1,0);

 const count=168;
 const seeds=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  seeds.set([(i+.5+.38*Math.sin(i*53.))/count-.5,i%2?1:-1,(i*.618034)%1,(i*.414214)%1],i*4);
 }
 rockGeometry.setAttribute('chip',new THREE.InstancedBufferAttribute(seeds,4));
 const rocks=new THREE.InstancedMesh(rockGeometry,new THREE.ShaderMaterial({
  uniforms,vertexShader:`attribute vec4 chip;uniform float time;varying vec3 world;
   ${faultPathGLSL}
   mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
   void main(){
    float z=chip.x;
    float t=max(0.,time-distanceFromImpact(z)/${FAULT_OPEN_SPEED.toFixed(1)}-.028*chip.w);
    float size=.026+.15*chip.z*chip.z;
    float speed=1.2+2.25*chip.w;
    float flight=min(t,speed/7.);
    float bounce=clamp(t-flight,0.,speed*.034);
    float height=flight*(speed-7.*flight)+bounce*(.238*speed-7.*bounce);
    float spin=chip.y*(flight+bounce)*(6.+12.*chip.z);
    vec3 shard=position*vec3(1.,.36+.35*chip.w,1.42)*size;
    shard.xy=turn(spin+chip.w*17.)*shard.xy;
    shard.xz=turn(chip.z*25.+spin*.4)*shard.xz;
    float spread=(flight+.45*bounce)*(.3+chip.z*1.2);
    float x=chip.y*(faultWidth(z*faultSize.y)+spread);
    vec3 pt=vec3(seam(z)+(x+shard.x)/faultSize.x,height+shard.y-.36*(1.-smoothstep(0.,.045,t))
       -.38*smoothstep(.84,1.09,time),z+(shard.z+spread*(chip.w-.5))/faultSize.y);
    world=(modelMatrix*vec4(pt,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
  fragmentShader:`uniform sampler2D slate;varying vec3 world;
   void main(){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 stone=texture2D(slate,world.xz*.48+world.y*.21).rgb;
    gl_FragColor=vec4(stone*vec3(.81,.72,.60)*(.38+.91*max(0.,dot(n,normalize(vec3(-.65,.75,.32))))),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 }),count);
 rocks.frustumCulled=false;
 parent.add(rocks);
}
