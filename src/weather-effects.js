import {skyStrike,arcRibbon} from './arc-effects.js';
import * as THREE from 'three';
import {electricChainStage} from './elemental-ultimates.js';

function createThunderMarker(){
 const shape=new THREE.Shape();
 shape.moveTo(.11,.5);shape.lineTo(-.36,-.04);shape.lineTo(-.06,-.04);
 shape.lineTo(-.17,-.5);shape.lineTo(.36,.13);shape.lineTo(.06,.13);shape.closePath();
 const material=new THREE.ShaderMaterial({
  uniforms:{tint:{value:new THREE.Color()},size:{value:.33}},
  vertexShader:`varying vec2 facet;uniform float size; void main(){
   facet=position.xy;
   vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
   gl_Position=projectionMatrix*(center+vec4(position.xy*size,0.,0.));
  }`,
  fragmentShader:`varying vec2 facet;uniform vec3 tint; void main(){
   float cut=smoothstep(-.014,.014,facet.x-.24*facet.y);
   float glint=exp(-abs(facet.x-.24*facet.y)*36.);
   gl_FragColor=vec4(tint*(.78+.29*cut+.39*facet.y)+vec3(glint*.44*max(tint.r-.25,0.)),1.);
   #include <colorspace_fragment>
  }`,
  depthWrite:false,side:THREE.DoubleSide,
 });
 const marker=new THREE.Mesh(new THREE.ShapeGeometry(shape),material);
 marker.name='thunder-target-marker';
 const border=material.clone();
 border.uniforms.tint.value.set('#382843');
 const outline=new THREE.Mesh(marker.geometry,border);
 outline.frustumCulled=false;outline.renderOrder=1;marker.renderOrder=2;marker.add(outline);
 marker.visible=false;marker.frustumCulled=false;
 return marker;
}

// Each instance falls, hits the ground, then expands into a ripple at the same point.
function rainField(root){
 const rain=new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
  uniforms:{age:{value:0},radius:{value:1}},transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
  vertexShader:`
   uniform float age,radius;
   varying vec2 p;varying float phase,weight;
   float hash(float n){return fract(sin(n*13.71)*43758.545);}
   void main(){
    float id=float(gl_InstanceID)+1.;
    float t=age*(.97+hash(id)*.32)+hash(id+91.);
    float seed=id+floor(t)*1523.;
    float a=hash(seed+37.)*6.283185;
    vec2 ground=vec2(cos(a),sin(a))*sqrt(hash(seed+113.))*radius;
    phase=fract(t);weight=.45+.55*hash(seed+213.);
    p=position.xy;
    vec4 c=modelViewMatrix*vec4(ground.x,.033,ground.y,1.);
    if(phase<.66){
     float y=(1.-phase/.66)*6.;
     vec3 slope=mat3(modelViewMatrix)*vec3(.092+.036*sin(age*2.+ground.y),1.,.033);
     vec2 lateral=vec2(-slope.y,slope.x)/max(length(slope.xy),.001);
     c.xyz+=slope*(y+p.y*min(y,.19*weight));
     c.xy+=lateral*p.x*.018;
     weight*=1.-smoothstep(4.3,6.,y);
    }else{
     c.xyz+=mat3(modelViewMatrix)*vec3(p.x,0.,p.y)*(.09+.17*weight);
    }
    gl_Position=projectionMatrix*c;
   }`,
  fragmentShader:`
   varying vec2 p;varying float phase,weight;
   void main(){
    float intensity;
    if(phase<.66){
     intensity=exp(-p.x*p.x*5.)*(1.-smoothstep(.16,1.,abs(p.y+.19)))*.86;
    }else{
     float t=(phase-.66)/.34,r=length(p);
     float d=abs(r-.1-.84*t);
     float rim=1.-smoothstep(.006,.035+fwidth(r)*.76,d);
     intensity=(rim*.84+exp(-r*r*25.)*exp(-12.*t))*pow(1.-t,1.55);
    }
    gl_FragColor=vec4(.71,.91,1.,intensity*weight);
   }`
 }),1250);
 const sheen=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
  uniforms:rain.material.uniforms,transparent:true,depthWrite:false,
  vertexShader:`uniform float radius;varying vec2 p;
   void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x*radius,.022,-p.y*radius,1.);}`,
  fragmentShader:`varying vec2 p;uniform float age;
   void main(){
    float r=length(p);
    float flow=sin(p.y*31.+age*2.+3.*sin(9.*p.x-age)+sin(14.*p.y+age));
    float a=atan(p.y,p.x+.00001);
    float rim=exp(-abs(.98-r+.004*flow)*68.);
    rim+=.63*exp(-abs(.93-r+.008*flow)*92.)*smoothstep(.15,.94,sin(a*8.-age*4.));
    rim+=.51*exp(-abs(.88-r+.012*flow)*83.)*smoothstep(.36,.91,cos(a*11.+age*3.));
    float glint=pow(max(0.,flow),8.)*(.5+.5*sin(13.*p.x+age*3.));
    gl_FragColor=vec4(.32,.69,.9,(.068+.11*glint+.33*rim)*(1.-smoothstep(.97,1.,r)));
   }`
 }));
 sheen.renderOrder=-1;rain.add(sheen);
 rain.name='rain-streaks-and-ripples';rain.visible=false;rain.frustumCulled=false;root.add(rain);
 return rain;
}

