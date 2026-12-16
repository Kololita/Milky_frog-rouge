import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {textile} from './profession-textiles.js';
import * as THREE from 'three';
import {skipActorShadows} from './actor-shadows.js';
import {createFrogGarments} from './frog-garments.js';

const {Group, Mesh, MeshStandardMaterial, SphereGeometry, CylinderGeometry, TorusGeometry, Vector3} = THREE;
const sphere = new SphereGeometry(1, 16, 10);
const torus = new TorusGeometry(1, .14, 8, 24);
const rock = new THREE.DodecahedronGeometry(1);
const hatProfile = [new THREE.Vector2(0,-.48),new THREE.Vector2(1,-.48)];
for(let ring=0;ring<=24;ring++){
  const u=ring/24;
  hatProfile.push(new THREE.Vector2(1-.88*u,.51*u+.49*u*u-.5+(ring%2)*.018));
}
hatProfile.push(new THREE.Vector2(0,.5));
const wovenHat = new THREE.LatheGeometry(hatProfile,48);
const plate = new CylinderGeometry(.67, 1, 1, 7);
const band = new CylinderGeometry(1, 1, 1, 24);
const disk = new CylinderGeometry(1, 1, 1, 24);
disk.rotateX(Math.PI / 2);

function hairLock(i){
 const curve=new THREE.CatmullRomCurve3([[0,0,0],[.042,.032,.002],[.081,.051,.02],[.095,.093+.018*Math.sin(i*19),.039],[.083,.108+.019*Math.sin(i*19),.051]].map(p=>new Vector3(...p)));
 const geometry=new THREE.TubeGeometry(curve,10,.045,9);
 const pos=geometry.attributes.position,delta=new Vector3();
 for(let j=0;j<pos.count;j++){
  const t=geometry.attributes.uv.getX(j),center=curve.getPointAt(t);
  delta.fromBufferAttribute(pos,j).sub(center).multiplyScalar(1-.997*t**1.37).add(center);
  pos.setXYZ(j,delta.x,delta.y,delta.z);
 }
 geometry.computeVertexNormals();return geometry;
}

const palettes = {
  starlight:[[0x26345e,.84,0],[0xecbb62,.34,.36]],
  plum:[[0x912644,.83,0],[0xffdcc1,.84,0]],
  metal: [[0xb66d20,.36,.4],[0xffd681,.3,.29]],
  wood: [[0x788354,.86,0],[0xbac18a,.82,0]],
  water: [[0x294e70,.74,0],[0x59c6c4,.25,.08]],
  rage: [[0x671a12,.72,0],[0xff982e,.8,0]],
  earth: [[0x804323,.93,0],[0xe5a361,.85,0]],
  fistwind: [[0x267f78,.85,0],[0xe3ead9,.79,0]],
  rain: [[0x648da5,.52,0],[0xc6a46e,.88,0]],
  thunder: [[0x51376d,.82,0],[0xb398d3,.68,0]],
  electric: [[0xede4ca,.79,0],[0x4babb2,.18,.12],[0x9b673b,.4,.55]],
};

// Resolve soft costume, hair and woven brim contact in world space after skinning.
function createGroundFittedMaterial(source) {
  const material=source.clone();
  skipActorShadows(material);
  const compile=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec3 floorAxis = vec3(modelMatrix[0].y, modelMatrix[1].y, modelMatrix[2].y);
       float soleY = dot(floorAxis, transformed) + modelMatrix[3].y;
       float floorLift = max(0.0, 0.002 - soleY);
       transformed += floorAxis * (floorLift / max(dot(floorAxis, floorAxis), 0.00001));
       #include <project_vertex>`,
    );
  };
  material.customProgramCacheKey=()=>key+'|frog-garment-floor';
  return material;
}

