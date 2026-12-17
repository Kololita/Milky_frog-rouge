import {createUpheaval} from './stone-upheaval.js';
import {FaultBasin,STREAM_RATE,WAVE_SPEED,BANK_HEIGHT} from './fault-flow.js';
import * as T from 'three';
import {FAULT_OPEN_SPEED,faultCenter,faultShapeGLSL,faultWidth} from './stone-fissure-effects.js';
import {STONE_TERRACE_RADIUS,STONE_TERRACE_BEVEL,STONE_TERRACE_DEPTH,stoneTerraceScale,stoneTerraceGLSL} from './stone-terrace.js';

const ROCK_TEXTURE_ROOT='./textures/stone-platform/';
const SHELF_FRONT=-10.6;
// Follow the flared foot of the playable rock up to the two spillways.
function cliffEdge(x){
 if(Math.abs(x)>=7)return SHELF_FRONT;
 let z=-STONE_TERRACE_RADIUS;
 for(let i=0;i<4;i++){
  const radius=(STONE_TERRACE_RADIUS+.50)*stoneTerraceScale(Math.atan2(z,x));
  z=-Math.sqrt(radius*radius-x*x);
 }
 return T.MathUtils.lerp(z,SHELF_FRONT,T.MathUtils.smoothstep(Math.abs(x),5,7));
}
const ONE_WAY_SLOPE=Math.sin(10*Math.PI/180);
const FAULT_TRAVEL_SECONDS_PER_METRE=.28;
const FAULT_WATER_FEED_DELAY=.18;
const FAULT_WATER_WIDTH_SCALE=.72;
const FAULT_WATER_DEPTH=.70;
const FEED_FADE_START=.02;
const FEED_FADE_END=.40;
const FAULT_RIM_MARGIN=2;
const FAULT_MESH_PADDING=.06;
const FAULT_BLEND=.88;
// Smooth the fork between two meandering cuts. Using the distance to the
// straight axes extends the shared bed along a shallow-angle crossing.
const JOIN_RADIUS=.85, JOIN_SOFTNESS=.34, JOIN_SHORE=.115;
function mergedShore(a,b){
 const blend=Math.max(0,1-Math.abs(a-b)/JOIN_SOFTNESS);
 return Math.min(a,b)-JOIN_SOFTNESS*.25*blend*blend;
}
const WATER_FOOTING_THRESHOLD=.30;
const onShelf=(x,z)=>z>=cliffEdge(x)&&z<=22&&Math.abs(x)<=21.5;

