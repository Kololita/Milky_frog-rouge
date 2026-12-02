const configured=new WeakSet();
const ACTOR_REFLECTION_SCALE=.30;

/** Configure actor surface lighting. Shadow casting uses separate depth materials. */
export function skipActorShadows(material){
 if(configured.has(material))return;
 configured.add(material);
 const compile=material.onBeforeCompile;
 const key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.vertexShader='#undef USE_SHADOWMAP\n'+shader.vertexShader;
  shader.fragmentShader='#undef USE_SHADOWMAP\n'+shader.fragmentShader;
  if(material.isMeshStandardMaterial){
   // Apply after lighting and occlusion so diffuse light and emission are unaffected.
   shader.fragmentShader=shader.fragmentShader.replace(
    'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
    `vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * ${ACTOR_REFLECTION_SCALE};`
   ).replace(
    'sheenSpecularDirect + sheenSpecularIndirect;',
    `(sheenSpecularDirect + sheenSpecularIndirect) * ${ACTOR_REFLECTION_SCALE};`
   ).replace(
    '( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;',
    `( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat * ${ACTOR_REFLECTION_SCALE};`
   );
  }
 };
 material.customProgramCacheKey=()=>key+'|actor-surface-lighting';
 material.needsUpdate=true;
}