export function createProfessionAppearance(model, bounds) {
  const size = bounds.max.y - bounds.min.y;
  const center = bounds.getCenter(new Vector3());
  const outfits = new Map();
  const anchors = new Map();
  let current,custom=null,dirty=true;
  const getBone = name => model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const garments = createFrogGarments(model,bounds,
    ['spine','spine.001','spine.002','spine.003','spine.004'].map(getBone));

  // Keep authored offsets in model axes while following the actual animated bones.
  function anchor(boneName) {
    if (anchors.has(boneName)) return anchors.get(boneName);
    const bone = getBone(boneName);
    if (!bone) throw new Error('Missing frog outfit anchor: ' + boneName);
    const group = new Group();
    model.add(group);
    group.position.copy(model.worldToLocal(bone.getWorldPosition(new Vector3())));
    bone.attach(group);
    anchors.set(boneName, group);
    return group;
  }

  for (const [id, colors] of Object.entries(palettes)) {
    const materials = colors.map(([color, roughness, metalness]) => {
      const material = new MeshStandardMaterial({color, roughness, metalness, side:THREE.DoubleSide});
      skipActorShadows(material);
      return material;
    });
    function fabric(layout){
      const m=materials[0].clone();
      m.color.set(0xffffff);m.map=textile(id,layout);m.roughness=.69;m.metalness=id==='metal'?.22:0;
      if(m.map){m.bumpMap=m.map;m.bumpScale=.002;}
      materials.push(m);return materials.length-1;
    }
    const gilt=materials.length;
    materials.push(new MeshStandardMaterial({color:0xffd582,roughness:.38,metalness:.3}));
    skipActorShadows(materials[gilt]);
    const gem=materials.length;
    materials.push(new MeshStandardMaterial({color:0x52e7d2,roughness:.19,emissive:0x063633}));
    skipActorShadows(materials[gem]);
    const groundMaterials = new Map();
    const parts = [];
    outfits.set(id, parts);
    let section='coat';
    function register(mesh,slot=section) {
      mesh.userData.outfitSlot=slot;
      mesh.userData.professionOutfit = id;
      mesh.visible = false;mesh.castShadow=true;mesh.receiveShadow=false;
      parts.push(mesh);
    }
    function groundMaterial(color) {
      if(!groundMaterials.has(color))groundMaterials.set(color,createGroundFittedMaterial(materials[color]));
      return groundMaterials.get(color);
    }
    function part(geometry, color, bone, position, scale, rotation = [0,0,0], groundFitted = false) {
      const mesh = new Mesh(geometry,groundFitted?groundMaterial(color):materials[color]);
      const group = anchor(bone);
      const point = new Vector3(center.x+position[0]*size,bounds.min.y+position[1]*size,center.z+position[2]*size);
      mesh.position.copy(group.worldToLocal(model.localToWorld(point)));
      mesh.scale.fromArray(scale).multiplyScalar(size);
      mesh.rotation.set(...rotation);
      group.add(mesh);
      register(mesh,bone===head?'head':bone.startsWith('forearm.')?'wrist':'coat');return mesh;
    }
    function cloth(color,curve,columns=24,rows=7,follow=true) {
      register(garments.patch(groundMaterial(color),{curve,columns,rows,follow}));
    }
    function location(bone) {
      const point=model.worldToLocal(getBone(bone).getWorldPosition(new Vector3()));
      return point.sub(new Vector3(center.x,bounds.min.y,center.z)).divideScalar(size);
    }

    const head = 'spine.006';
    if(id==='starlight'){
      // A turned brim and an offset, drooping tip, with a little brass star.
      const profile=[[0,-.02],[.187,-.025],[.203,-.018],[.165,-.006],[.127,.008],[.112,.046],[.074,.118],[.036,.166],[.014,.177],[0,.164]];
      const hat=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),36);
      const p=hat.attributes.position;
      for(let i=0;i<p.count;i++){
        const h=Math.max(0,p.getY(i))/.177;
        p.setX(i,p.getX(i)-.103*h**3);
        p.setZ(i,p.getZ(i)-.04*h*h);
      }
      hat.computeVertexNormals();
      part(hat,0,head,[0,1.004,.014],[1,1,1],[0,0,.06],true);
      part(new CylinderGeometry(.110,.124,.023,32),1,head,[0,1.031,.013],[1,1,1],[0,0,.06],true);
      const star=new THREE.Shape();
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5,r=i%2 ? .015:.036;
        star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
      }
      part(new THREE.ExtrudeGeometry(star,{depth:.007,bevelEnabled:false}),gilt,head,[.027,1.033,.135],[1,1,1],[0,.2,.12],true);
      part(sphere,1,head,[-.117,1.17,-.026],[.021,.021,.021],[0,0,0],true);
    }
    if(id==='plum'){
      part(sphere,0,head,[.018,.995,.012],[.163,.074,.149],[-.14,0,-.18],true);
      part(band,0,head,[0,1.068,0],[.012,.031,.012],[0,0,.1],true);
      part(band,1,head,[0,.974,.021],[.136,.014,.137],[-.09,0,-.11],true);
      for(let i=0;i<5;i++){
        const a=i*2*Math.PI/5;
        part(sphere,1,head,[-.096+.023*Math.sin(a),1.01+.023*Math.cos(a),.127+.008*Math.sin(a)],[.015,.019,.01],[0,-.3,-a],true);
      }
      part(sphere,gilt,head,[-.096,1.01,.14],[.012,.012,.012],[0,0,0],true);
    }

    for (const [side, sign] of [['L',1],['R',-1]]) {
      const shoulder='upper_arm.'+side;
      const forearm='forearm.'+side;
      const ankle='foot.'+side;
      const toe='toe.'+side;
      if (id==='metal'||id==='earth') {
        const joint=location(shoulder);
        const armor=id==='metal'?new CylinderGeometry(.78,1,1,12):rock;
        if(id==='earth'){
          const top=joint.clone().add(new Vector3(.041*sign,.04,-.004));
          part(rock,0,shoulder,top.toArray(),[.103,.076,.115],[-.11,sign*.4,-sign*.45]);
          part(rock,1,shoulder,top.clone().add(new Vector3(sign*.02,.038,-.004)).toArray(),[.076,.045,.095],[.16,-sign*.28,-sign*.43]);
          for(const dir of [-1,1]){
            const mount=top.clone().add(new Vector3(sign*.02,.003,dir*.097));
            part(plate,1,shoulder,mount.toArray(),[.045,.015,.044],[Math.PI/2,0,sign*.31]);
            part(rock,0,shoulder,mount.clone().add(new Vector3(0,0,dir*.01)).toArray(),[.021,.021,.015]);
          }
        }
        const tilt=[.13,sign*.18,-sign*.61];
        for(let layer=0;layer<(id==='earth'?2:3);layer++){
          const p=joint.clone().add(new Vector3(sign*(.030+layer*.029),.037-layer*.026,-.002));
          part(armor,0,shoulder,p.toArray(),[.084-layer*.005,.040,.094-layer*.004],tilt);
          const lip=p.clone().add(new Vector3(-sign*.008,-.012,0));
          part(armor,1,shoulder,lip.toArray(),[.085-layer*.005,.013,.095-layer*.004],tilt);
        }
      }
      if(id==='earth'){
        const joint=location(toe).lerp(location(ankle),.19);
        part(rock,0,toe,joint.clone().add(new Vector3(sign*.023,.026,.012)).toArray(),[.048,.036,.047],[0,.16,sign*.22]);
        part(plate,1,toe,joint.clone().add(new Vector3(sign*.026,.030,.032)).toArray(),[.038,.011,.031],[Math.PI/3,0,sign*.35]);
      }
      if(['rage','water','fistwind','metal','earth','starlight','plum'].includes(id)){
        const start=location(forearm),wrist=location('hand.'+side);
        const axis=wrist.clone().sub(start).normalize();
        const cuff=start.clone().lerp(wrist,id==='rage'?.64:.76);
        const tilt=new THREE.Euler().setFromQuaternion(new THREE.Quaternion()
          .setFromUnitVectors(new Vector3(0,1,0),axis)).toArray().slice(0,3);
        const long=id==='rage'?.105:id==='water'?.054:.071;
        part(band,0,forearm,cuff.toArray(),[.049,long,.049],tilt);
        if(id==='metal'||id==='earth'||id==='water'){
          part(rock,id==='earth'?1:gilt,forearm,cuff.clone().add(new Vector3(sign*.044,0,-.003)).toArray(),[.015,.025,.024],tilt);
        }
        for(const stripe of [-.32,.32]){
          const p=cuff.clone().addScaledVector(axis,long*stripe);
          part(band,1,forearm,p.toArray(),[.050,.009,.050],tilt);
        }
        if(id==='fistwind'){
          for(const offset of [-.015,.015]){
            const p=cuff.clone().add(new Vector3(sign*.047,offset,-.038));
            part(sphere,1,forearm,p.toArray(),[.013,.052,.009],[-.76,sign*.32,-sign*.51]);
          }
        }
      }
      if(id==='electric'){
        part(disk,2,head,[sign*.048,.982,.132],[.042,.042,.018],[0,sign*.25,0]);
        part(disk,1,head,[sign*.048,.982,.145],[.032,.032,.009],[0,sign*.25,0]);
      }
    }

    // Torso panels use a continuous back and an arm opening on each side.
    section='waist';
    const tailored=id==='plum'||id==='starlight';
    const waistRise=a=>.023*Math.max(0,Math.cos(a))**2;
    if(['metal','water','earth','starlight','plum'].includes(id)){
      const belt=fabric('belt');
      const height=id==='metal'?.082:id==='earth'?.072:.101;
      cloth(belt,(u,v)=>{
        const a=u*Math.PI*2;
        const wave=id==='water'?.032*Math.sin(a+.6):0;
        const gap=tailored ? .012+.003*Math.sin(a)**4:.021+.01*Math.sin(a)**4;
        return [a,.434+waistRise(a)+wave-v*height,gap+.005*Math.sin(v*Math.PI)];
      },72,8);
      for(const [c,r,d] of [[gilt,.039,.027],[0,.031,.031],[id==='water'?gem:1,.018,.037]]){
        cloth(c,(u,v)=>[(id==='water'?.96:0)+(u-.5)*8*r*Math.sin(v*Math.PI),.454-height*.5+r*Math.cos(v*Math.PI),d+(id==='water'?.021:.009)],10,7);
      }
    }
    if(id==='metal'){
      for(let i=0;i<10;i++){
        const a=(i+.5)*Math.PI/5;
        cloth(i%2?0:1,(u,v)=>[a+(u-.5)*.56,.365-v*(.038+.034*Math.sin(u*Math.PI)),.033+v*.029],7,4);
      }
    }
    if(id==='water'){
      for(const sign of [-1,1]){
        const a=1.05;
        cloth(sign>0?1:0,(u,v)=>[a+sign*(v*.26+.043)+(u-.5)*(.28-.17*v),.414-v*(sign>0?.154:.129)+u*.014,.048+.048*v],9,6,true);
      }
    }
    section='coat';
    if(id==='rage'){
      // The wrap and its tails share the skull pivot, including on inverted poses.
      const wrap=fabric('belt');
      const bandMesh=new CylinderGeometry(1,1,1,56,5,true);
      const {position,uv}=bandMesh.attributes;
      for(let i=0;i<position.count;i++){
        const a=(uv.getX(i)-.5)*2*Math.PI;
        const h=.91+.033*uv.getY(i)+.033*Math.max(0,Math.cos(a));
        const {point}=garments.surface(a,h,.006,.052);
        position.setXYZ(i,(point.x-center.x)/size,h-.93,(point.z-center.z)/size);
      }
      bandMesh.computeVertexNormals();
      part(bandMesh,wrap,head,[0,.93,0],[1,1,1],[0,0,0],true);
      part(sphere,0,head,[0,.93,-.067],[.035,.029,.035],[0,0,0],true);
      for(const sign of [-1,1]){
        const ribbon=new THREE.PlaneGeometry(1,1,4,16);
        const p=ribbon.attributes.position;
        for(let i=0;i<p.count;i++){
          const v=.5-p.getY(i),u=p.getX(i);
          p.setXYZ(i,sign*(.156*v+Math.sin(4*v)*.027)+u*.05,-(.052+sign*.021)*v+.036*Math.sin(4*v)-.016*Math.abs(u)*v,-.157*v+.015*Math.sin(v*6));
        }
        ribbon.computeVertexNormals();
        part(ribbon,wrap,head,[0,.93,-.076],[1,1,1],[0,0,0],true);
      }
    }
    if(id==='fistwind'){
      for(const sign of [-1,1]){
        cloth(sign===1?1:0,(u,v)=>[Math.PI+sign*(.12+.78*v+.085*Math.sin(v*5))+(u-.5)*(.49-.24*v),.779-(.215+sign*.047)*v+.032*Math.abs(u-.5)*v,
          .039+.053*Math.sin(v*3.1)+.031*v],10,10);
      }
    }
    if(tailored){
      // Short wrap front. The opening sits below the shoulder joints so
      // raising the arms does not lift the whole tunic.
      const front=(u,v,offset=0)=>{
        const a=(u-.5)*(1.48+1.05*v);
        return [a,.711-.289*v-.012*Math.cos(3*a),.007+offset];
      };
      cloth(0,front,36,11);
      for(const sign of [-1,1]){
        cloth(1,(u,v)=>front(.5+sign*(.32-v*.33)+.024*(u-.5),v,.003),4,12);
      }
    }
    const capeLength={plum:.244,starlight:.336,metal:.165,wood:.34,rain:.315,thunder:.34,electric:.367}[id];
    const hasCape=!!capeLength;
    const long=capeLength>.2;
    const coat=id==='electric';
    const edge=coat?.53:id==='wood'?.09:long?.22:.39;
    const neckline=id==='rage'||id==='fistwind'?.792:.767;
    if(hasCape)cloth(fabric('mantle'),(u,v)=>{
      const a=edge+u*(2*Math.PI-2*edge);
      const front=Math.max(0,Math.cos(a)),rear=Math.max(0,-Math.cos(a));
      const side=Math.abs(Math.sin(a));
      const opening=side**6;
      const top=neckline-.045*front**2;
      const point=id==='thunder'?.041*rear**12+.038*Math.abs(Math.sin(a*5))*rear:
        id==='wood'?.038*rear**10-.015*Math.abs(Math.sin(a*6)):
        id==='rain'?.014*Math.cos(a*10):0;
      const length=.069+(capeLength-.069)*rear**1.25+point+.05*front*front;
      const drop=coat? .346-.238*opening+.016*rear:length;
      const fold=.007*Math.cos(a*12)*v*v;
      return [a,top-v*drop,.021+.007*Math.sin(v*Math.PI)+v*(.018+.014*rear)+fold];
    },48,12);
    if(id==='thunder'){
      cloth(1,(u,v)=>{
        const a=.35+u*(Math.PI*2-.7);
        return [a,.736-.033*Math.max(0,Math.cos(a))**2-v*(.051+.016*Math.cos(a*9)),.035+.013*v];
      },56,4);
      for(const sign of [-1,1]){
        cloth(gilt,(u,v)=>[sign*(.012+.135*Math.sin(Math.PI*v)+u*.046*(1-v)),.651+.069*v,.064],5,9);
      }
    }
    if(id==='earth'){
      cloth(0,(u,v)=>[Math.PI+(u-.5)*(.98-.28*v),.769-v*(.256+.031*Math.cos((u-.5)*Math.PI*2)),.022],10,8);
      cloth(fabric('mantle'),(u,v)=>[Math.PI+(u-.5)*(1.72-.51*v),.753-v*(.187+.044*Math.sin(Math.PI*u)),.03],20,8);
    }
    if(!coat&&id!=='water'&&id!=='rage'){

      const collar=fabric('collar');
      cloth(collar,(u,v)=>{
        const a=u*Math.PI*2,front=Math.max(0,Math.cos(a));
        return [a,neckline+.017-.04*front**2-v*(.049+.01*front),.011+.031*Math.sin(v*Math.PI)+.021*v];
      },36,5);
      for(const [color,radius,depth] of [[gilt,.029,.054],[id==='wood'||id==='fistwind'?gem:0,.019,.06]]){
        cloth(color,(u,v)=>[(u-.5)*10*radius*Math.sin(v*Math.PI),neckline-.052+radius*Math.cos(v*Math.PI),depth],10,6);
      }
    }
    if(id==='electric'){
      for(const sign of [-1,1]){
        cloth(2,(u,v)=>[sign*(.53+u*.105),.727-v*.302,.056],5,10);
        cloth(1,(u,v)=>[sign*(.535+u*.24*(1-v)),.718-v*.125,.059],6,6);
      }
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        part(sphere,0,head,[Math.cos(a)*.125,.996+Math.sin(a)*.047,-.045+.084*Math.sin(a)],
          [.068,.071,.073],[0,a,a],true);
      }
      part(sphere,0,head,[0,1.041,-.036],[.138,.107,.125],[0,0,0],true);
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8;
        const curl=hairLock(i);
        part(curl,0,head,[Math.cos(a)*.121,1.01+.022*Math.sin(a*3),-.027+Math.sin(a)*.113],
          [1,1,1],[0,-a,0],true);
      }
      part(torus,2,head,[0,.971,.02],[.153,.156,.086],[Math.PI/2,0,0],true);
      part(band,2,head,[0,.987,.127],[.011,.055,.011],[0,0,Math.PI/2],true);
    }
    if(id==='rain'){
      const straw=fabric('hat');
      const tilt=[-.205,0,-.075];
      const pos=new Vector3(0,1.009,.034);
      const crown=part(wovenHat,straw,head,pos.toArray(),[.235,.126,.218],tilt,true);
      const brim=pos.clone().add(new Vector3(0,-.060,0).applyEuler(crown.rotation));
      const rot=new THREE.Euler().setFromQuaternion(crown.quaternion.clone()
        .multiply(new THREE.Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI/2)));
      part(new TorusGeometry(1,.028,7,56),1,head,brim.toArray(),[.233,.217,.19],rot.toArray().slice(0,3),true);
      for(let j=0;j<5;j++){
        const a=j*Math.PI*.4;
        part(sphere,0,head,[.154+.024*Math.cos(a),.979+.022*Math.sin(a),.14-.012*Math.cos(a)],
          [.021,.016,.015],[0,.3,a],true);
      }
      part(sphere,gilt,head,[.159,.98,.151],[.015,.015,.015],[0,0,0],true);
    }
    // Consolidate all rigid ornament pieces on the same bone and material.
    const batches=new Map();
    for(const mesh of parts){
      if(mesh.isSkinnedMesh)continue;
      const key=mesh.parent.uuid+mesh.material.uuid;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(mesh);
    }
    for(const meshes of batches.values()){
      if(meshes.length<2)continue;
      const first=meshes[0],parent=first.parent;
      const geometry=mergeGeometries(meshes.map(mesh=>{
        mesh.updateMatrix();
        const geo=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
        return geo.applyMatrix4(mesh.matrix);
      }));
      for(const mesh of meshes){
        mesh.removeFromParent();parts.splice(parts.indexOf(mesh),1);
      }
      const merged=new Mesh(geometry,first.material);
      parent.add(merged);register(merged,first.userData.outfitSlot);
    }
  }
  garments.dispose();

  const options={head:[],coat:[],waist:[],wrist:[]};
  for(const [id,parts] of outfits){
    for(const slot of new Set(parts.map(p=>p.userData.outfitSlot)))options[slot].push(id);
  }
  return {
    options,
    wear(choice){
      custom=choice;
      dirty=true;
      this.set(current);
    },
    set(id) {
      if(!dirty&&current===id)return;
      for(const [source,parts] of outfits){
        for(const part of parts){
          const slot=part.userData.outfitSlot;
          part.visible=source===(custom?custom[slot]:id);
        }
      }
      current=id;dirty=false;
    },
  };
}
