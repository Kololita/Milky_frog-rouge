import * as T from 'three';

// Each line segment is expanded in camera space, keeping the hot filament legible at distance.
export function arcRibbon(parent,capacity,profile=null,whiteCore=.96){
 const geo=new T.PlaneGeometry(2,1);
 const from=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
 const to=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
 geo.setAttribute('arcStart',from);geo.setAttribute('arcEnd',to);
 const taper=new T.InstancedBufferAttribute(new Float32Array(capacity).fill(1),1);
 if(profile)for(let i=0;i<capacity;i++)taper.setX(i,profile(i));
 geo.setAttribute('taper',taper);
 const uniforms={hue:{value:new T.Color()},power:{value:1},width:{value:.08}};
 const mesh=new T.InstancedMesh(geo,new T.ShaderMaterial({
  uniforms,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
  vertexShader:`attribute vec3 arcStart,arcEnd;attribute float taper;uniform float width;varying vec2 v;varying float strength;
   void main(){
    vec4 a=modelViewMatrix*vec4(arcStart,1.),b=modelViewMatrix*vec4(arcEnd,1.);
    vec2 d=b.xy*a.z-a.xy*b.z;
    vec2 dir=d/max(.00001,length(d));
    vec4 eye=mix(a,b,uv.y);
    strength=taper;
    eye.xy+=width*taper*(position.x*vec2(-dir.y,dir.x)-position.y*dir*.09);
    gl_Position=projectionMatrix*eye;v=vec2(position.x,uv.y);
   }`,
  fragmentShader:`uniform vec3 hue;uniform float power;varying vec2 v;varying float strength;
   void main(){
    float d=abs(v.x);
    float edge=smoothstep(0.,.34,min(v.y,1.-v.y));
    float corona=exp(-d*4.6)*(1.-smoothstep(.55,1.,d));
    float core=1.-smoothstep(.018,.09+fwidth(d)*.35,d);
    vec3 tint=mix(hue,vec3(1.),core*${whiteCore.toFixed(2)});
    gl_FragColor=vec4(tint,power*sqrt(strength)*((.22+.46*edge)*corona+(.41+.24*edge)*core));
    #include <colorspace_fragment>
   }`
 }),capacity);
 mesh.visible=false;mesh.frustumCulled=false;parent.add(mesh);
 mesh.userData.draw=(data,n,color,width,power)=>{
  mesh.visible=n>0&&power>0;mesh.count=n;if(!mesh.visible)return;
  for(let i=0;i<n;i++){
   const k=i*6;
   from.setXYZ(i,data[k],data[k+1],data[k+2]);to.setXYZ(i,data[k+3],data[k+4],data[k+5]);
  }
  for(const attr of [from,to]){attr.clearUpdateRanges();attr.addUpdateRange(0,n*3);attr.needsUpdate=true;}
  uniforms.hue.value.set(color);uniforms.width.value=width;uniforms.power.value=power;
 };
 return mesh;
}

export function skyStrike(root,tint){
 const group=new T.Group();root.add(group);group.visible=false;
 const arcs=arcRibbon(group,96,i=>{
  // Two trunk segments, eight fork segments, then two trunk segments per block.
  const j=i%12;
  return j<2||j>=10?1:.64-.062*(j-2);
 }),segments=new Float32Array(96*6);
 // A coloured envelope keeps the flash readable even against a bright waterfall.
 arcs.material.blending=T.NormalBlending;
 const flash=new T.Mesh(new T.PlaneGeometry(3,3),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{age:{value:0},tint:{value:new T.Color(tint)}},
  vertexShader:`varying vec2 p;void main(){p=position.xy;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=p;gl_Position=projectionMatrix*c;}`,
  fragmentShader:`varying vec2 p;uniform float age;uniform vec3 tint;
   void main(){
    float r=length(p),a=atan(p.y,p.x+.0001);
    float star=pow(abs(cos(a*4.+.4)),48.)*.45;
    float glow=exp(-r*4.)+star*exp(-r*2.)+.26*exp(-abs(r-age*4.)*38.);
    gl_FragColor=vec4(tint+vec3(.18),glow*exp(-age*10.)*1.6*(1.-smoothstep(.92,1.48,r)));
    #include <colorspace_fragment>
   }`
 }));
 flash.frustumCulled=false;group.add(flash);
 let frame=-1;
 group.userData.pulse=(age,time)=>{
  flash.material.uniforms.age.value=age;
  const tick=Math.floor(time*21);
  if(tick!==frame){
   frame=tick;
   let n=0;
   const rnd=i=>Math.sin(i*127.1+tick*53.4)*.5;
   function segment(x,y,z,X,Y,Z){
    segments[n++]=x;segments[n++]=y;segments[n++]=z;segments[n++]=X;segments[n++]=Y;segments[n++]=Z;
   }
   let x=0,y=0,z=0;
   for(let i=1;i<=32;i++){
    const X=.42*Math.sin(i*.54)+rnd(i)*.49,Y=i*.29,Z=.28*Math.sin(i*.81)+rnd(i+73)*.43;
    segment(x,y,z,X,Y,Z);x=X;y=Y;z=Z;
    if(i%4===2){
     let bx=x,by=y,bz=z;
     for(let j=0;j<8;j++){
      const xx=bx+(i%8===2?1:-1)*(.13+.21*rnd(i+j)),yy=by-.12+rnd(j+i*3)*.25,zz=bz+rnd(i*7+j)*.39;
      segment(bx,by,bz,xx,yy,zz);bx=xx;by=yy;bz=zz;
     }
    }
   }
   arcs.userData.draw(segments,n/6,tint,.235,1);
  }
  arcs.material.uniforms.power.value=(1-T.MathUtils.smoothstep(age,.08,.32))*(1.45+.42*Math.cos(age*61));
 };
 return group;
}