export function createWeatherEffects(scene){
 const root=new THREE.Group();
 root.name='weather-ultimate-effects';
 root.userData.cameraOcclusion=false;
 scene.add(root);
 const thunderMarker=createThunderMarker();
 root.add(thunderMarker);
 const markerYellow=new THREE.Color('#ffdc35'),markerRed=new THREE.Color('#ff3525');
 const thunderWarningDuration=.35;
 const blue=new THREE.Color('#a9d8ff');
 const edge=new THREE.Mesh(new THREE.RingGeometry(.988,1,80),new THREE.MeshBasicMaterial({
  color:blue,side:THREE.DoubleSide,transparent:true,depthWrite:false,opacity:.48,
 }));
 edge.rotation.x=-Math.PI/2;edge.visible=false;root.add(edge);
 const segments=18;
 const boltGeometry=new THREE.BufferGeometry();
 const positions=new THREE.BufferAttribute(new Float32Array(48*segments*2*3),3).setUsage(THREE.DynamicDrawUsage);
 boltGeometry.setAttribute('position',positions);
 const additive={transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false};
 const bolts=new THREE.LineSegments(boltGeometry,new THREE.LineBasicMaterial({color:'#f2e8ff',...additive}));
 bolts.frustumCulled=false;bolts.visible=false;root.add(bolts);
 const handGlow=new THREE.Mesh(new THREE.PlaneGeometry(.69,.69),new THREE.ShaderMaterial({
  ...additive,uniforms:{tint:{value:new THREE.Color()},phase:{value:0}},
  vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy;gl_Position=projectionMatrix*c;}`,
  fragmentShader:`uniform vec3 tint;uniform float phase;varying vec2 p;void main(){
   float r=length(p),core=exp(-r*r*36.);
   float a=atan(p.y,p.x+.0001);
   float spark=pow(abs(cos(3.*a+phase)),38.)*exp(-r*4.);
   float corona=exp(-abs(r-.35-.046*sin(a*8.-phase*3.)-.023*sin(a*17.+phase))*48.);
   gl_FragColor=vec4(mix(tint,vec3(1.),core),core+.7*exp(-r*r*6.)+.52*corona+spark);
   #include <colorspace_fragment>
  }`,
 }));
 handGlow.visible=false;root.add(handGlow);
 const chainTube=arcRibbon(root,positions.count/2);
 const rain=rainField(root);
 const sky=skyStrike(root,'#7343ff');
 const colors=['#ffffff','#ffe22d','#ff8c21','#ff3626'].map(value=>new THREE.Color(value));
 const chainColor=new THREE.Color();
 const source=new THREE.Vector3(),destination=new THREE.Vector3();
 const start=new THREE.Vector3(),end=new THREE.Vector3(),last=new THREE.Vector3(),next=new THREE.Vector3();
 let strike=null,vertices=0;
 function addBolt(time,index,power=1){
  if(vertices+segments*2>positions.count)return;
  last.copy(start);
  for(let i=1;i<=segments;i++){
   next.copy(start).lerp(end,i/segments);
   if(i<segments){
    const phase=i*19.73+index*5.8+Math.floor(time*19)*2.83;
    const size=power*Math.sin(Math.PI*i/segments);
    next.x+=Math.sin(phase)*.116*size;next.y+=Math.cos(phase*.79)*.099*size;next.z+=Math.sin(phase*1.29)*.117*size;
   }
   positions.setXYZ(vertices++,last.x,last.y,last.z);
   positions.setXYZ(vertices++,next.x,next.y,next.z);
   last.copy(next);
  }
 }
 return {clear(){
  strike=null;sky.visible=edge.visible=rain.visible=bolts.visible=handGlow.visible=chainTube.visible=thunderMarker.visible=false;
 },update(effect,time,events,hand){
  const raining=effect?.id==='rain',target=effect?.id==='thunder'?effect.target:null;
  thunderMarker.visible=Boolean(target?.alive&&effect.strikes<effect.stats.multipliers.length);
  if(thunderMarker.visible){
   const warning=THREE.MathUtils.smoothstep(thunderWarningDuration-(effect.nextTick-time),0,thunderWarningDuration);
   thunderMarker.position.set(target.x,(target.height??0)+(target.uiHeight??1.76)+.65+Math.sin(time*5)*.035,target.z);
   thunderMarker.material.uniforms.tint.value.copy(markerYellow).lerp(markerRed,warning);
   thunderMarker.material.uniforms.size.value=.36+.21*warning;
   thunderMarker.children[0].material.uniforms.size.value=thunderMarker.material.uniforms.size.value+.085;
  }
  rain.visible=raining;edge.visible=raining||Boolean(target?.alive);
  if(raining){
   rain.position.set(effect.x,0,effect.z);rain.material.uniforms.radius.value=effect.stats.radius;
   rain.material.uniforms.age.value=time-effect.start;
   edge.position.set(effect.x,.027,effect.z);edge.scale.setScalar(effect.stats.radius);
   edge.material.color.copy(blue);edge.material.opacity=.48;
  }else if(target?.alive){
   const charge=1-Math.max(0,effect.nextTick-time)/(effect.strikes?effect.stats.tick:effect.stats.firstStrike);
   edge.position.set(target.x,.031,target.z);edge.scale.setScalar(.41+.35*(1-charge));
   edge.material.color.set('#d5b7ff');edge.material.opacity=.32+.58*charge;
  }
  for(const event of events)if(event.type==='elementalLightning')strike={...event,at:time};
  vertices=0;
  const electric=effect?.id==='electric';
  const linkedTime=electric&&Number.isFinite(effect.linkedAt)?Math.max(0,time-effect.linkedAt):0;
  const intensity=electric?Math.min(colors.length-1,electricChainStage(effect.stats,linkedTime)):0;
  chainColor.copy(colors[intensity]);
  handGlow.visible=electric&&Boolean(hand);
  if(handGlow.visible){
   hand.getWorldPosition(start);handGlow.position.copy(start);
   handGlow.material.uniforms.phase.value=time*(5+intensity*3);
   handGlow.material.uniforms.tint.value.copy(chainColor);
   handGlow.scale.setScalar(.85+intensity*.38+.26*Math.sin(time*(30+intensity*8)));
   for(let index=0;index<effect.links.length&&vertices<positions.count;index++){
    const actor=effect.links[index];
    end.set(actor.x,(actor.height??0)+actor.bodyHeight*.57,actor.z);
    source.copy(start);destination.copy(end);
    addBolt(time,index,1+intensity*.42);
    for(let branch=0;branch<intensity;branch++){
     const angle=index*3.55+branch*2.1+Math.floor(time*18)*.72;
     start.copy(source).lerp(destination,.23+branch*.14);
     end.copy(source).lerp(destination,.59+branch*.10);
     end.x+=Math.cos(angle)*(.18+.12*intensity);end.y+=.08+.13*intensity;
     end.z+=Math.sin(angle)*(.18+.12*intensity);
     addBolt(time,index*4+branch+1,.66);
    }
    start.copy(destination);
   }
  }
  chainTube.userData.draw(positions.array,vertices/2,chainColor,.069+.027*intensity,.76+.07*intensity);
  sky.visible=Boolean(strike&&time-strike.at<.32);
  if(sky.visible){
   sky.position.set(strike.x,Math.max(.4,(strike.height??1)*.57),strike.z);
   sky.userData.pulse(time-strike.at,time);
  }else strike=null;
  bolts.visible=vertices>0;
  bolts.material.color.copy(chainColor);
  if(vertices){
   positions.clearUpdateRanges();positions.addUpdateRange(0,vertices*positions.itemSize);
   positions.needsUpdate=true;boltGeometry.setDrawRange(0,vertices);
  }
  bolts.material.opacity=.55;
 }};
}
