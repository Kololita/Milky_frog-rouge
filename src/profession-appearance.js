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

const palettes = {
  metal: [[0x876032,.38,.78],[0xe5bd68,.32,.65]],
  wood: [[0x788354,.86,0],[0xbac18a,.82,0]],
  water: [[0x294e70,.74,0],[0x59c6c4,.25,.08]],
  rage: [[0x59372d,.72,0],[0xde6738,.8,0]],
  earth: [[0x855e48,.93,0],[0xbc9066,.85,0]],
  fistwind: [[0x769991,.85,0],[0xe3ead9,.79,0]],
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
  let current;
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
    const groundMaterials = new Map();
    const parts = [];
    outfits.set(id, parts);
    function register(mesh) {
      mesh.userData.professionOutfit = id;
      mesh.visible = false;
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
      register(mesh);
    }
    function cloth(color,curve,columns=24,rows=7,follow=true) {
      register(garments.patch(groundMaterial(color),{curve,columns,rows,follow}));
    }
    function location(bone) {
      const point=model.worldToLocal(getBone(bone).getWorldPosition(new Vector3()));
      return point.sub(new Vector3(center.x,bounds.min.y,center.z)).divideScalar(size);
    }

    const head = 'spine.006';
    const back = 'spine.003';
    for (const [side, sign] of [['L',1],['R',-1]]) {
      const shoulder='upper_arm.'+side;
      const forearm='forearm.'+side;
      const ankle='foot.'+side;
      const toe='toe.'+side;
      if (id==='metal'||id==='earth') {
        const joint=location(shoulder);
        const armor=id==='metal'?plate:rock;
        const tilt=[.13,sign*.18,-sign*.61];
        for(let layer=0;layer<3;layer++){
          const p=joint.clone().add(new Vector3(sign*(.034+layer*.028),.029-layer*.023,-.014));
          part(armor,layer===1?1:0,shoulder,p.toArray(),[.071-layer*.004,.034,.087-layer*.006],tilt);
        }
      }
      if(id==='earth'){
        const joint=location(toe).lerp(location(ankle),.19);
        part(rock,0,toe,joint.clone().add(new Vector3(sign*.023,.026,.012)).toArray(),[.048,.036,.047],[0,.16,sign*.22]);
        part(plate,1,toe,joint.clone().add(new Vector3(sign*.026,.030,.032)).toArray(),[.038,.011,.031],[Math.PI/3,0,sign*.35]);
      }
      if(['rage','water','fistwind'].includes(id)){
        const start=location(forearm),wrist=location('hand.'+side);
        const axis=wrist.clone().sub(start).normalize();
        const cuff=start.clone().lerp(wrist,id==='rage'?.70:.86);
        const tilt=new THREE.Euler().setFromQuaternion(new THREE.Quaternion()
          .setFromUnitVectors(new Vector3(0,1,0),axis)).toArray().slice(0,3);
        const long=id==='rage'?.083:.039;
        part(band,0,forearm,cuff.toArray(),[.046,long,.045],tilt);
        for(const stripe of [-.32,.32]){
          const p=cuff.clone().addScaledVector(axis,long*stripe);
          part(band,1,forearm,p.toArray(),[.047,.008,.046],tilt);
        }
        if(id==='fistwind'){
          for(const offset of [-.015,.015]){
            const p=cuff.clone().add(new Vector3(sign*.047,offset,-.038));
            part(plate,1,forearm,p.toArray(),[.014,.058,.009],[.8,sign*.32,-sign*.72]);
          }
        }
      }
      if(id==='electric'){
        part(disk,2,head,[sign*.058,.982,.153],[.042,.042,.018],[0,sign*.25,0]);
        part(disk,1,head,[sign*.058,.982,.166],[.032,.032,.009],[0,sign*.25,0]);
      }
    }

    const waistRise=angle=>.025*Math.max(0,Math.cos(angle))**2;
    if(id==='metal'||id==='water'){
      cloth(0,(u,v)=>[u*Math.PI*2,.424+waistRise(u*Math.PI*2)-v*.064,.013],30,4);
      cloth(id==='metal'?1:0,(u,v)=>[u*Math.PI*2,.417+waistRise(u*Math.PI*2)-v*.016,.018],30,2);
    }
    if(id==='metal'){
      for(const angle of [0,Math.PI]){
        for(const [color,radius,offset] of [[1,.042,.026],[0,.030,.029],[1,.020,.032]]){
          cloth(color,(u,v)=>[
            angle+(u-.5)*8*radius*Math.sin(v*Math.PI),
            .392+waistRise(angle)+radius*Math.cos(v*Math.PI),
            offset,
          ],12,8);
        }
      }
      for(const angle of [-2.2,-1.3,1.3,2.2]){
        cloth(0,(u,v)=>[angle+(u-.5)*.83,.375-v*(.034+.040*Math.sin(u*Math.PI)),.021+v*.015],8,4);
      }
    }
    if(id==='wood'){
      cloth(0,(u,v)=>[.58+u*5.12,.737-v*(.103+.225*Math.sin(u*Math.PI)**.66),.032+.012*Math.sin(v*Math.PI)+.012*Math.sin(u*2*Math.PI)**2],32,11);
      cloth(1,(u,v)=>[.59+u*5.1,.737-(.94+v*.022)*(.103+.225*Math.sin(u*Math.PI)**.66),.037+.012*Math.sin(u*2*Math.PI)**2],30,1);
      cloth(0,(u,v)=>{
        const angle=u*Math.PI*2;
        const front=Math.cos(angle);
        return [angle,.732-.031*Math.max(0,front)**2-v*(.044+.021*front),.036+.012*Math.sin(v*Math.PI)];
      },32,4);
      cloth(1,(u,v)=>[Math.PI+(u-.5)*(.56*Math.sin(Math.PI*(.17+.83*v))),.613-v*.138+.022*Math.abs(Math.sin(u*Math.PI*2))*(1-v),.054],14,7);
      cloth(0,(u,v)=>[Math.PI+(u-.5)*.022,.615-v*.132,.061],2,6);
      for(const side of [-1,1])for(let branch=0;branch<2;branch++){
        cloth(0,(u,v)=>[Math.PI+side*v*(.17-.035*branch)+(u-.5)*.019,.552-branch*.033+v*.04,.062],2,5);
      }
      part(sphere,1,back,[.108,.668,.168],[.026,.035,.016],[0,.28,-.4]);
    }
    if(id==='water'){
      for(const [angle,drop] of [[1.94,.073],[2.21,.046]]){
        cloth(angle<2.1?0:1,(u,v)=>[angle+(u-.5)*(.47-.26*v)+v*.45,.383-v*drop,.024+.040*v],12,7,false);
      }
    }
    if(id==='thunder'){
      for(let layer=0;layer<3;layer++){
        cloth(layer===1?1:0,(u,v)=>[
          .69+u*4.91,.751-layer*.052-v*(.059+.054*Math.sin(u*Math.PI)+.018*Math.abs(Math.sin(u*6*Math.PI))),
          .034-layer*.004+.019*v,
        ],30,6);
      }
      cloth(0,(u,v)=>[Math.PI+(u-.5)*(.98-.70*v),.635-v*(.12+.083*Math.sin(u*Math.PI)),.022],14,7);
      for(let i=0;i<3;i++){
        cloth(1,(u,v)=>[Math.PI+(i-1)*.25+(u-.5)*.048+(v<.5?v:-v+.65)*.24,.576-v*.076,.034],3,6);
      }
    }
    if(id==='electric'){
      for(const sign of [-1,1]){
        cloth(0,(u,v)=>{
          const armOpening=Math.exp(-((u-.40)**2)/.014);
          const shoulder=.708-.128*armOpening;
          const hem=.388+.106*armOpening;
          return [sign*(.58+u*(2.56-.26*v)),THREE.MathUtils.lerp(shoulder,hem,v),.033+.020*v];
        },32,10);
        cloth(1,(u,v)=>[sign*(.59+(u-.5)*.16+v*.06),.702-v*.129,.046],8,6);
        cloth(0,(u,v)=>[sign*(.69+u*.18),.466-v*.046,.057],7,5);
      }
      for(let i=0;i<13;i++){
        const angle=i/13*Math.PI*2;
        const radius=.112+.013*(i%3);
        part(sphere,0,head,[Math.cos(angle)*radius,1.007+Math.sin(angle)*.062,-.057+(i%2)*.083],
          [.075,.076+(i%3)*.008,.076],[0,angle,angle],true);
      }
      part(sphere,0,head,[0,1.058,-.044],[.119,.105,.098],[0,0,0],true);
    }
    if(id==='rain'){
      const hatRotation=new THREE.Euler(-.20,0,-.08);
      const brim=new Vector3(0,.987,-.010).add(new Vector3(0,0,.063).applyEuler(hatRotation));
      const crown=brim.clone().add(new Vector3(0,.078,0).applyEuler(hatRotation));
      const rimRotation=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(hatRotation)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI/2)));
      part(wovenHat,1,head,crown.toArray(),[.202,.151,.181],hatRotation.toArray().slice(0,3),true);
      part(torus,1,head,brim.toArray(),[.200,.179,.033],rimRotation.toArray().slice(0,3),true);
      cloth(0,(u,v)=>[.54+u*5.2,.745-v*(.09+.205*Math.sin(u*Math.PI)**.8),.035+.022*v+.010*Math.sin(u*2*Math.PI)**2],32,9);
      cloth(1,(u,v)=>[.55+u*5.18,.744-(.94+v*.023)*(.09+.205*Math.sin(u*Math.PI)**.8),.057+.010*Math.sin(u*2*Math.PI)**2],30,2);
      cloth(1,(u,v)=>[
        .64+(u-.5)*.18*Math.sin(v*Math.PI),
        .694+.018*Math.cos(v*Math.PI),
        .052,
      ],10,7);
    }
  }
  garments.dispose();

  return {
    set(id) {
      if (id === current) return;
      for (const part of outfits.get(current) ?? []) part.visible = false;
      for (const part of outfits.get(id) ?? []) part.visible = true;
      current = id;
    },
  };
}
