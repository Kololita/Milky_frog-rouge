import * as T from 'three';

// One shared, periodic two-channel noise tile. Keeping the long fall in
// object coordinates avoids a UV seam on the side of the spout.
function noiseTile(){
 const n=128,bytes=new Uint8Array(n*n*2);
 let seed=0x4f74;
 for(let i=0;i<bytes.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  bytes[i]=seed>>>24;
 }
 const t=new T.DataTexture(bytes,n,n,T.RGFormat);
 t.wrapS=t.wrapT=T.RepeatWrapping;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
 t.generateMipmaps=true;t.needsUpdate=true;
 return t;
}

const heat=`
 uniform sampler2D grain;
 uniform float clock;
 varying vec3 point;
 vec2 noiseAt(vec2 p){return texture2D(grain,p/128.).rg-.5;}
 vec3 temperature(float h){
  vec3 c=mix(vec3(.029,.009,.005),vec3(.52,.021,.001),smoothstep(.08,.51,h));
  c=mix(c,vec3(1.18,.22,.004),smoothstep(.46,.79,h));
  return mix(c,vec3(1.65,.96,.27),smoothstep(.72,1.12,h));
 }
`;
const finish=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`;
const poolVertex=`
 uniform float clock;
 varying vec3 point;
 void main(){
  point=position;
  float r=length(point.xz);
  float waves=sin(12.*r-6.5*clock)+.38*sin(17.*r-10.*clock+point.x*3.);
  point.y+=.032*waves*exp(-r*1.44)+.082*exp(-r*r*6.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
 }`;
const poolFragment=heat+`
 void main(){
  vec2 p=point.xz;
  float r=length(p);
  vec2 dir=p/max(.01,r);
  // The incandescent centre pushes a darker skin towards the bricks.
  vec2 drift=vec2(r-.24*clock,dot(p,vec2(.49,.63))+.041*clock);
  vec2 warp=noiseAt(drift*2.6);
  vec2 q=p*3.8+warp*.56;
  q+=noiseAt(q*2.+clock*.21)*.23;
  vec2 grit=noiseAt(q*8.+warp+clock*.15);
  vec2 fine=noiseAt(q*22.+grit+.17*clock);
  q+=.14*grit+.057*fine;
  float sulphur=noiseAt(q+dir*.18*sin(clock*.77)).x;
  float vein=abs(sulphur+.29*noiseAt(q*2.35).y);
  float skin=smoothstep(.029,.164,vein+.065*grit.y)*smoothstep(.32,1.84,r+.24*warp.y);
  float ripple=sin(r*14.-clock*7.+warp.x*1.4);
  float heat=.78-.55*skin-.14*r/2.24+.19*warp.x+.10*exp(-r)*ripple;
  heat+=(.16*grit.y+.105*fine.x)*(.34+skin);
  heat+=.235*exp(-r*r*3.4)+.087*(1.-smoothstep(.012,.064,vein));
  vec3 crust=vec3(.026,.017,.015)*(.95+.73*grit.x+.33*fine.y);
  gl_FragColor=vec4(mix(crust,temperature(heat),smoothstep(.075,.38,heat)),1.);
  ${finish}
 }`;

// Under gravity v² = v0² + 2 g d. Keep cross-section times v
// approximately constant. The travel time drives the moving hot streaks.
const streamVertex=`
 uniform float clock;
 varying vec3 point;
 varying float phase;
 void main(){
  float d=2.92*(1.-uv.y);
  float speed=sqrt(4.+19.62*d);
  phase=clock-(speed-2.)/9.81;
  vec2 dir=normalize(position.xz);
  float angle=atan(dir.y,dir.x);
  float r=.224*sqrt(2./speed);
  r*=1.+.065*sin(phase*13.)+.042*cos(angle*5.+phase*17.);
  r+=.122*smoothstep(2.68,2.92,d);
  vec2 drift=d*.007*vec2(sin(phase*7.),cos(phase*5.));
  point=vec3(dir.x*r+drift.x,position.y,dir.y*r+drift.y);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
 }`;
const streamFragment=heat+`
 varying float phase;
 void main(){
  vec2 u=normalize(point.xz);
  vec2 streak=noiseAt(vec2(dot(u,vec2(3.4,1.7)),phase*4.1));
  vec2 swirl=noiseAt(vec2(dot(u,vec2(-4.1,5.2))+streak.x*.41,phase*9.));
  float fleck=noiseAt(vec2(dot(u,vec2(13.,9.)),phase*26.)+swirl).x;
  float hot=.81+.43*streak.y+.27*swirl.x+.145*fleck+.06*sin(phase*15.);
  hot+=.19*smoothstep(1.06,1.44,-point.y);
  gl_FragColor=vec4(temperature(hot),1.);
  ${finish}
 }`;

// A single indexed mesh of small teardrops. The base height of each arc
// is hidden under the surface, so recycling does not leave a floating drop.
function droplets(clock){
 const xyz=[],params=[],index=[];
 for(let i=0;i<42;i++){
  const start=xyz.length/3;
  for(const [x,y,z] of [[0,1.4,0],[0,-1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]]){
   xyz.push(x,y,z);params.push(i*2.399963,i*.618034%1,i*.37673%1);
  }
  for(let j=0;j<4;j++){
   const a=start+2+j,b=start+2+(j+1)%4;
   index.push(start,b,a,start+1,a,b);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 g.setAttribute('arc',new T.Float32BufferAttribute(params,3));g.setIndex(index);
 g.boundingSphere=new T.Sphere(new T.Vector3(),1.6);
 const material=new T.ShaderMaterial({uniforms:{clock},vertexShader:`
  attribute vec3 arc;
  uniform float clock;
  varying float glow;
  void main(){
   float lift=1.04+2.24*arc.z;
   float life=2.*lift/9.81;
   float t=fract(clock/(life+.33+arc.y*.53)+arc.y)*(life+.33+arc.y*.53);
   float a=arc.x+.18*sin(clock*2.+arc.x);
   float radius=.18+t*(.69+arc.y*1.16);
   vec3 p=vec3(cos(a)*radius,t*(lift-4.905*t)-.026,sin(a)*radius);
   p+=position*(.009+.022*arc.z);
   glow=clamp(1.-t/life,.0,1.);
   if(t>life)p.y=-.1;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`,fragmentShader:`
   varying float glow;
   void main(){
    gl_FragColor=vec4(1.4,.105+.67*glow,.012+.12*glow,1.);
    ${finish}
   }`});
 const m=new T.Mesh(g,material);m.name='molten-splash';m.position.y=.68;
 return m;
}

export function moltenParts(clock){
 const uniforms={clock,grain:{value:noiseTile()}};
 const pool=new T.Mesh(new T.RingGeometry(.001,2.24,72,30).rotateX(-Math.PI/2),
  new T.ShaderMaterial({uniforms,vertexShader:poolVertex,fragmentShader:poolFragment}));
 pool.position.y=.68;pool.name='low-molten-reservoir';
 const feed=new T.Mesh(new T.CylinderGeometry(.23,.23,2.92,20,36,true),
  new T.ShaderMaterial({uniforms,vertexShader:streamVertex,fragmentShader:streamFragment}));
 feed.position.y=2.14;feed.name='continuous-molten-inflow';
 return [pool,feed,droplets(clock)];
}
