import {
  BufferGeometry, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial, Raycaster,
  Skeleton, SkinnedMesh, Triangle, Uint16BufferAttribute, Vector3,
} from 'three';

const bodyMaterials = new Set(['Original frog baked colors', 'Frog golden skin']);
const bodyRayMaterial = new MeshBasicMaterial();

export function createFrogGarments(model, frame, bones) {
  // Flush bindMatrixInverse after scaling the player. updateWorldMatrix alone
  // skips SkinnedMesh.updateMatrixWorld and can sample the wrong torso.
  model.updateWorldMatrix(true, false);
  model.updateMatrixWorld(true);
  const size = frame.max.y - frame.min.y;
  const origin = frame.getCenter(new Vector3());
  origin.y = frame.min.y;
  const fitBones = [...bones];
  for (const name of ['spine005','spine006','pelvisL','pelvisR','breastL','breastR','shoulderL','shoulderR','upper_armL','upper_armR']) {
    fitBones.push(model.getObjectByName(name));
  }
  const jointByName = new Map(fitBones.map((bone,index)=>[bone.name,index]));
  const skeleton = new Skeleton(fitBones);
  const jointHeight = bones.map(bone =>
    (model.worldToLocal(bone.getWorldPosition(new Vector3())).y - origin.y)/size);
  const shell = [];
  const sample = new Vector3();
  model.traverse(source => {
    if (!source.isSkinnedMesh || !bodyMaterials.has(source.material.name)) return;
    const points = source.geometry.getAttribute('position');
    const positions = new Float32Array(points.count * 3);
    for(let i=0;i<points.count;i++){
      source.getVertexPosition(i, sample).applyMatrix4(source.matrixWorld);
      model.worldToLocal(sample).toArray(positions, i*3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setIndex(source.geometry.index);
    const mesh=new Mesh(geometry,bodyRayMaterial);
    mesh.userData.source=source;
    const joints=source.geometry.getAttribute('skinIndex');
    const weights=source.geometry.getAttribute('skinWeight');
    const torsoInfluence=new Float32Array(points.count);
    for(let i=0;i<points.count;i++){
      for(let slot=0;slot<4;slot++){
        const name=source.skeleton.bones[joints.getComponent(i,slot)].name;
        if(/^(?:spine|pelvis|breast|shoulder)/.test(name)){
          torsoInfluence[i]+=weights.getComponent(i,slot);
        }
      }
    }
    mesh.userData.torsoInfluence=torsoInfluence;
    shell.push(mesh);
  });
  const triangle=new Triangle();
  const barycentric=new Vector3();
  const ray=new Raycaster();
  const candidates=[];
  const side=new Vector3();

  const hits=new Map();
  function surface(angle,height,clearance,offsetZ=0){
    side.set(Math.sin(angle),0,Math.cos(angle));
    ray.ray.origin.copy(origin).addScaledVector(side,size*.6);
    ray.ray.origin.y+=height*size;
    ray.ray.origin.z+=offsetZ*size;
    const key=angle+':'+height+':'+offsetZ;
    let hit=hits.get(key);
    if(!hits.has(key)){
      ray.ray.direction.copy(side).negate();
      ray.far=size*.6;
      candidates.length=0;
      ray.intersectObjects(shell,false,candidates);
      // Favor the torso over nearby arms and avoid fitting a hem to the inner
      // wall of an overlapping skin patch.
      hit=candidates.find(({face:{a,b,c},object})=>{
        const weights=object.userData.torsoInfluence;
        return weights[a]+weights[b]+weights[c]>=1.5;
      })??candidates.at(-1);
      hits.set(key,hit);
    }
    const point=(hit?.point.clone() ?? ray.ray.origin.clone().addScaledVector(side,-size*.43))
      .addScaledVector(side,clearance*size);
    return {point,hit};
  }

  function jointWeights(hit,height,angle,follow){
    if(follow && hit){
      const {a,b,c}=hit.face;
      const posed=hit.object.geometry.getAttribute('position');
      triangle.a.fromBufferAttribute(posed,a);
      triangle.b.fromBufferAttribute(posed,b);
      triangle.c.fromBufferAttribute(posed,c);
      triangle.getBarycoord(hit.point,barycentric);
      const source=hit.object.userData.source;
      const sourceJoints=source.geometry.getAttribute('skinIndex');
      const sourceWeights=source.geometry.getAttribute('skinWeight');
      const totals=new Map();
      for(const [vertex,factor] of [[a,barycentric.x],[b,barycentric.y],[c,barycentric.z]]){
        for(let slot=0;slot<4;slot++){
          const weight=sourceWeights.getComponent(vertex,slot)*factor;
          if(weight<=1e-6)continue;
          const name=source.skeleton.bones[sourceJoints.getComponent(vertex,slot)].name;
          const joint=jointByName.get(name)??(height>.63?4:height<.34?0:2);
          if(name.startsWith('upper_arm')){
            // Fade off the upper-arm influence at the sleeve opening.
            const sleeve=0.55*MathUtils.smoothstep(height,.56,.70)
              *MathUtils.smoothstep(Math.abs(Math.sin(angle)),.70,.95);
            const shoulder=jointByName.get(name.replace('upper_arm','shoulder'));
            totals.set(shoulder,(totals.get(shoulder)??0)+weight*(1-sleeve));
            totals.set(joint,(totals.get(joint)??0)+weight*sleeve);
          }else{
            totals.set(joint,(totals.get(joint)??0)+weight);
          }
        }
      }
      const leading=[...totals].sort((a,b)=>b[1]-a[1]).slice(0,4);
      const mass=leading.reduce((sum,entry)=>sum+entry[1],0);
      if(mass>0){
        while(leading.length<4)leading.push([0,0]);
        return leading.map(([joint,weight])=>[joint,weight/mass]);
      }
    }
    const upper=jointHeight.findIndex(y=>y>=height);
    const b=upper<0?bones.length-1:upper;
    const a=Math.max(0,b-1);
    const weight=a===b?1:MathUtils.smoothstep(height,jointHeight[a],jointHeight[b]);
    return [[a,1-weight],[b,weight],[0,0],[0,0]];
  }

  function patch(material,{columns=24,rows=7,curve,follow=true}){
    const positions=[],indices=[],weights=[],joints=[],samples=[],uv=[];
    const stride=columns+1;
    for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
      uv.push(col/columns,1-row/rows);
      const [angle,height,clearance]=curve(col/columns,row/rows);
      const {point,hit}=surface(angle,height,clearance);
      const radius=Math.hypot(point.x-origin.x,point.z-origin.z);
      samples.push({angle,height,hit,radius});
      if(row<rows&&col<columns){
        const i=row*stride+col,n=i+stride;
        indices.push(i,n,i+1,i+1,n,n+1);
      }
    }
    // A radial ray can jump across a skin seam. Limit isolated jumps against
    // the surrounding cloth samples while retaining the authored folds.
    const radialLimit=size*.027;
    const radii=samples.map(({radius})=>radius);
    for(let pass=0;pass<2;pass++){
      const previous=radii.slice();
      for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
        const index=row*stride+col;
        const adjacent=[];
        if(col>0)adjacent.push(previous[index-1]);
        if(col<columns)adjacent.push(previous[index+1]);
        if(row>0)adjacent.push(previous[index-stride]);
        if(row<rows)adjacent.push(previous[index+stride]);
        adjacent.sort((a,b)=>a-b);
        const middle=adjacent.length/2;
        const median=(adjacent[Math.floor(middle)]+adjacent[Math.ceil(middle)-1])*.5;
        radii[index]=MathUtils.clamp(previous[index],median-radialLimit,median+radialLimit);
      }
    }
    for(const [i,{angle,height,hit}] of samples.entries()){
      positions.push(origin.x+Math.sin(angle)*radii[i],origin.y+height*size,origin.z+Math.cos(angle)*radii[i]);
      for(const [joint,weight] of jointWeights(hit,height,angle,follow)){
        joints.push(joint);
        weights.push(weight);
      }
    }
    const geometry=new BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geometry.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4));
    geometry.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
    geometry.computeVertexNormals();
    const garment=new SkinnedMesh(geometry,material);
    garment.frustumCulled=false;
    model.add(garment);
    garment.updateWorldMatrix(true,false);
    garment.bind(skeleton,garment.matrixWorld);
    return garment;
  }

  return {patch, surface, dispose(){hits.clear();for(const mesh of shell)mesh.geometry.dispose();}};
}
