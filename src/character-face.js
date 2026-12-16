import {Color,Vector4} from 'three';

export const skins=[
  ['金桂','#ffb800'],['奶杏','#ffe2a4'],['桃花','#ff9e90'],
  ['青梅','#97d56f'],['薄荷','#66d9c1'],['雾蓝','#89bafb'],['藤紫','#bea0ee']
];
export const cheeks=[['无','#fff8e9'],['桃粉','#ef7280'],['杏橙','#ef6937'],['莓红','#b7365f']];
export const features={eyes:'眼睛大小',spacing:'眼距',mouth:'嘴宽',width:'脸颊宽度'};
export function faceValues(value){
  const clamp=(key,lo,hi)=>Number.isFinite(value?.[key])?Math.min(hi,Math.max(lo,Math.round(value[key]))):0;
  const face={skin:clamp('skin',0,skins.length-1),blush:clamp('blush',0,cheeks.length-1)};
  for(const key of Object.keys(features))face[key]=clamp(key,-100,100);
  return face;
}

// Work in the frog GLB's bind space after eyelid and mouth morphs, before
// skinning. The same displacement covers the eyelids, teeth and oral lining.
export function createFaceEditor(model){
  const shape=new Vector4(),skin=new Color(),rouge=new Color();
  const uniforms={
    faceShape:{value:shape},faceSkin:{value:skin},faceRouge:{value:rouge},
    usePigment:{value:0},useRouge:{value:0}
  };
  const seen=new Set();
  model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||mesh.userData.professionOutfit||!/^Frog |^Original frog |^Repaired inner arm/.test(mesh.material?.name))return;
    const material=mesh.material;
    if(seen.has(material))return;
    seen.add(material);
    const surface=/gold|skin|baked colors|hand colors/i.test(material.name);
    const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'|frog-face-'+Number(surface);
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader='uniform vec4 faceShape; varying vec3 facePoint;\n'+shader.vertexShader.replace(
        '#include <skinning_vertex>',`
        facePoint=position;
        if(position.y>.74){
          vec2 p=transformed.xy-vec2(-.027,0.);
          float side=sign(p.x);
          vec2 eye=vec2(side*.082,.972);
          float eyeWeight=1.-smoothstep(.037,.083,distance(p,eye));
          float lipWeight=1.-smoothstep(.048,.085,abs(p.y-.885));
          lipWeight*=1.-smoothstep(.067,.136,abs(p.x));
          float front=smoothstep(-.35,-.24,transformed.z);
          float faceWeight=smoothstep(.74,.89,p.y)*(1.-smoothstep(.98,1.067,p.y));
          transformed.xy+=((p-eye)*faceShape.x*.31+vec2(side*.015*faceShape.y,0.))*eyeWeight*front;
          transformed.x+=p.x*(.33*faceShape.z*lipWeight*front+.135*faceShape.w*faceWeight);
        }
        #include <skinning_vertex>
        `);
      if(surface){
        shader.fragmentShader='varying vec3 facePoint; uniform vec3 faceSkin,faceRouge; uniform float usePigment,useRouge;\n'+shader.fragmentShader.replace(
          '#include <color_fragment>',`
          #include <color_fragment>
          vec3 original=diffuseColor.rgb;
          float gold=smoothstep(.04,.28,original.r-original.b)*smoothstep(.04,.24,original.g-original.b);
          diffuseColor.rgb=mix(original,faceSkin*original.r,gold*usePigment);
          vec2 cheek=vec2(abs(facePoint.x+.027)-.092,facePoint.y-.92)/vec2(.034,.020);
          float blush=(1.-smoothstep(.22,1.,length(cheek)))*smoothstep(-.34,-.24,facePoint.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,faceRouge,.78*useRouge*blush*gold);
          `);
      }
    };
    material.needsUpdate=true;
  });
  return face=>{
    shape.set(face.eyes,face.spacing,face.mouth,face.width).multiplyScalar(.01);
    skin.set(skins[face.skin][1]);rouge.set(cheeks[face.blush][1]);
    uniforms.usePigment.value=Number(face.skin!==0);
    uniforms.useRouge.value=Number(face.blush!==0);
  };
}
