import * as T from 'three';
const DURATION=.45;
const FLOOR_CLEARANCE=.04;
export function createImpactRing(){
 const material=new T.MeshBasicMaterial({color:'#d9bd70',transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide});
 material.forceSinglePass=true;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 contact;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\ncontact=position.xy;');
  shader.fragmentShader='varying vec2 contact;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float a=atan(contact.y,contact.x+.0001),r=length(contact);
   float n=sin(a*17.+cos(a*9.)*3.)*.016+sin(a*32.)*.011;
   float outer=exp(-abs(r-.933-n)*62.);
   float inner=exp(-abs(r-.799+n*1.8)*38.);
   float rays=pow(.5+.5*cos(a*55.+sin(31.*a)*3.),6.)*smoothstep(.4,.85,r);
   diffuseColor.rgb+=vec3(.64,.59,.38)*outer;
   diffuseColor.a*=min(2.,outer*2.+inner*.75+rays+.26)*(1.-smoothstep(.93,1.,r))*smoothstep(.4,.7,r);
  `);
 };
 const mesh=new T.Mesh(new T.RingGeometry(.39,1,96),material);
 mesh.rotation.x=-Math.PI/2;
 mesh.visible=false;
 let elapsed=Infinity;
 return {mesh,
  clear(){elapsed=Infinity;mesh.visible=false;},
  trigger(x,z){elapsed=0;mesh.position.set(x,FLOOR_CLEARANCE,z);mesh.scale.setScalar(.55);material.opacity=.42;mesh.visible=true;},
  update(dt){
   if(!mesh.visible)return;
   elapsed+=dt;
   const progress=Math.min(1,elapsed/DURATION);
   mesh.visible=progress<1;
   mesh.scale.setScalar(.55+1.4*progress);
   material.opacity=.42*(1-progress);
  },
 };
}
