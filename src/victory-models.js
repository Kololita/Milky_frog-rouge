import * as T from 'three';
import {modelParts,surface,lathe} from './celestial-model.js';

const tau=2*Math.PI;
// A raised lip catches light as each coin tumbles.
export const coinGeometry=()=>lathe([[0,-.012],[.071,-.012],[.071,-.016],[.078,-.016],[.08,-.013],
 [.08,.013],[.078,.016],[.071,.016],[.071,.012],[.032,.012],[.026,.016],[.014,.016],[.014,.012],[0,.012]],20);

const bronze=surface('#a65b25',.45,.39);
const gold=surface('#ffbd55',.47,.28,{emissive:0x321402});
const ink=surface('#172c31',.31,.45);
const jade=surface('#39d5c6',.2,.2,{emissive:0x00d5ba,emissiveIntensity:.91});
const lacquer=surface('#841815',.18,.32);
const velvet=surface('#4f1318',0,.92);

function sparks(parent,count,color,radius,height){
 const positions=[];
 for(let i=0;i<count;i++)positions.push(i*2.39996,(i*.75487)%1,(i*.31831)%1);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const m=new T.ShaderMaterial({
  uniforms:{clock:{value:0},span:{value:new T.Vector2(radius,height)},tint:{value:new T.Color(color)}},
  depthWrite:false,transparent:true,blending:T.AdditiveBlending,
  vertexShader:`uniform float clock;uniform vec2 span;varying float power;
   void main(){
    float t=fract(position.y+clock*(.23+.17*position.z));
    float a=position.x+clock*.48+t*.64;
    vec3 p=vec3(cos(a)*span.x*(.52+.53*position.z),t*span.y,sin(a)*span.x*.49);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    power=sin(t*3.14159)*(.65+.35*sin(clock*6.+position.x));
    gl_PointSize=clamp((12.+52.*position.z)/max(.2,gl_Position.w),1.,36.);
   }`,
  fragmentShader:`varying float power;uniform vec3 tint;
   void main(){
    vec2 q=gl_PointCoord-.5;
    float d=length(q);
    float rays=exp(-80.*min(abs(q.x),abs(q.y)))*(1.-smoothstep(.0,.5,d));
    gl_FragColor=vec4(tint,power*(exp(-54.*d*d)+rays));
    #include <colorspace_fragment>
   }`
 });
 const dust=new T.Points(g,m);dust.frustumCulled=false;parent.add(dust);
 return dust;
}
function aura(parent,color,w,d){
 const m=new T.ShaderMaterial({
  uniforms:{tint:{value:new T.Color(color)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform vec3 tint;void main(){
   gl_FragColor=vec4(tint,.56*pow(max(0.,1.-dot(p,p)),3.));
   #include <colorspace_fragment>
  }`
 });
 const glow=new T.Mesh(new T.PlaneGeometry(w,d),m);
 glow.rotation.x=-Math.PI/2;glow.position.y=.026;
 parent.add(glow);return glow;
}

export function treasureChest(chest,lid,textures){
 chest.name='双凤星匣';lid.name='星匣铰盖';
 const art=textures.load('phoenix');
 const enamel=surface('#ffffff',.15,.42,{map:art,bumpMap:art,bumpScale:.007});
 const body=modelParts(),cap=modelParts();
 const rim=lathe([[0,-.012],[.08,-.012],[.08,.016],[.069,.016],[.069,.009],[0,.009]],12);
 const stud=new T.SphereGeometry(.021,10,6);
 const boss=(target,x,y,z,r)=>target.part(gold,new T.CylinderGeometry(r,r,.025,24).rotateX(Math.PI/2),x,y,z);
 body.box(ink,1.41,.12,.94,0,.128,0,.032);
 body.box(gold,1.43,.04,.96,0,.184,0,.016);
 body.box(velvet,1.26,.09,.78,0,.27,0,.012);
 for(const s of [-1,1]){
  body.box(lacquer,1.35,.405,.062,0,.39,s*.414,.015);
  body.part(enamel,new T.PlaneGeometry(1.105,.34).rotateY(s>0?0:Math.PI),0,.366,s*.447);
  body.box(gold,1.415,.041,.064,0,.558,s*.44,.012);
  body.box(bronze,1.39,.046,.076,0,.596,s*.425,.012);
  body.box(lacquer,.07,.42,.8,s*.643,.39,0,.012);
  body.box(gold,.081,.05,.86,s*.662,.56,0,.014);
  body.box(bronze,.071,.045,.84,s*.657,.596,0);
  body.part(gold,new T.TorusGeometry(.111,.018,8,28).rotateY(Math.PI/2),s*.708,.348,0);
  body.part(bronze,new T.CylinderGeometry(.061,.064,.073,12).rotateZ(Math.PI/2),s*.699,.452,0);
  for(const t of [-1,1]){
   const x=s*.612,z=t*.405;
   body.box(bronze,.143,.392,.121,x,.371,z,.018);
   body.box(gold,.074,.395,.135,x,.372,z,.012);
   body.box(ink,.19,.12,.18,x,.07,z,.024);
   body.box(gold,.2,.037,.19,x,.074,z,.01);
   for(const y of [.242,.366,.49])body.part(ink,stud.clone(),x,y,t*.472);
  }
  body.part(bronze,new T.CylinderGeometry(.044,.044,.28,12).rotateZ(Math.PI/2),.46*s,.623,-.446);
 }
 // A barrel vault with its axis parallel to the hinge. All fittings rotate with it.
 chest.add(lid);lid.position.set(0,.625,-.44);
 cap.box(ink,1.4,.063,.94,0,.034,.44,.017);
 cap.box(gold,1.43,.032,.963,0,.069,.44,.009);
 const vault=(w,r,h)=>new T.CylinderGeometry(r,r,w,40,1,false,-Math.PI/2,Math.PI)
  .rotateZ(Math.PI/2).rotateX(-Math.PI/2).scale(1,h/r,1);
 cap.part(lacquer,vault(1.36,.47,.306),0,.081,.44);
 for(const x of [-.632,-.51,.51,.632]){
  cap.part(bronze,vault(.074,.483,.324),x,.081,.44);
  cap.part(gold,vault(.037,.491,.333),x,.081,.44);
  for(let k=1;k<=7;k++){
   const a=k*Math.PI/8;
   cap.part(gold,stud.clone(),x,.082+.337*Math.sin(a),.44+.492*Math.cos(a));
  }
 }
 // Wrap the phoenix inlay along the front slope, keeping the gilded border clear.
 const curved=new T.PlaneGeometry(.942,.36,1,24),pos=curved.attributes.position;
 for(let i=0;i<pos.count;i++){
  const angle=.08+curved.attributes.uv.getY(i)*1.11;
  pos.setXYZ(i,pos.getX(i),.081+.311*Math.sin(angle),.44+.475*Math.cos(angle));
 }
 curved.computeVertexNormals();cap.part(enamel,curved);
 for(const sx of [-1,1]){
  cap.part(gold,new T.TorusGeometry(.126,.012,6,36).rotateY(Math.PI/2),sx*.685,.20,.44);
  cap.part(jade,new T.OctahedronGeometry(.103).scale(.42,1,.78),sx*.692,.20,.44);
 }
 cap.box(bronze,.144,.244,.057,0,.034,.943,.021);
 boss(cap,0,-.034,.983,.113);
 cap.ring(ink,.084,.014,0,-.034,1.001);
 cap.part(jade,new T.OctahedronGeometry(.081).scale(.78,1,.56),0,-.034,1.012);
 cap.box(velvet,1.21,.013,.784,0,-.002,.44);
 cap.part(enamel,new T.PlaneGeometry(1.16,.45).rotateX(Math.PI/2),0,-.013,.44);
 for(const x of [-.584,.584])cap.box(gold,.016,.014,.75,x,-.012,.44);
 for(const z of [.071,.809])cap.box(gold,1.19,.015,.016,0,-.012,z);
 // Gold piled below the rim leaves clearance for the lid.
 for(let i=0;i<68;i++){
  const x=.98*((i*.618034)%1-.5),z=.6*((i*.414214)%1-.5);
  const y=.465+.068*Math.cos(x*3)*Math.cos(z*4)+.032*Math.sin(i*11);
  body.part(i%4?gold:bronze,rim.clone().rotateX(.25*Math.cos(i)).rotateZ(.26*Math.sin(i)),x,y,z);
 }
 body.build(chest,'漆木箱身');cap.build(lid,'拱顶与玉锁');
 const pool=aura(chest,0xffad26,1.5,1.04);pool.position.y=.601;
 const glints=sparks(chest,40,0xffc767,.69,1.27);glints.position.y=.48;
 const auraMesh=aura(chest,0xff9834,2.8,2.12);
 return (time,claimed)=>{
  pool.visible=lid.rotation.x<-.15;glints.material.uniforms.clock.value=time;glints.visible=auraMesh.visible=!claimed;
 };
}

export function starGate(portal,textures){
 const ring=textures.load('gate'),frame=modelParts();
 const etched=surface('#ffffff',.24,.42,{map:ring,bumpMap:ring,bumpScale:.018});
 const center=1.15;
 frame.part(ink,lathe([[0,0],[.97,0],[.97,.05],[.92,.09],[.86,.11],[.86,.155],[.80,.196],[0,.196]],64));
 for(const r of [.63,.764,.83]){
  frame.part(r===.764?jade:gold,new T.TorusGeometry(r,.009,6,80).rotateX(Math.PI/2),0,.195,0);
 }
 for(let i=0;i<32;i++){
  const a=i*tau/32;
  frame.part(i%4?bronze:gold,new T.BoxGeometry(.014,.012,i%4?.048:.108).translate(0,.202,.708).rotateY(a));
 }
 frame.part(gold,lathe([[.928,.062],[.929,.086],[.88,.104],[.88,.112]],64));
 for(const x of [-.67,.67]){
  frame.box(ink,.25,.27,.42,x,.239,0,.035);
  frame.box(bronze,.28,.055,.45,x,.33,0,.016);
  frame.part(gold,new T.OctahedronGeometry(.096).scale(1,1.35,1),x,.248,.194);
 }
 frame.part(ink,lathe([[.779,-.074],[1.088,-.074],[1.088,.074],[.779,.074],[.779,-.074]],128).rotateX(Math.PI/2),0,center,0);
 for(const side of [-1,1]){
  const face=new T.RingGeometry(.78,1.08,144);
  const uv=face.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5+(uv.getX(i)-.5)*.989,.503+(uv.getY(i)-.5)*.987);
  frame.part(etched,face.rotateY(side>0?0:Math.PI),0,center,side*.076);
  for(const r of [.78,1.081])frame.ring(gold,r,.017,0,center,.077*side,128);
  frame.ring(jade,.751,.009,0,center,.046*side,128);
  for(let j=0;j<8;j++){
   const a=j*tau/8;
   frame.part(jade,new T.OctahedronGeometry(.055).scale(.72,1,.60).rotateZ(-a),.92*Math.sin(a),center+.92*Math.cos(a),side*.081);
  }
 }
 frame.ring(bronze,1.077,.04,0,center,0,128);
 frame.build(portal,'双面星轨门框');
 const clock={value:0};
 const gate=new T.Mesh(new T.CircleGeometry(.784,128),new T.ShaderMaterial({
  uniforms:{clock,routeTint:{value:new T.Color(0x6df7fb)}},side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float clock;uniform vec3 routeTint;varying vec2 p;
   float hash(vec2 x){vec3 q=fract(x.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float noise(vec2 x){
    vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   void main(){
    float r=length(p),a=atan(p.y,p.x+.00001),t=clock*.54;
    float angle=a+4.*r-t+.15*sin(5.*a+3.*r+t);
    vec2 q=vec2(cos(angle),sin(angle))*r;
    float n=noise(q*4.+t)*.6+noise(q*11.-t)*.26+noise(q*29.+t)*.14;
    float spiral=.5+.5*sin(angle*4.+n*6.-r*7.);
    float rim=exp(-abs(r-.935)*24.);
    float stream=pow(spiral,5.)*smoothstep(.12,.82,r);
    vec3 col=vec3(.004,.013,.07)+vec3(.017,.38,.62)*(n*n*1.4+.7*stream)
       +vec3(.13,1.,.83)*(rim+.22*stream)+vec3(.59,1.,.91)*exp(-abs(r-.936)*180.);
    vec2 grid=q*33.;float seed=hash(floor(grid));
    float stars=smoothstep(.84,1.,seed)*exp(-120.*dot(fract(grid)-.5,fract(grid)-.5));
    col+=stars*(1.+.66*sin(t*6.+seed*74.));
    col+=vec3(.2,.83,1.)*exp(-r*9.)*(1.+pow(abs(cos(a*2.)),48.));
    float luma=max(col.g,col.b);
    col=routeTint*(.045+luma*1.26)+vec3(smoothstep(.9,2.1,luma)*.82);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`
 }));
 gate.name='星河涡心';gate.position.y=center;portal.add(gate);
 const dust=sparks(portal,104,0x78fff3,1.11,2.36);
 const light=aura(portal,0x28edda,2.29,1.67);light.position.y=.204;
 aura(portal,0x28edda,3.86,3.65);
 return age=>{clock.value=age;dust.material.uniforms.clock.value=age;};
}