// Continue the channel in world space, overlapping the bevel before turning downhill.
// The four mouths share a single static grid and shader. Inlet rows past the
// lip collapse to zero area without rebuilding any buffers.
const RUN_ROWS=40,DROP_ROWS=40,MOUTH_COLS=12;
function mouthMaterial(clock,foamMap,state,slot,route,hydro){
 return new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,
  uniforms:{hydro:{value:hydro},route:{value:route},time:clock,foamMap:{value:foamMap},state:{value:state},span:{value:1},fall:{value:false},outlet:{value:false},
   startDir:{value:new T.Vector4()},endSign:{value:new T.Vector3()},twoSided:{value:false},phase:{value:slot}},
  vertexShader:`uniform vec4 hydro;uniform float time,span;uniform vec3 state,endSign;
   uniform bool fall,outlet;uniform vec4 startDir;
   varying vec3 pt;varying vec2 flow;varying float travel;
   ${faultShapeGLSL}
   void main(){
    float row=(1.-uv.y)*${(RUN_ROWS+DROP_ROWS).toFixed(1)};
    float dist=mix(-.78,span,min(1.,row/${RUN_ROWS.toFixed(1)}));
    float t=max(0.,dist/span),side=endSign.z;
    vec2 dir=startDir.zw,base=startDir.xy;
    vec2 axis=vec2(dir.y,-dir.x);
    float flight=fall?max(0.,row-${RUN_ROWS.toFixed(1)})*${2.65/DROP_ROWS}:0.;
    float blend=smoothstep(.18,1.2,dist);
    vec2 center=base+dir*dist;
    if(dist<0.)center+=axis*side*faultCenter(side*(state.y+dist),state.y);
    if(fall){
     center=mix(center,endSign.xy+vec2(0.,span-dist),t*t*(3.-2.*t));
     axis=normalize(mix(axis,vec2(-1.,0.),t*t));
     center.y-=2.95*flight;
    }
    float radius=mix(faultWidth(side*(state.y+dist)),faultWidth(side*state.y)*(fall?1.48:2.4),blend)*${FAULT_WATER_WIDTH_SCALE}+flight*.09;
    if(fall){
     float throat=smoothstep(.63,.88,2.*faultWidth(side*state.y)*${FAULT_WATER_WIDTH_SCALE}*abs(dir.y));
     float pinch=smoothstep(.12,.68,dist)*(1.-smoothstep(.68,1.55,dist));
     radius*=mix(1.,.14+.86*throat,pinch)*(1.+.36*hydro.y*blend);
    }
    center+=axis*(uv.x*2.-1.)*radius;
    pt=vec3(center.x,mix(-.705,fall?-.76:-.66,t*t)-4.905*flight*flight-.46*flight,center.y);
    flow=vec2(side>0.?uv.x:1.-uv.x,dist);
    travel=(outlet?state.y*2.+dist:-dist)*${FAULT_TRAVEL_SECONDS_PER_METRE}+flight;
    pt.y+=.011*sin(dot(pt.xz,vec2(1.7,3.7))-time*5.2)+.006*sin(dot(pt.xz,vec2(-4.2,6.1))+time*8.);
    pt.z+=smoothstep(0.,2.,-.76-pt.y)*(.071*sin(uv.x*27.+travel*8.-time*8.)+.034*sin(uv.x*61.-time*11.));
    gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
   }`,
  fragmentShader:`uniform vec4 hydro,route;uniform vec3 state;uniform float span,phase;uniform bool fall,twoSided,outlet;
   varying vec3 pt;varying vec2 flow;varying float travel;
   ${waterSurfaceGLSL}
   void main(){
    float age=state.x-${FAULT_WATER_FEED_DELAY}-max(0.,travel);
    if(outlet&&route.w!=0.)age=max(age,state.x-route.z-travel+(state.y+route.w*route.x)*${FAULT_TRAVEL_SECONDS_PER_METRE});
    float fill=smoothstep(${FEED_FADE_START},${FEED_FADE_END},age);
    float join=smoothstep(-.76,.06,flow.y);
    if(!fall)join*=1.-smoothstep(span*.42,span,flow.y);
    float lip=fall?cliffLip(pt):0.;
    float foam=.45*exp(-abs(flow.y)*1.3)+(.4+.36*hydro.y)*lip;
    if(twoSided)foam*=1.-smoothstep(0.,1.8,state.x-state.y*${FAULT_TRAVEL_SECONDS_PER_METRE}-${FAULT_WATER_FEED_DELAY})*(1.-smoothstep(0.,.65,state.x-route.y));
   vec3 n=normalize(cross(dFdx(pt),dFdy(pt)));
    if(n.y<0.)n=-n;
    vec4 color=shadeWater(pt,n,flow.x,travel-time-(outlet?hydro.z:0.),phase,min(flow.x,1.-flow.x),foam,lip,foam);
    gl_FragColor=vec4(color.rgb,color.a*join*fill);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
}

function rockMap(loader,name){
 const map=loader.load(ROCK_TEXTURE_ROOT+name+'.webp');
 map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;
 map.anisotropy=4;
 return map;
}

// Rows run downstream. The final rows bend over the shelf and descend the cliff.
function waterRibbon(rows,phase){
 const path=new T.CatmullRomCurve3(rows.map(([x,y,z])=>new T.Vector3(x,y,z)));
 const position=[],uv=[],flowTime=[],indices=[];
 const across=phase===1||phase===-1?48:20,along=128;
 let travel=0,advect=0,previous;
 for(let row=0;row<=along;row++){
  const t=row/along,point=path.getPoint(t);
  if(previous){
   const length=point.distanceTo(previous),slope=Math.abs(point.y-previous.y)/Math.max(length,.001);
   travel+=length;advect+=length/T.MathUtils.lerp(3.1,11,slope);
  }
  previous=point;
  const segment=Math.min(rows.length-2,Math.floor(t*(rows.length-1)));
  const blend=t*(rows.length-1)-segment;
  const width=T.MathUtils.lerp(rows[segment][3],rows[segment+1][3],blend);
  const tangent=path.getTangent(t);
  for(let col=0;col<=across;col++){
   const u=col/across,offset=u-.5;
   const ripple=Math.sin(u*22+phase)*.075+Math.sin(u*57-phase)*.03;
   const widthScale=1+(1-T.MathUtils.smoothstep(-point.y,.5,3))*(.047*Math.sin(travel*1.21+phase)+.023*Math.sin(travel*3.41-phase));
   position.push(point.x+offset*width*widthScale,point.y+Math.abs(tangent.z)*ripple,point.z+Math.abs(tangent.y)*ripple);
   uv.push(u,travel);flowTime.push(advect);
   if(row&&col){
    const a=row*(across+1)+col;
    indices.push(a-across-2,a-1,a-across-1,a-across-1,a-1,a);
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setAttribute('flowTime',new T.Float32BufferAttribute(flowTime,1));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 return geometry;
}

const waterSurfaceGLSL=`
   uniform float time;
   uniform sampler2D foamMap;
   float hash(vec2 p){
    vec3 h=fract(vec3(p.xyx)*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
   }
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   vec4 shadeWater(vec3 worldPoint,vec3 normal,float u,float speed,float phase,float shoreDistance,float inlet,float lip,float junction){
    float steep=smoothstep(.08,.80,1.-abs(normal.y));
    vec2 broad=vec2(u*7.+phase,speed*1.8);
    float folds=noise(broad),eddies=noise(broad*1.75+vec2(5.6,3.1));
    float bend=(folds-.5)*.12+(eddies-.5)*.057;
    float strands=noise(vec2((u+bend*.34)*mix(24.,76.,steep),speed*mix(7.,3.,steep)));
    float breaks=noise(vec2((u+bend)*17.+phase,speed*11.));
    float shore=1.-smoothstep(.025,.20,shoreDistance);

    // Independent, overlapping layers keep the broken water surface in motion.
    vec2 fallUv=vec2((u+bend*.27)*1.16+phase,speed*.61);
    float coarse=texture2D(foamMap,fallUv).r;
    float spray=texture2D(foamMap,vec2(fallUv.x*1.8+.29,fallUv.y*.87+speed*.31)).r;
    float falls=smoothstep(.20,.84,coarse*.7+spray*.3);
    vec2 eddyUv=vec2((u+bend)*1.9+phase,speed*2.4+eddies*.27);
    vec2 joinedUv=vec2(worldPoint.x*.22+sin(worldPoint.z*.9+time)*.11,-worldPoint.z*.54-time*1.35);
    float shallow=mix(texture2D(foamMap,eddyUv).r,texture2D(foamMap,joinedUv).r,junction);
    float foam=shallow*(.22+.63*shore+.23*inlet+.27*lip);
    foam*=smoothstep(.25,.73,breaks*.62+eddies*.38+inlet*.35);
    float bankFoam=exp(-pow((shoreDistance-.125+(eddies-.5)*.08)*14.,2.));
    foam+=.55*bankFoam*smoothstep(.34,.75,shallow+breaks*.21);
    foam+=.45*lip*smoothstep(.27,.72,shallow+folds*.22);
    foam+=.27*inlet*smoothstep(.33,.66,shallow);
    foam=mix(foam,falls,steep);

    // The riverbed remains visible through the surface. Grazing angles return more sky light.
    vec3 view=normalize(cameraPosition-worldPoint);
    vec3 roughNormal=normalize(normal+vec3((eddies-.5)*.19,(folds-.5)*.07,(breaks-.5)*.18));
    float fresnel=.023+.977*pow(1.-clamp(abs(dot(roughNormal,view)),0.,1.),4.);
    vec3 reflection=reflect(-view,roughNormal);
    vec3 sky=mix(vec3(.34,.47,.55),vec3(.65,.80,.90),smoothstep(-.4,.6,reflection.y));
    float sun=pow(max(0.,dot(reflection,normalize(vec3(-.77,.47,.41)))),38.)*.45;
    vec3 water=mix(vec3(.045,.14,.16),vec3(.108,.26,.29),folds*.65+strands*.35);
    water=mix(water,sky,.75*fresnel)+sun*vec3(1.,.87,.67);
    vec3 whitewater=mix(vec3(.66,.82,.87),vec3(.93,.97,.97),breaks);
    water=mix(water,whitewater,clamp(.22*steep+.81*foam+.11*inlet,0.,1.));
    float edge=smoothstep(.004,.108,shoreDistance+(.5-eddies)*.048);
    return vec4(water,edge*clamp(.19+.39*steep+.51*fresnel+.45*foam+.22*inlet,0.,.96));
   }
   float cliffLip(vec3 point){
    return exp(-pow((point.z+${-SHELF_FRONT})*.65,2.))*(1.-smoothstep(.6,4.,-point.y));
   }
`;

function waterMaterial(clock,foamMap,phase,fall,{inletSheet=false,bankWave={value:-100}}={}){
 return new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,
  uniforms:{bankWave,time:clock,foamMap:{value:foamMap},phase:{value:phase},fall:{value:fall},inletSheet:{value:inletSheet}},
  vertexShader:`
   attribute float flowTime;
   uniform float time,bankWave;
   varying vec2 flowUv;
   varying float flowAge;
   varying vec3 worldPoint,worldNormal;
   void main(){
    flowUv=uv; flowAge=flowTime;
    vec3 point=position;
    float slope=1.-abs(normal.y);
    float wake=sin(uv.x*38.+uv.y*3.4-time*10.)+.45*sin(uv.x*91.-uv.y*4.1+time*14.);
    point+=normal*wake*mix(.008,.047,slope);
    float shock=clamp((time-bankWave-abs(point.z)*.055)/.72,0.,1.);
    point.y+=.17*4.*shock*(1.-shock)*(.82+.16*wake);
    worldPoint=(modelMatrix*vec4(point,1.)).xyz;
    worldNormal=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
   }`,
  fragmentShader:`
   uniform float phase,fall;
   uniform bool inletSheet;
   varying vec2 flowUv;
   varying float flowAge;
   varying vec3 worldPoint,worldNormal;
   ${waterSurfaceGLSL}
   void main(){
    float u=flowUv.x;
    vec3 normal=normalize(worldNormal)*(gl_FrontFacing?1.:-1.);
    float junction=smoothstep(13.7,16.3,worldPoint.z)*(1.-smoothstep(1.,2.5,worldPoint.y));
    // Submerge the inside edges of the two branches where they overlap.
    float insideEdge=mix(1.-u,u,step(0.,phase));
    float shoreDistance=fall>.5||inletSheet?min(u,1.-u):min(1.-insideEdge,insideEdge+junction);
    float inlet=fall*exp(-pow((worldPoint.y+.35)*.64,2.))+(1.-fall)*exp(-flowUv.y*.17)*.34;
    float lip=(1.-fall)*cliffLip(worldPoint);
    vec4 water=shadeWater(worldPoint,normal,u,flowAge-time,phase,shoreDistance,inlet,lip,max(junction,lip*.45));
    if(worldPoint.y<-.85&&fall<.5){
     float curtain=smoothstep(.85,4.,-worldPoint.y);
     float streak=noise(vec2(u*96.,flowAge*3.-time*3.));
     float veil=smoothstep(.0,.08,min(u,1.-u)+.025*(streak-.5));
     water.rgb=mix(water.rgb,vec3(.79,.9,.94),curtain*.29*streak);
     water.a*=mix(1.,veil*(.77+.23*streak),curtain);
    }
    float merge=smoothstep(14.1,16.85,worldPoint.z);
    float joinFade=fall>.5?mix(merge,1.,smoothstep(-.48,.3,worldPoint.y)):1.-merge;
    if(inletSheet)joinFade=smoothstep(10.8,12.1,worldPoint.z)*(1.-smoothstep(15.1,17.4,worldPoint.z));
    gl_FragColor=vec4(water.rgb,water.a*joinFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
 });
}

function waterfallSpray(clock){
 const seeds=[],emitters=[];
 for(const [x,z,count,spread,height] of [[0,16.55,320,5.2,2.9],[-12,SHELF_FRONT-.25,166,5.8,1.25],[12,SHELF_FRONT-.25,166,5.8,1.25]]){
  for(let i=0;i<count;i++){
   seeds.push((i*.6180339)%1,(i*.7548777)%1,(i*.5698403)%1);
   emitters.push(x,z,spread,height);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
 geo.setAttribute('emitter',new T.Float32BufferAttribute(emitters,4));
 const material=new T.ShaderMaterial({
  uniforms:{time:clock},transparent:true,depthWrite:false,
  vertexShader:`
   uniform float time;attribute vec4 emitter;varying float opacity;
   void main(){
    float age=fract(position.x+time*(.52+.73*position.y));
    float angle=position.z*6.2831853;
    float width=(position.y-.5)*emitter.z*2.;
    vec3 p=vec3(emitter.x+width+sin(angle)*age*1.3,-.58,emitter.y+cos(angle)*age*1.65);
    p.y+=4.*age*(1.-age)*emitter.w*(.25+.75*position.z);
    vec4 view=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*view;
    gl_PointSize=clamp((25.+48.*position.y)/max(1.,-view.z),1.,8.);
    opacity=sin(age*3.14159265)*(.19+.51*position.z);
   }`,
  fragmentShader:`
   varying float opacity;
   void main(){
    float shape=1.-smoothstep(.10,.5,length(gl_PointCoord-.5));
    gl_FragColor=vec4(.83,.94,.98,shape*opacity);
    #include <colorspace_fragment>
   }`,
 });
 const spray=new T.Points(geo,material);
 spray.name='流水飞沫';spray.frustumCulled=false;spray.renderOrder=5;
 return spray;
}

function mistMaterial(clock){
 return new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{time:clock},
  vertexShader:`varying vec2 mistUv;
   void main(){
    mistUv=uv;
    vec4 viewCenter=modelViewMatrix*vec4(0.,0.,0.,1.);
    gl_Position=projectionMatrix*(viewCenter+vec4(position.xy,0.,0.));
   }`,
  fragmentShader:`uniform float time;varying vec2 mistUv;
   void main(){
    vec2 p=mistUv*2.-1.;
    float soft=1.-smoothstep(.15,1.,length(p));
    float drift=sin(9.*p.x+6.*p.y-time*.94)*sin(7.*p.y+4.*p.x+time*.58);
    float wisps=sin(22.*p.x-14.*p.y+time*1.15)*.045;
    gl_FragColor=vec4(.72,.84,.89,soft*(.17+.09*drift+wisps));
    #include <colorspace_fragment>
   }`,
 });
}

/** A dry stone terrace on a mountain shelf, with two spillways over the outer edge. */
import {intersection,surgeContact,surgeSpeed,surgeDuration} from './stone-surge.js';
export function createStonePlatform(scene){
 const group=new T.Group();
 group.name='高山瀑布 · 石槌守卫';group.visible=false;scene.add(group);
 const clock={value:0},bankWave={value:-100};
 const pulses=[new T.Vector2(0,-100),new T.Vector2(0,-100)];
 const loader=new T.TextureLoader();
 const stone=rockMap(loader,'mountain-slate');
 const foamMap=rockMap(loader,'waterfall-foam');
 const relief=stone.clone();relief.colorSpace=T.NoColorSpace;
 function add(name,geometry,material){
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.userData.cameraOcclusion=false;
  group.add(mesh);return mesh;
 }
 const sky=add('高空云天',new T.SphereGeometry(88,36,20),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 skyDirection;
   void main(){skyDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 skyDirection;
   void main(){
    vec3 direction=normalize(skyDirection);
    vec3 sky=mix(vec3(.74,.86,.93),vec3(.20,.47,.70),smoothstep(-.22,.75,direction.y));
    vec2 cloud=direction.xz/(.40+abs(direction.y));
    float folds=sin(cloud.x*8.+sin(cloud.y*7.))*.30+sin(cloud.y*16.+cloud.x*5.)*.19+sin(cloud.x*27.-cloud.y*17.)*.10;
    float wisps=smoothstep(.25,.52,folds)*smoothstep(-.38,-.14,direction.y)*(1.-smoothstep(.08,.45,direction.y));
    gl_FragColor=vec4(mix(sky,vec3(.93,.96,.99),wisps*.59),1.);
    #include <colorspace_fragment>
   }`,
 }));
 sky.renderOrder=-10;
 const rock=new T.MeshStandardMaterial({map:stone,bumpMap:relief,bumpScale:.16,color:'#a1a09d',roughness:.88,side:T.DoubleSide});
 const rockRoof=new T.MeshStandardMaterial({map:stone,bumpMap:relief,bumpScale:.11,color:'#8d9999',roughness:.82,vertexColors:true,side:T.DoubleSide});
 const wall=new T.PlaneGeometry(64,62,80,56);
 const wallPosition=wall.attributes.position,wallUv=wall.attributes.uv;
 for(let i=0;i<wallPosition.count;i++){
  const x=wallPosition.getX(i),y=wallPosition.getY(i)+4;
  const strata=Math.sin(y*.79+x*.14)*.55+Math.sin(y*2.4+x*.05)*.22;
  const ridge=1.45*Math.sin(x*.47)+.55*Math.sin(x*1.6+y*.21);
  const waterfallCut=Math.exp(-.09*x*x);
  const z=21+Math.abs(x)*.18+strata+ridge+2*waterfallCut;
  wallPosition.setXYZ(i,x,y,z);wallUv.setXY(i,x*.3,y*.34);
 }
 wall.computeVertexNormals();
 add('山体断崖',wall,rock);
 const spillway=[
  [2.7,-.675,17.6,5.85],[2.75,-.67,16.45,6.0],[4.9,-.63,13.1,8.1],[9.05,-.64,10,5.8],
  [13.9,-.65,4.8,5.6],[14.75,-.68,-1.2,5.3],[13.2,-.68,-7.1,8.3],
  [12.45,-.7,-9.8,12.8],[12.25,-.82,-10.95,13.9],[12,-2.6,-11.72,15.4],[11.8,-5.8,-12.3,17.6],
  [11.45,-13,-13.4,20.7],[11.05,-26,-14.9,22.7],[11,-36,-16,24],
 ];
 const wetBanks=new T.CatmullRomCurve3(spillway.slice(0,9).map(([x,,z,width])=>new T.Vector3(x,width/2,z))).getPoints(42);
 function wetnessAt(x,z){
  const lateral=Math.abs(x);
  const approach=(1-T.MathUtils.smoothstep(lateral,4.0,6.5))*T.MathUtils.smoothstep(z,10.8,12.1)*(1-T.MathUtils.smoothstep(z,15.1,17.4));
  if(z>=wetBanks[0].z)return (1-T.MathUtils.smoothstep(lateral,4.8,7.8))*(1-T.MathUtils.smoothstep(z,17.5,21.5));
  for(let i=1;i<wetBanks.length;i++){
   const from=wetBanks[i-1],to=wetBanks[i];
   if(z<to.z)continue;
   const t=(z-from.z)/(to.z-from.z),center=T.MathUtils.lerp(from.x,to.x,t),width=T.MathUtils.lerp(from.y,to.y,t);
   return Math.max(approach,1-T.MathUtils.smoothstep(Math.abs(lateral-center),width*.65,width+.9));
  }
  return 0;
 }
 const shelf=new T.PlaneGeometry(43,36,40,32).rotateX(-Math.PI/2);
 const shelfPosition=shelf.attributes.position,shelfUv=shelf.attributes.uv;
 const bankColors=new Float32Array(shelfPosition.count*3);
 function shelfPoint(x,z){
  const edge=Math.pow(Math.abs(x)/21.5,5);
  const height=-.91+.08*Math.sin(x*1.7+z*.8)-edge*.54;
  return [x+edge*.4*Math.sin(z),height,z];
 }
 for(let i=0;i<shelfPosition.count;i++){
  const x=shelfPosition.getX(i),z=T.MathUtils.lerp(cliffEdge(x),22,(shelfPosition.getZ(i)+18)/36);
  shelfPosition.setXYZ(i,...shelfPoint(x,z));shelfUv.setXY(i,x/4,z/4);
  const wet=wetnessAt(x,z);
  bankColors.set([1-.57*wet,1-.48*wet,1-.36*wet],i*3);
 }
 shelf.computeVertexNormals();
 shelf.setAttribute('color',new T.BufferAttribute(bankColors,3));
 add('流水经过的岩台',shelf,rockRoof).receiveShadow=true;
 function shelfCliff(name,segments,rim,normalX,normalZ){
  const depth=35,cliff=new T.PlaneGeometry(1,1,segments,25);
  const position=cliff.attributes.position,uv=cliff.attributes.uv;
  for(let i=0;i<position.count;i++){
   const u=uv.getX(i),v=1-uv.getY(i),[x,y,z]=rim(u);
   const ledge=T.MathUtils.smoothstep(v,0,.29)*Math.sin(Math.PI*u);
   const erosion=ledge*(.7*Math.sin(x*.91+z*.71)+1.1*Math.sin((x+z)*.33-v*6));
   position.setXYZ(i,x+normalX*erosion,y-v*depth,z+normalZ*erosion);
   uv.setXY(i,(x*normalZ+z*normalX)/4,-v*depth/3);
  }
  cliff.computeVertexNormals();
  return add(name,cliff,rock);
 }
 shelfCliff('外沿落差岩壁',40,u=>shelfPoint(-21.5+43*u,cliffEdge(-21.5+43*u)),0,1);
 shelfCliff('左翼岩台断面',32,u=>shelfPoint(-21.5,T.MathUtils.lerp(SHELF_FRONT,22,u)),1,0);
 shelfCliff('右翼岩台断面',32,u=>shelfPoint(21.5,T.MathUtils.lerp(22,SHELF_FRONT,u)),-1,0);

 const deck=new T.CylinderGeometry(STONE_TERRACE_RADIUS,STONE_TERRACE_RADIUS+STONE_TERRACE_BEVEL,STONE_TERRACE_DEPTH,112,3);
 const deckPosition=deck.attributes.position,deckUv=deck.attributes.uv;
 for(let i=0;i<deckPosition.count;i++){
  const x=deckPosition.getX(i),y=deckPosition.getY(i),z=deckPosition.getZ(i);
  const scale=stoneTerraceScale(Math.atan2(z,x));
  deckPosition.setXYZ(i,x*scale,y-STONE_TERRACE_DEPTH*.5,z*scale);
  deckUv.setXY(i,x/4.3,y>.71?z/4.3:(y+z*.2)/3.2);
 }
 deck.computeVertexNormals();
 const slateField=rockMap(loader,'slab-field');
 slateField.wrapS=slateField.wrapT=T.ClampToEdgeWrapping;
 const dryRock=new T.MeshStandardMaterial({map:stone,bumpMap:relief,bumpScale:.13,roughness:.91,color:'#c4bfaf'});
 const faults=Array.from({length:2},()=>new T.Vector4());
 const faultState=Array.from({length:2},()=>new T.Vector3(-1,0,0));
 const faultInlets=Array.from({length:2},()=>new T.Vector2(999,999));
 // Along-channel intersection, opening age, tributary arrival age, outlet direction.
 const routes=faultState.map(()=>new T.Vector4(0,1e6,1e6,0));
 const basin=new FaultBasin(),hydro=new T.Vector4(0,0,0,0);
 let drainSlot=-1;
 const faultUniforms={hydro:{value:hydro},routes:{value:routes},faults:{value:faults},faultState:{value:faultState}};
 const faultMaskGLSL=`
   uniform vec4 hydro,routes[2];
   uniform vec3 faultState[2];
   float waveAt(float z,int slot){
    float age=faultState[slot].x-routes[slot].y;
    return max(.22*step(0.,age),smoothstep(0.,.72,age-abs(z-routes[slot].x)/${WAVE_SPEED.toFixed(1)}));
   }
   float spreadAt(float z,int slot){
    return hydro.w*waveAt(z,slot)*(1.-smoothstep(0.,3.,abs(z-routes[slot].x)));
   }
   uniform vec4 faults[2];
   ${faultShapeGLSL}
   vec2 faultLocal(vec2 point,int slot){
    vec4 fault=faults[slot];
    vec2 delta=point-fault.xy;
    float along=dot(delta,fault.zw);
    float across=dot(delta,vec2(fault.w,-fault.z))-faultCenter(along,faultState[slot].y);
    return vec2(across,along);
   }
   bool faultOpen(float z,vec3 state){
    return abs(z)<state.y+${FAULT_RIM_MARGIN.toFixed(1)}&&abs(z-state.z)<state.x*${FAULT_OPEN_SPEED.toFixed(1)};
   }
   float faultEdge(vec2 local,vec3 state){
    return faultOpen(local.y,state)?abs(local.x)-faultWidth(local.y):100.;
   }
   float axisDistance(vec2 p,int i){
    vec4 f=faults[i];
    return dot(p-f.xy,vec2(f.w,-f.z));
   }
   float junctionDistance(vec2 p){
    return length(vec2(axisDistance(p,0),axisDistance(p,1)))*.70710678-${JOIN_RADIUS};
   }
   float mergedShore(float a,float b){
    float t=max(0.,1.-abs(a-b)/${JOIN_SOFTNESS});
    return min(a,b)-${JOIN_SOFTNESS}*.25*t*t;
   }
   float joinedFaultEdge(float a,float b,vec2 local,vec2 other,vec2 p){
    float bankAlignment=dot(faults[0].zw,faults[1].zw)*sign(local.x*other.x);
    float radius=${FAULT_BLEND}*(1.-smoothstep(.65,.98,bankAlignment));
    float blend=max(0.,1.-abs(a-b)/max(radius,.001));
    float edge=min(a,b)-radius*.25*blend*blend;
    if(max(a,b)>2.)return edge;
    return mergedShore(edge,junctionDistance(p));
   }
 `;
 const trenchBedGLSL=`
   float trenchDepth(float edge){
    // The shelf underneath peaks at -0.83 m. Keep the stream bed above
    // it, or the two rock meshes cut dark triangles across shallow water.
    return .81*(1.-smoothstep(-.14,-.024,edge));
   }
 `;
 const cutFaults=`
   vec2 first=faultLocal(terracePoint.xz,0),second=faultLocal(terracePoint.xz,1);
   float firstEdge=faultEdge(first,faultState[0]),secondEdge=faultEdge(second,faultState[1]);
   float gap=joinedFaultEdge(firstEdge,secondEdge,first,second,terracePoint.xz);
   if(gap<0.)discard;
   if(hydro.w>0.&&gap<hydro.w){
    float film=max(faultWidth(first.y)*${FAULT_WATER_WIDTH_SCALE}+spreadAt(first.y,0)-abs(first.x),
                   faultWidth(second.y)*${FAULT_WATER_WIDTH_SCALE}+spreadAt(second.y,1)-abs(second.x));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.43+vec3(.012,.052,.063),smoothstep(0.,.09,film));
   }
   if(gap<.38){
    float grain=texture2D(terraceField,terracePoint.xz*.84).r;
    float lip=1.-smoothstep(.0,.024+grain*.13,gap);
    diffuseColor.rgb*=1.-.33*(1.-smoothstep(.0,.38,gap))+.72*lip;
   }
 `;
 const faultVarying='varying vec3 terracePoint;\n';
 dryRock.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,faultUniforms);
  shader.vertexShader=faultVarying+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nterracePoint=position;');
  shader.uniforms.terraceField={value:slateField};
  shader.fragmentShader=faultMaskGLSL+faultVarying+'uniform sampler2D terraceField;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   ${cutFaults}
   vec3 overview=texture2D(terraceField,.5+terracePoint.xz/25.).rgb;
   float pattern=dot(overview,vec3(.22,.71,.07));
   diffuseColor.rgb*=mix(1.,.79+pattern*.36,smoothstep(-.08,-.01,terracePoint.y));`);
 };
 add('干燥的凸起石台',deck,dryRock).receiveShadow=true;
 const channels=faultState.map((state,slot)=>{
  const channel=new T.PlaneGeometry(2,2,32,400);
  const bed=new T.PlaneGeometry(2,2,56,460);
  const uniforms={...faultUniforms,pulses:{value:pulses},state:{value:state},inlets:{value:faultInlets},time:clock,stone:{value:stone},foamMap:{value:foamMap}};
  function channelMaterial(water){return new T.ShaderMaterial({
   side:T.DoubleSide,transparent:water,depthWrite:!water,
   uniforms,defines:{FAULT_SLOT:slot,...(water?{WATER_SURFACE:1}:{})},
   vertexShader:`uniform vec2 pulses[2];varying float crest;uniform vec3 state;uniform float time;uniform vec2 inlets[2];varying vec3 channelPoint;
    ${faultMaskGLSL}
    ${trenchBedGLSL}
    void main(){
     float z=position.y*(state.y+${FAULT_RIM_MARGIN.toFixed(1)});
     #ifdef WATER_SURFACE
     float halfWidth=faultWidth(z)*${FAULT_WATER_WIDTH_SCALE}+spreadAt(z,FAULT_SLOT)+${FAULT_MESH_PADDING};
     #else
     float halfWidth=faultWidth(z)+${FAULT_BLEND}*.25+${FAULT_MESH_PADDING};
     #endif
     // Include the blended fork in both meshes. The fragment shader chooses
     // exactly one owner. Away from the fork retain the narrow strip.
     if(faultState[1-FAULT_SLOT].x>=0.){
      vec4 axis=faults[FAULT_SLOT];
      float gap=abs(axisDistance(axis.xy+z*axis.zw,1-FAULT_SLOT));
      halfWidth=max(halfWidth,1.68*(1.-smoothstep(2.7,4.0,gap)));
     }
     crest=0.;
     vec3 p=vec3(faultCenter(z,state.y)+position.x*halfWidth,-.005,z);
     channelPoint=(modelMatrix*vec4(p,1.)).xyz;
     #ifdef WATER_SURFACE
     // The second trench bed is offset for depth testing. The two water
     // meshes instead share a world-space datum, even if their order flips.
     channelPoint.y=-.005-${FAULT_WATER_DEPTH};
     float settling=all(lessThan(abs(inlets[FAULT_SLOT]),vec2(998.)))?
      smoothstep(.18,2.1,state.x-state.y*${FAULT_TRAVEL_SECONDS_PER_METRE}-${FAULT_WATER_FEED_DELAY})*smoothstep(.0,1.35,state.y-abs(z)):0.;
     float wave=waveAt(z,FAULT_SLOT);
     // Keep the pool under the rim. Spill across the deck is a wet film,
     // not a second sheet rising over both banks.
     channelPoint.y+=wave*clamp(hydro.x*.13,-.03,.038)*smoothstep(0.,3.6,state.y-abs(z));
     float ripple=.011*sin(dot(channelPoint.xz,vec2(1.7,3.7))-time*5.2)
                 +.006*sin(dot(channelPoint.xz,vec2(-4.2,6.1))+time*8.);
     channelPoint.y+=ripple*mix(1.-.85*settling,.56,wave);
     for(int i=0;i<2;i++){
      if(time-pulses[i].y>4.||faultState[i].x<0.)continue;
      vec2 q=faultLocal(channelPoint.xz,i);
      float age=time-pulses[i].y-abs(q.y-pulses[i].x)/${surgeSpeed};
      float t=clamp(age/${surgeDuration},0.,1.);
      float rim=abs(q.x)/faultWidth(q.y);
      crest=max(crest,4.*t*(1.-t)*(1.-smoothstep(.18,.96,rim))*(1.-smoothstep(faultState[i].y-.35,faultState[i].y,abs(q.y))));
     }
     // A crossing has one crest height. Local z differs in oblique channels.
     channelPoint.y+=crest*(1.46+.16*sin(channelPoint.z*14.-time*11.)+.08*sin(channelPoint.x*24.+time*15.));
     #else
     // Cut the shared bed at the same position and depth in both strips.
     vec2 first=faultLocal(channelPoint.xz,0),second=faultLocal(channelPoint.xz,1);
     float firstEdge=abs(first.x)-faultWidth(first.y);
     float secondEdge=abs(second.x)-faultWidth(second.y);
     const int slot=FAULT_SLOT,otherSlot=1-FAULT_SLOT;
     float ownEdge=slot==0?firstEdge:secondEdge;
     float otherEdge=slot==0?secondEdge:firstEdge;
     float otherAlong=slot==0?second.y:first.y;
     vec3 otherState=faultState[otherSlot];
     float otherReach=otherState.x*${FAULT_OPEN_SPEED.toFixed(1)}-abs(otherAlong-otherState.z);
     if(otherState.x<0.)otherEdge=100.;
     else otherEdge+=max(0.,-otherReach)*4.;
     float bankEdge=joinedFaultEdge(ownEdge,otherEdge,first,second,channelPoint.xz);
     channelPoint.y=.004-trenchDepth(bankEdge);
     #endif
     gl_Position=projectionMatrix*viewMatrix*vec4(channelPoint,1.);
    }`,
   fragmentShader:`varying float crest;uniform sampler2D stone;
    varying vec3 channelPoint;
    ${faultMaskGLSL}
    ${stoneTerraceGLSL}
    #ifdef WATER_SURFACE
    ${waterSurfaceGLSL}
    uniform vec2 inlets[2];
    float waterSide(vec2 local,int slot){
     return local.x/(faultWidth(local.y)*${FAULT_WATER_WIDTH_SCALE});
    }
    float distanceToInlet(float z,int slot){
     vec2 distances=abs(vec2(z)-inlets[slot]);
     return min(distances.x,distances.y);
    }
    float waterFill(vec2 local,int slot){
     vec3 state=faultState[slot];
     if(!faultOpen(local.y,state))return 0.;
     float arrival=state.x-distanceToInlet(local.y,slot)*${FAULT_TRAVEL_SECONDS_PER_METRE}-${FAULT_WATER_FEED_DELAY};
     vec4 path=routes[slot];
     float downstream=(local.y-path.x)*path.w;
     if(path.w!=0.&&downstream>=0.)arrival=max(arrival,state.x-path.z-downstream*${FAULT_TRAVEL_SECONDS_PER_METRE});
     return smoothstep(${FEED_FADE_START},${FEED_FADE_END},arrival);
    }
    #endif
    void main(){
     const int slot=FAULT_SLOT;
     const int otherSlot=1-FAULT_SLOT;
     vec2 local=faultLocal(channelPoint.xz,slot);
     if(!faultOpen(local.y,faultState[slot])||!insideStoneTerraceFace(channelPoint))discard;
     vec2 other=faultLocal(channelPoint.xz,otherSlot);
     #ifdef WATER_SURFACE
     float inflow=waterFill(local,slot);
     if(inflow<.01)discard;
     float otherFill=waterFill(other,otherSlot);
     vec4 path=routes[slot];
     float own=abs(local.x)-faultWidth(local.y)*${FAULT_WATER_WIDTH_SCALE};
     float adjacent=abs(other.x)-faultWidth(other.y)*${FAULT_WATER_WIDTH_SCALE};
     float poolDistance=junctionDistance(channelPoint.xz);
     float shore=own;
     float junction=0.;
     if(otherFill>=.01){
      if(adjacent<own||(adjacent==own&&otherSlot<slot))discard;
      shore=mergedShore(mergedShore(own,adjacent),poolDistance+${JOIN_SHORE});
      junction=(1.-smoothstep(.0,.72,poolDistance))*min(inflow,otherFill);
     }
     if(shore>=0.)discard;
     float edge=-shore/(2.*faultWidth(local.y)*${FAULT_WATER_WIDTH_SCALE});
     float u=waterSide(local,slot)*.5+.5;
     float metres=distanceToInlet(local.y,slot);
     float rimDistance=faultState[slot].y-abs(local.y);
     float inlet=exp(-abs(rimDistance)*1.3)*.45;
     vec3 normal=normalize(cross(dFdx(channelPoint),dFdy(channelPoint)));
     if(normal.y<0.)normal=-normal;
     bool meeting=all(lessThan(abs(inlets[slot]),vec2(998.)));
     float sinceMeeting=faultState[slot].x-faultState[slot].y*${FAULT_TRAVEL_SECONDS_PER_METRE}-${FAULT_WATER_FEED_DELAY};
     float calm=meeting?smoothstep(.18,2.1,sinceMeeting):0.;
     float collision=meeting?exp(-abs(local.y)*1.65)*smoothstep(-.12,.26,sinceMeeting)*(1.-smoothstep(.32,1.3,sinceMeeting)):0.;
     float connected=waveAt(local.y,slot);
     calm*=1.-connected;
     collision*=1.-connected;
     if(meeting&&connected>0.){
      float distanceAlongArm=faultState[slot].y+local.y*sign(path.x-local.y);
      metres=mix(metres,distanceAlongArm,connected);
     }
     if(path.w!=0.){
      float downstream=(local.y-path.x)*path.w;
      float wake=exp(-abs(downstream)*.85)*smoothstep(0.,.34,faultState[slot].x-path.z);
      inlet+=.14*wake;
      junction=max(junction,.75*wake);
     }
     float current=metres*${FAULT_TRAVEL_SECONDS_PER_METRE}-time;
     float downstreamFlow=smoothstep(.0,1.,(local.y-path.x)*path.w);
     if(downstreamFlow>0.)current-=hydro.z;
     float turbulence=.36*connected*exp(-abs(local.y-path.x)*.85)*min(1.,hydro.y+.2);
     vec2 q=vec2(local.x,local.y-path.x);
     float curl=sin(length(q)*13.-time*6.+atan(q.y,q.x)*2.);
     normal=normalize(normal+vec3(q.y,.0,-q.x)*turbulence*curl*.35);
     vec4 water=shadeWater(channelPoint,normal,u+.09*turbulence*curl,current,float(slot),edge,inlet+collision,0.,max(inlet,junction));
     float froth=turbulence*smoothstep(.34,.83,noise(q*6.+curl*.53+time*.4)+curl*.19);
     water.rgb=mix(water.rgb,vec3(.82,.93,.96),froth*.83);
     water.a=min(.97,water.a+froth*.24+.045*downstreamFlow*hydro.y);
     if(calm>0.){
      float ripple=noise(channelPoint.xz*3.+vec2(time*.18,-time*.11))-.5;
      vec3 stillNormal=normalize(vec3(ripple*.08,1.,normal.z*.23));
      float grazing=pow(1.-abs(dot(stillNormal,normalize(cameraPosition-channelPoint))),4.);
      vec3 still=mix(vec3(.073,.184,.205),vec3(.55,.72,.81),grazing)+.036*ripple;
      float pool=calm*smoothstep(.0,1.35,rimDistance)*(1.-junction);
      water=mix(water,vec4(still,.43+.42*grazing),pool);
     }
     if(junction>.0){
      // Sample a continuous current across both branches. No local UV seam
      // and no internal foam bands where the banks have been eroded.
      vec2 flow=channelPoint.xz+vec2(.11,.48)*time;
      float grain=noise(flow*3.2)-.5;
      float chop=noise(flow*6.3+vec2(-time*.5,grain))-.5;
      vec3 surface=normalize(vec3(grain*.18,1.,chop*.17));
      float viewAngle=1.-abs(dot(surface,normalize(cameraPosition-channelPoint)));
      float grazing=pow(viewAngle,4.);
      vec3 pool=mix(vec3(.087,.179,.19),vec3(.54,.73,.81),grazing)+.045*grain+.022*chop;
      float foam=texture2D(foamMap,flow*.54+grain*.09).r;
      float lace=(1.-smoothstep(.0,.14,-shore))*smoothstep(.18,.68,foam+chop*.32);
      float wisps=smoothstep(.52,.9,foam+grain*.24)*.17;
      water=mix(water,vec4(mix(pool,vec3(.68,.81,.84),lace*.5+wisps),.26+.4*grazing+.33*lace+wisps),junction);
     }
     float spray=crest*smoothstep(.23,.82,noise(channelPoint.xz*8.+time*1.8)+crest*.22);
     water.rgb=mix(water.rgb,vec3(.75,.91,.98),spray*.84);
     float threads=noise(vec2(local.y*16.,channelPoint.y*3.-time*7.));
     float strands=noise(vec2(local.y*53.+channelPoint.x*11.,channelPoint.y*5.-time*7.));
     if(crest>.25&&strands<.23*crest)discard;
     water.rgb=mix(water.rgb,vec3(.28,.55,.66),crest*(.66-.44*threads));
     water.rgb=mix(water.rgb,vec3(.92,.98,1.),smoothstep(.52,.76,strands)*crest);
     water.a=mix(water.a,.12+.34*threads+.48*strands,crest);
     gl_FragColor=vec4(water.rgb,water.a*max(inflow,otherFill)*smoothstep(-.06,.76,rimDistance));
     #else
     float edge=faultEdge(local,faultState[slot]);
     float otherEdge=faultEdge(other,faultState[otherSlot]);
     if(otherEdge<edge||(otherEdge==edge&&otherSlot<slot))discard;
     if(joinedFaultEdge(edge,otherEdge,local,other,channelPoint.xz)>.044)discard;
     vec3 n=normalize(cross(dFdx(channelPoint),dFdy(channelPoint)));
     vec2 rockUv=vec2(local.y*.42,channelPoint.y*.8+local.x*.28);
     // Match the bed texture across the ownership boundary on the floor.
     float floorBlend=1.-smoothstep(-.80,-.68,channelPoint.y);
     rockUv=mix(rockUv,channelPoint.xz*.28,floorBlend);
     vec3 strata=texture2D(stone,rockUv).rgb;
     float veins=sin(channelPoint.y*37.+strata.r*5.+sin(mix(local.y,channelPoint.z,floorBlend)*4.));
     float relief=.72+.28*max(0.,dot(n,normalize(vec3(-.65,.75,.32))));
     vec3 color=strata*mix(.29,.87,smoothstep(-.81,.0,channelPoint.y))*relief*(.92+.08*veins);
     color+=vec3(.058,.052,.043)*smoothstep(-.13,0.,channelPoint.y);
     gl_FragColor=vec4(color,1.);
     #endif
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
  });}
  const root=new T.Group();
  root.name='进水裂缝';root.visible=false;group.add(root);
  for(const water of [false,true]){
   const mesh=new T.Mesh(water?channel:bed,channelMaterial(water));
   if(water)mesh.renderOrder=3;
   mesh.frustumCulled=false;root.add(mesh);
  }
  const drops=new T.BufferGeometry();
  const seeds=new Float32Array(3*2400);
  for(let i=0;i<seeds.length;i++)seeds[i]=(i*.61803398875+Math.sin(i*43.12)*.42+1)%1;
  drops.setAttribute('position',new T.BufferAttribute(seeds,3));
  const spray=new T.Points(drops,new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,
   vertexShader:`uniform float time;uniform vec3 state;uniform vec2 pulses[2],inlets[2];varying float opacity;
    ${faultShapeGLSL}
    void main(){
     float z=(position.x*2.-1.)*state.y;
     vec2 pulse=pulses[${slot}],feed=inlets[${slot}];
     float age=time-pulse.y-abs(z-pulse.x)/${surgeSpeed}-.16*position.y;
     float t=age/(.46+.34*position.z);
     float wet=state.x-min(abs(z-feed.x),abs(z-feed.y))*${FAULT_TRAVEL_SECONDS_PER_METRE}-${FAULT_WATER_FEED_DELAY};
     if(t<=0.||t>=1.||wet<0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;opacity=0.;return;}
     float x=faultCenter(z,state.y)+(position.y-.5)*(.24+1.36*t);
     vec4 eye=modelViewMatrix*vec4(x,4.*t*(1.-t)*(.82+1.12*position.z),z,1.);
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp((22.+position.y*23.)/max(.1,-eye.z),1.,6.);
     opacity=.84*sin(t*3.14159);
    }`,
   fragmentShader:`varying float opacity;
    void main(){gl_FragColor=vec4(.85,.96,1.,opacity*(1.-smoothstep(.18,.5,length(gl_PointCoord-.5))));}`
  }));
  spray.frustumCulled=false;spray.renderOrder=4;spray.visible=false;
  root.add(spray);root.userData.spray=spray;
  return root;
 });
 const grid=new T.PlaneGeometry(2,1,MOUTH_COLS,RUN_ROWS+DROP_ROWS);
 const mouths=Array.from({length:4},(_,i)=>{
  const slot=i>>1;
  const mesh=new T.Mesh(grid,mouthMaterial(clock,foamMap,faultState[slot],slot,routes[slot],hydro));
  mesh.renderOrder=3;mesh.userData.cameraOcclusion=false;
  mesh.frustumCulled=false;mesh.visible=false;
  group.add(mesh);return mesh;
 });
 const faultStarts=[Infinity,Infinity];
 function connectDrain(){
  const cliff=mouths.findIndex(m=>m.visible&&m.material.uniforms.fall.value);
  const outlet=cliff>=0?cliff:mouths.findIndex(m=>m.visible&&m.material.uniforms.outlet.value);
  if(outlet<0)return;
  const drain=outlet>>1,branch=1-drain;
  const branchFeeds=[faultInlets[branch].x,faultInlets[branch].y].filter(v=>Math.abs(v)<998);
  if(!branchFeeds.length)return;
  const a=faults[branch],b=faults[drain],ha=faultState[branch].y,hb=faultState[drain].y;
  // Trace the bent channel once, choosing the deepest overlap of the two water strips.
  let best=Infinity,crossA=0,crossB=0;
  for(let u=-ha+.05;u<ha;u+=.05){
   const bend=faultCenter(u,ha);
   const x=a.x-b.x+a.z*u+a.w*bend,z=a.y-b.y+a.w*u-a.z*bend;
   const v=x*b.z+z*b.w;
   if(Math.abs(v)>=hb)continue;
   const gap=Math.abs(x*b.w-z*b.z-faultCenter(v,hb));
   if(gap>=faultWidth(v)*FAULT_WATER_WIDTH_SCALE||gap>=best)continue;
   best=gap;crossA=u;crossB=v;
  }
  if(!Number.isFinite(best))return;
  const connected=Math.max(...faultStarts);
  const arrival=Math.max(connected,faultStarts[branch]+FAULT_WATER_FEED_DELAY+Math.min(...branchFeeds.map(v=>Math.abs(v-crossA)))*FAULT_TRAVEL_SECONDS_PER_METRE);
  drainSlot=drain;
  const mouth=mouths[outlet].material.uniforms.startDir.value;
  const throat=2*faultWidth((outlet%2?1:-1)*hb)*FAULT_WATER_WIDTH_SCALE*(cliff>=0?Math.abs(mouth.w):1);
  const fromBank=(i,d)=>faultStarts[i]+FAULT_WATER_FEED_DELAY+d*FAULT_TRAVEL_SECONDS_PER_METRE;
  basin.connect(connected,cliff<0?throat:throat*(.14+.86*T.MathUtils.smoothstep(throat,.63,.88)),[...branchFeeds.map(v=>fromBank(branch,Math.abs(v-crossA))),
   fromBank(drain,Math.abs(crossB-(outlet%2?-hb:hb)))],Math.max(3,(ha+hb)*.27));
  routes[branch].set(crossA,connected-faultStarts[branch],arrival-faultStarts[branch],0);
  routes[drain].set(crossB,connected-faultStarts[drain],arrival-faultStarts[drain],outlet%2?1:-1);
 }
 let nextFault=0;
 group.userData.openFault=({x,z,heading,length,impactOffset,at})=>{
  if(nextFault>=channels.length)return;
  const slot=nextFault++;
  const sine=Math.sin(heading),cosine=Math.cos(heading),half=length/2;
  faults[slot].set(x,z,sine,cosine);
  faultState[slot].set(0,half,impactOffset);
  faultStarts[slot]=at;
  const root=channels[slot];
  root.position.set(x,slot*.003,z);
  root.rotation.y=heading;
  root.visible=true;
  const ends=[-1,1].map(sign=>{
   const dx=sine*sign,dz=cosine*sign;
   const end={sign,dx,dz,x:x+dx*half,z:z+dz*half};
   // Probe beyond the flared foot of the rock, into the body of the stream.
   for(let d=1.4;d<=4.2;d+=.2){
    const px=end.x+dx*d,pz=end.z+dz*d;
    if(pz<cliffEdge(px)+.4)break;
    if(wetnessAt(px,pz)>.70){end.bank={x:px,z:pz};break;}
   }
   return end;
  });
  const inclined=Math.abs(cosine)>=ONE_WAY_SLOPE-1e-10;
  for(const end of ends)end.inlet=Boolean(end.bank)&&(!inclined||end.dz>0);
  const twoSided=ends.every(end=>end.inlet);
  faultInlets[slot].set(999,999);
  if(!ends.some(end=>end.inlet))return;
  faultInlets[slot].set(ends[0].inlet?-half:999,ends[1].inlet?half:999);
  for(const end of ends){
   if(!end.bank&&end.dz>=0)continue;
   const mesh=mouths[slot*2+(end.sign>0?1:0)],u=mesh.material.uniforms;
   const {x,z,dx,dz,bank,sign}=end;
   const endX=bank?.x??x+dx*Math.max(.1,Math.min(1.3,(z-cliffEdge(x))*.35));
   const endZ=bank?.z??Math.min(z-.32,cliffEdge(endX)-.08);
   u.startDir.value.set(x,z,dx,dz);
   u.endSign.value.set(endX,endZ,sign);
   u.span.value=Math.hypot(endX-x,endZ-z);
   u.outlet.value=!end.inlet;u.fall.value=!bank;u.twoSided.value=twoSided;
   mesh.name=bank?'裂隙汇流':'裂隙崖瀑';
   mesh.visible=true;
  }
  if(nextFault===2)connectDrain();
 };
 group.userData.hasWaterAt=(x,z,time)=>{
  if(!onShelf(x,z))return false;
  if(Math.hypot(x,z)>11.25&&wetnessAt(x,z)>WATER_FOOTING_THRESHOLD)return true;
  let firstEdge,firstAxis;
  for(let slot=0;slot<nextFault;slot++){
   const {x:fx,y:fz,z:sine,w:cosine}=faults[slot];
   const dx=x-fx,dz=z-fz,s=dx*sine+dz*cosine;
   const age=time-faultStarts[slot],{y:half,z:impactOffset}=faultState[slot];
   if(Math.abs(s)>=half||Math.abs(s-impactOffset)>=age*FAULT_OPEN_SPEED)continue;
   const lateral=dx*cosine-dz*sine-faultCenter(s,half);
   const dist=Math.abs(s-routes[slot].x);
   const spill=hydro.w*T.MathUtils.smoothstep(age-routes[slot].y-dist/WAVE_SPEED,0,.72)*(1-T.MathUtils.smoothstep(dist,0,3));
   const edge=Math.abs(lateral)-faultWidth(s)*FAULT_WATER_WIDTH_SCALE;
   if(edge>=spill&&(nextFault<2||edge>1.5))continue;
   const inlets=faultInlets[slot];
   const travel=Math.min(Math.abs(s-inlets.x),Math.abs(s-inlets.y))*FAULT_TRAVEL_SECONDS_PER_METRE;
   const route=routes[slot],downstream=(s-route.x)*route.w;
   const viaBranch=route.w&&downstream>=0?route.z+downstream*FAULT_TRAVEL_SECONDS_PER_METRE:Infinity;
   const arrival=age-Math.min(travel+FAULT_WATER_FEED_DELAY,viaBranch);
   if(T.MathUtils.smoothstep(arrival,FEED_FADE_START,FEED_FADE_END)<WATER_FOOTING_THRESHOLD)continue;
   if(edge<spill)return true;
   const axis=dx*cosine-dz*sine;
   if(firstEdge!=null){
    const pool=Math.hypot(axis,firstAxis)*Math.SQRT1_2-JOIN_RADIUS+JOIN_SHORE;
    return mergedShore(mergedShore(firstEdge,edge),pool)<0;
   }
   firstEdge=edge;firstAxis=axis;
  }
  return false;
 };
 const upheaval=createUpheaval(group,stone);
 group.userData.upheaval=upheaval;
 group.userData.surge=event=>{
  for(let i=0;i<nextFault;i++){
   const hit=intersection(faults[i],faultState[i].y,event,group.userData.hasWaterAt);
   if(!hit)continue;
   pulses[i].set(hit.origin,hit.at);pulses[i].hit=false;pulses[i].pendingAudio=true;
   bankWave.value=hit.at+.55;
  }
 };
 group.userData.checkSurges=(battle,pose)=>{
  for(let i=0;i<nextFault;i++){
   const pulse=pulses[i];
   if(pulse.pendingAudio&&battle.enemyTime>=pulse.y){
    pulse.pendingAudio=false;
    battle.emit('stoneSurge');
   }
   surgeContact(faults[i],faultState[i].y,pulse,battle.enemyTime,pose,battle,group.userData.hasWaterAt);
  }
 };
 group.userData.clearFaults=()=>{
  bankWave.value=-100;
  for(const pulse of pulses){pulse.set(0,-100);pulse.pendingAudio=false;}
  upheaval.clear();
  for(const mesh of mouths)mesh.visible=false;
  drainSlot=-1;basin.reset();hydro.set(0,0,0,0);
  nextFault=0;
  for(let slot=0;slot<channels.length;slot++){
   routes[slot].set(0,1e6,1e6,0);
   faultState[slot].set(-1,0,0);faultStarts[slot]=Infinity;channels[slot].visible=false;
  }
 };

 // Terrain pieces break up the rock face without introducing new collision bodies.
 const crags=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),rock,44);
 const pose=new T.Object3D();
 for(let i=0;i<crags.count;i++){
  const side=i%2?-1:1,row=Math.floor(i/2);
  const x=side*(7+(row%11)*2.05),y=(row<11?3:13)+5*Math.sin(row*1.91);
  pose.position.set(x,y,21+Math.abs(x)*.17+Math.sin(row*2.1));
  pose.rotation.set(.27*Math.cos(i),i*1.28,.25*Math.sin(i));
  pose.scale.set(1.8+1.1*(1+Math.sin(i*3.7)),4+2.5*(1+Math.cos(i*1.87)),1.65+Math.abs(Math.cos(i))*1.4);
  pose.updateMatrix();crags.setMatrixAt(i,pose.matrix);
 }
 crags.name='层叠岩脊';crags.userData.cameraOcclusion=false;group.add(crags);
 const waterfall=add('上方主瀑',waterRibbon([
  [0,34,25,9],[0,30,22.1,9],[.2,26,20.6,9.2],[.2,18,19.55,9.7],[.1,9,19.2,10.25],
  [0,2,18.7,10.7],[0,.16,17.95,10.9],[0,-.57,16.65,11.25],[0,-.62,15.3,12],[0,-.64,14.05,12.45],
 ],.4),waterMaterial(clock,foamMap,.4,1));
 waterfall.renderOrder=2;
 add('主瀑通往石台的浅流',waterRibbon([
  [0,-.615,17.5,10.9],[0,-.63,15.4,11.1],[0,-.65,12.7,10.7],[0,-.67,10.75,9.9],
 ],.36),waterMaterial(clock,foamMap,.36,0,{inletSheet:true})).renderOrder=3;
 for(const side of [-1,1]){
  const rows=spillway.map(([x,y,z,width])=>[x*side,y,z,width]);
  add(side<0?'左侧溪流与崖瀑':'右侧溪流与崖瀑',waterRibbon(rows,side),waterMaterial(clock,foamMap,side,0,{bankWave})).renderOrder=3;
 }
 const mist=mistMaterial(clock);
 for(const [x,y,z,width,height] of [[0,.65,16.1,12,3.9],[2.8,1.45,17.4,11,4.6],[-3.6,1.1,16.9,9,3.4],[-12,-1.65,SHELF_FRONT-.9,14,3],[12,-1.65,SHELF_FRONT-.9,14,3],[-11,-10,-13.7,19,6],[11,-10,-13.7,19,6]]){
  const cloud=add('瀑布水雾',new T.PlaneGeometry(width,height),mist);
  cloud.position.set(x,y,z);cloud.renderOrder=4;
 }
 group.add(waterfallSpray(clock));
 group.userData.update=time=>{
  upheaval.update(time);
  clock.value=time;
  if(drainSlot>=0){
   basin.advance(time);
   const excess=Math.max(0,basin.depth-BANK_HEIGHT);
   hydro.set(basin.depth-.3,Math.min(1.4,Math.max(0,basin.outflow/STREAM_RATE-1)*.5),basin.phase,Math.min(1.35,excess*12));
  }
  for(let slot=0;slot<nextFault;slot++){
   faultState[slot].x=Math.max(0,time-faultStarts[slot]);
   const age=time-pulses[slot].y;
   channels[slot].userData.spray.visible=age>=0&&age<4;
  }
 };
 return group;
}
