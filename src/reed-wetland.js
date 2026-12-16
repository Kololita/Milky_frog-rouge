import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';

// Both banks, the riverbed and the reed distribution share these world-space curves.
export const streamCenter = z => 4.4 + 2.9*Math.sin(.16*z+.4) + .78*Math.sin(.37*z);
export const streamWidth = z => 1.6 + .45*Math.sin(.25*z-.7) + .18*Math.sin(.69*z)+.13*Math.sin(1.7*z)+.06*Math.sin(3.2*z);
export const bankDistance = (x,z) => Math.abs(x-streamCenter(z))-streamWidth(z);

function colorTexture(file, repeat) {
 const texture = new THREE.TextureLoader().load(`./textures/reed-field/${file}.webp`);
 texture.colorSpace = THREE.SRGBColorSpace;
 texture.wrapS = repeat ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
 if(repeat) texture.wrapT = THREE.MirroredRepeatWrapping;
 texture.anisotropy = 8;
 return texture;
}

function ribbon(rows, columns, sample) {
 const positions=[], colors=[], uvs=[], indices=[];
 for(let iz=0;iz<=rows;iz++){
  const z=-38+76*iz/rows;
  for(let ix=0;ix<=columns;ix++){
   const [x,y,shore]=sample(z,ix/columns);
   positions.push(x,y,z); uvs.push(x,z); colors.push(shore,shore,shore);
   if(ix<columns && iz<rows){
    const a=iz*(columns+1)+ix,b=a+columns+1;
    indices.push(a,b,a+1,a+1,b,b+1);
   }
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 g.setIndex(indices); g.computeVertexNormals();
 return g;
}

// A single bounding sphere around a 76 m ribbon can include the whole arena.
// Test overlapping sections in local coordinates before invoking the mirror pass.
export function createRiverVisibility(channel,columns){
 const bounds=[],point=new THREE.Vector3(),stride=columns+1;
 const positions=channel.attributes.position;
 const step=12*stride;
 for(let start=0;start<positions.count-stride;start+=step){
  const box=new THREE.Box3();
  const end=Math.min(positions.count,start+step+stride);
  for(let i=start;i<end;i++)box.expandByPoint(point.fromBufferAttribute(positions,i));
  bounds.push(box.expandByScalar(.02));
 }
 const clip=new THREE.Matrix4(),frustum=new THREE.Frustum();
 return function inView(camera,world){
  clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(world);
  frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
  for(const box of bounds)if(frustum.intersectsBox(box))return true;
  return false;
 };
}

export function addWetland(field,clock,impacts,ripples) {
 const meadow=colorTexture('meadow',true), gravel=colorTexture('riverbed',true);
 const valley=colorTexture('valley',false);
 valley.mapping=THREE.EquirectangularReflectionMapping;
 const dome=new THREE.Mesh(new THREE.SphereGeometry(66,72,32),
  new THREE.MeshBasicMaterial({map:valley,side:THREE.BackSide,fog:false,depthWrite:false,toneMapped:false}));
 dome.scale.x=-1;
 dome.material.side=THREE.BackSide;
 dome.renderOrder=-5; dome.userData.cameraOcclusion=false; field.add(dome);

 const soil=new THREE.MeshStandardMaterial({map:meadow,roughness:.93});
 soil.onBeforeCompile=s=>{
  s.uniforms.gravel={value:gravel};
  s.fragmentShader='uniform sampler2D gravel;\n'+s.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   float mid=4.4+2.9*sin(.16*p.y+.4)+.78*sin(.37*p.y);
   float width=1.6+.45*sin(.25*p.y-.7)+.18*sin(.69*p.y)+.13*sin(1.7*p.y)+.06*sin(3.2*p.y);
   float margin=abs(p.x-mid)-width;
   float variation=.5+.5*sin(p.x*.91+sin(p.y*.68))*sin(p.y*.57);
   vec3 grass=mix(texture2D(map,p*.52).rgb,texture2D(map,vec2(-p.y,p.x)*.43+.31).rgb,.25*variation);
   vec3 stones=texture2D(gravel,p*.86).rgb;
   diffuseColor.rgb*=mix(stones*.80,grass*(.84+.25*variation),smoothstep(.02,.85,margin+.18*variation));
  `);
 };
 const terrain=ribbon(200,46,(z,u)=>{
  const mid=streamCenter(z), w=streamWidth(z);
  // Concentrate vertices on the two sloping banks and leave flat meadow inexpensive.
  const v=u*2-1, a=Math.abs(v);
  const offset=a<=.65?w*a/.65:w+((a-.65)/.35)*(52-w);
  const depth=Math.max(0,1-(offset/w)**2);
  return [mid+Math.sign(v)*offset,.008-.19*depth,1];
 });
 const ground=new THREE.Mesh(terrain,soil);ground.receiveShadow=true;field.add(ground);

 const columns=8;
 const channel=ribbon(240,columns,(z,u)=>[streamCenter(z)+(u*2-1)*streamWidth(z),0,1-(u*2-1)**2]);
 channel.rotateX(Math.PI/2);
 const river=new Reflector(channel,{textureWidth:672,textureHeight:384,clipBias:.002,multisample:0});
 river.rotation.x=-Math.PI/2;river.position.y=.003;
 const reflection=river.material.uniforms;
 river.material.dispose();
 const water=new THREE.MeshPhysicalMaterial({
  roughness:.09,metalness:0,ior:1.333,
  transparent:true,depthWrite:false
 });
 // The bed is locally shallow. Intersect the refracted view ray with it in world
 // coordinates so the stream stays sharp even at the viewport edge.
 water.onBeforeCompile=s=>{
  s.uniforms.wetlandTime=clock; s.uniforms.footImpulses={value:impacts}; s.uniforms.hasRipples=ripples;
  s.uniforms.riverGravel={value:gravel};
  s.uniforms.riverMirror=reflection.tDiffuse;s.uniforms.riverMatrix=reflection.textureMatrix;
  s.vertexShader='uniform mat4 riverMatrix; varying vec4 reflectedUV; varying vec3 riverPoint; varying float riverDepth;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n riverPoint=(modelMatrix*vec4(position,1.)).xyz; reflectedUV=riverMatrix*vec4(position,1.); riverDepth=color.r;');
  s.fragmentShader='uniform bool hasRipples; uniform vec4 footImpulses[16]; uniform sampler2D riverMirror; varying vec4 reflectedUV; uniform float wetlandTime; uniform sampler2D riverGravel; varying vec3 riverPoint; varying float riverDepth;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 p=riverPoint.xz;
   float drift=wetlandTime*.9;
   float bend=.46*cos(.16*p.y+.4)+.29*cos(.37*p.y);
   vec2 along=normalize(vec2(bend,1.)), across=vec2(along.y,-along.x);
   vec2 q=vec2(dot(p,across),p.y);
   float phase=2.5*sin(q.x*2.7+q.y*.8-drift*.4)+1.2*sin(q.y*2.3+q.x*.9);
   float capillary=1.-smoothstep(.02,.13,length(fwidth(p)));
   vec2 slope=along*(.067*cos(q.y*10.+phase-drift*2.8)+.031*cos(q.y*18.-q.x*4.-drift*3.9))
             +across*(.05*cos(q.x*7.+q.y*3.+drift)+capillary*.031*cos(q.x*39.+phase+q.y*19.-drift*4.));
   if(hasRipples)for(int i=0;i<16;i++){
    vec4 hit=footImpulses[i];float age=wetlandTime-hit.z;
    if(age<0.||age>2.3)continue;
    vec2 d=p-hit.xy;float r=length(d);float front=r-age*1.85;
    float envelope=exp(-front*front*11.-age*1.35);
    slope+=d/max(.04,r)*sin(front*28.)*.31*hit.w*envelope;
   }
   vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
   vec3 incident=normalize(riverPoint-cameraPosition);
   vec3 ray=refract(incident,n,1./1.333);
   vec2 bed=p+ray.xz*(riverDepth*.19/max(.15,-ray.y));
   float caustic=pow(.5+.5*cos(phase+q.y*13.-drift*2.5)*sin(q.x*9.+drift),8.);
   vec3 gravelColor=texture2D(riverGravel,bed*.86).rgb;
   diffuseColor.rgb=gravelColor*mix(vec3(.80),vec3(.59,.77,.72),riverDepth)*(1.+.48*caustic);
   diffuseColor.a=smoothstep(0.,.17,riverDepth)*.78;
  `).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(mat3(viewMatrix)*n);')
   .replace('#include <opaque_fragment>',`
    vec2 projected=reflectedUV.xy/reflectedUV.w;
    vec2 distortion=(mat3(viewMatrix)*vec3(slope.x,0.,slope.y)).xy*.047;
    float fresnel=.025+.975*pow(1.-clamp(dot(-incident,n),0.,1.),4.);
    vec3 reflectionColor=texture2D(riverMirror,clamp(projected+distortion,.001,.999)).rgb;
    outgoingLight=mix(outgoingLight,reflectionColor,fresnel);
    #include <opaque_fragment>`);
 };
 water.vertexColors=true;
 river.material=water;
 const reflect=river.onBeforeRender;
 const inView=createRiverVisibility(channel,columns);
 let lastRefresh=-Infinity,lastCamera=null;
 river.onBeforeRender=function(renderer,scene,camera){
  if(camera!==lastCamera || clock.value<lastRefresh || clock.value-lastRefresh>=1/24){
   if(!inView(camera,this.matrixWorld))return;
   this.userData.reflectBlades?.(true);
   try{
    reflect.call(this,renderer,scene,camera);
    lastRefresh=clock.value;lastCamera=camera;
   }finally{this.userData.reflectBlades?.(false);}
  }
 };
 river.name='清水浅溪';river.userData.cameraOcclusion=false;field.add(river);
 return meadow;
}
