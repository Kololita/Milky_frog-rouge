import * as T from 'three';
import {lathe} from './celestial-model.js';

const turn=2*Math.PI;
// Alternate low and high shelves so the armillary rings sit in the narrow
// strip between the floor edge and the sky in the default pitched camera.
const towerAngle=i=>(i+.25)*turn/8;
const shelf=i=>i%2?-3.05:-7.75;
const attachment=i=>shelf(i)+(i%2?4.64:9.1);
const basalt=0x25324c,jade=0x235263,bronze=0xaf8057,gilt=0xeabb7c,glass=0x68c5d5;

// Bake the blue hour lighting into a single set of vertex colours. The
// silhouettes outside the court don't participate in shadow or reflection passes.
function masonry(){
 const positions=[],colors=[],indices=[];
 const color=new T.Color();
 function add(g,tint,x=0,y=0,z=0,azimuth=0){
  const c=Math.cos(azimuth),s=Math.sin(azimuth);
  const base=positions.length/3,{position:p,normal:n}=g.attributes;
  color.set(tint);
  for(let i=0;i<p.count;i++){
   const nx=n.getX(i),nz=n.getZ(i),px=p.getX(i)+x,pz=p.getZ(i)+z;
   const light=.69+.23*n.getY(i)-.23*(nx*c+nz*s)+.12*(nz*c-nx*s);
   positions.push(px*c+pz*s,p.getY(i)+y,pz*c-px*s);
   colors.push(color.r*light,color.g*light,color.b*(.2+.83*light));
  }
  if(g.index)for(const j of g.index.array)indices.push(base+j);
  else for(let j=0;j<p.count;j++)indices.push(base+j);
 }
 function build(parent,name,count){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  const m=new T.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false});
  const mesh=count?new T.InstancedMesh(g,m,count):new T.Mesh(g,m);
  mesh.name=name;parent.add(mesh);return mesh;
 }
 return {add,build};
}

// Emitters stay aligned with the 16 electrical links in mirror-field-view.
// Separate instances let the normal occlusion system fade only the nearest mast.
function coilRing(root){
 const {add,build}=masonry();
 add(lathe([[.84,-.46],[.84,.02],[.57,.19],[.48,.47],[.23,2.65],[.36,2.97],[.26,3.88],[0,4.22]],8),jade);
 for(const [y,r] of [[.18,.62],[.51,.48],[2.54,.32],[3.99,.4]])
  add(new T.CylinderGeometry(r,r+.06,.105,8,1,true),bronze,0,y,0);
 for(let i=0;i<4;i++){
  const y=2.88+.27*i;
  add(new T.CylinderGeometry(.37,.46,.11,8,1,true),i%2?bronze:glass,0,y,0);
 }
 for(const sign of [-1,1]){
  add(new T.BoxGeometry(.07,1.88,.065).rotateX(.101).rotateZ(sign*.058),gilt,sign*.14,1.59,-.315);
  add(new T.BoxGeometry(.11,1.1,.12).rotateZ(-sign*.32),bronze,sign*.4,4.24,0);
 }
 add(new T.OctahedronGeometry(.38).scale(1,1.93,1),0x94ecfb,0,4.79,0);
 const coils=build(root,'引雷柱 · 供电晶簇',16);
 const matrix=new T.Matrix4();
 for(let i=0;i<16;i++){
  const a=i*turn/16;
  coils.setMatrixAt(i,matrix.makeRotationY(a).setPosition(17.78*Math.sin(a),0,17.78*Math.cos(a)));
 }
 coils.userData.cameraHull=[new T.BoxGeometry(1.14,5.4,1.14).translate(0,2.54,0)];
}

export function createInductionRim(root){
 coilRing(root);
 const {add,build}=masonry();
 const boxes=new Map();
 function block(w,h,d){
  const id=[w,h,d].join('/');
  if(!boxes.has(id))boxes.set(id,new T.BoxGeometry(w,h,d));
  return boxes.get(id);
 }
 // A stepped bronze lip, then a recessed raceway for the pylons.
 add(lathe([[14,-4],[18.86,-2.3],[19,-.59],[18.75,-.32],[16.25,-.32],[16.21,-.04],[16,-.04]],96),basalt);
 for(const [r,y,w] of [[16.22,-.093,.056],[18.53,-.309,.072],[16.8,-.31,.028]])
  add(new T.RingGeometry(r-w,r+w,96).rotateX(-Math.PI/2),bronze,0,y,0);
 for(let i=0;i<32;i++){
  const a=i*turn/32;
  add(block(3.085,.20,.65),i%2?0x425b69:0x4a6178,0,-.077,15.88,a);
  add(block(.11,.05,.69),bronze,0,.014,15.88,a);
 }
 // Two bands of irregular basalt needles flank the cloud sea. Leave generous
 // gaps to see the existing mountain panorama through the suspended galleries.
 for(let i=0;i<45;i++){
  const a=i*2.39996,r=39+5*Math.sin(i*2.17),top=1.1+6.3*Math.sin(i*.85)+2*Math.sin(i*1.27);
  const w=1.8+1.5*Math.cos(i*1.571);
  const rock=lathe([[w*.6,-23],[w*1.1,-5],[w*.8,-1],[w*.38,0],[0,.13]],6);
  rock.rotateZ(.14*Math.sin(i));
  add(rock,r>35?0x414875:0x303d62,0,top,r,a);
 }
 const wires=[];
 const rings=[-1,1].map(s=>{
  const outer=s===1;
  return new T.TorusGeometry(outer?2.86:2.32,outer ? .118 : .063,5,32).rotateY(s*.56).rotateZ(.26);
 });
 const gem=new T.OctahedronGeometry(.97).scale(.83,1.97,.83);
 const finial=new T.OctahedronGeometry(.41).scale(1,3.5,1);
 const bead=new T.OctahedronGeometry(.16).scale(1,2,1);
 const foot=lathe([[.36,-15],[2.79,-5],[3.35,-1.6],[3.1,-.6]],7);
 const socket=new T.CylinderGeometry(.24,.52,1.56,8);
 for(let i=0;i<8;i++){
  const a=towerAngle(i),r=29,y=shelf(i);
  const put=(g,tint,x,h,depth=0)=>add(g,tint,x,h+y,r+depth,a);
  const box=(tint,w,h,d,x,b,z=0)=>put(block(w,h,d),tint,x,b,z);
  // The upturned eaves sit on a floating rock, with warm inset lanterns.
  put(foot,0x283351,0,0);
  box(jade,6.6,.78,4.4,0,-.47);
  box(bronze,6.85,.13,4.62,0,-.09);
  for(const sign of [-1,1]){
   box(basalt,.54,4.85,.54,sign*2.26,2.42);
   box(bronze,.74,.31,.77,sign*2.26,.26);
   box(bronze,.68,.24,.75,sign*2.26,3.76);
   box(gilt,.21,.71,.24,sign*2.26,3.13,-.42);
   put(new T.BoxGeometry(1.86,.29,3.58).rotateZ(sign*.32),jade,sign*3.45,4.95);
   put(new T.BoxGeometry(1.89,.09,.11).rotateZ(sign*.32),bronze,sign*3.45,4.84,-1.78);
  }
  box(jade,5.35,.59,3.56,0,4.58);
  box(bronze,5.4,.09,.12,0,4.46,-1.76);
  put(socket,jade,0,5.56);
  const h=i%2?8.45:9.1;
  put(rings[0],glass,0,h);
  put(rings[1],bronze,0,h);
  put(gem,glass,0,h);
  put(finial,bronze,0,h+3.5);
  // Paired suspended conductors connect the towers through the mist.
  const next=towerAngle(i+1);
  for(const sag of [1.62,2.48]){
   const left=new T.Vector3(r*Math.sin(a),attachment(i),r*Math.cos(a));
   const right=new T.Vector3(r*Math.sin(next),attachment(i+1),r*Math.cos(next));
   const point=new T.Vector3(),prior=left.clone();
   for(let j=1;j<=16;j++){
    const t=j/16;
    point.lerpVectors(left,right,t);point.y-=4*t*(1-t)*sag;
    wires.push(prior.x,prior.y,prior.z,point.x,point.y,point.z);
    if(j%4===0&&j<16&&sag<2)add(bead,gilt,point.x,point.y,point.z);
    prior.copy(point);
   }
  }
 }
 const rim=build(root,'雷阙 · 云海悬廊');
 rim.userData.cameraOcclusion=false;
 const cable=new T.BufferGeometry();
 cable.setAttribute('position',new T.Float32BufferAttribute(wires,3));
 const lines=new T.LineSegments(cable,new T.LineBasicMaterial({color:0x89cede,opacity:.5,transparent:true,depthWrite:false,fog:false}));
 lines.name='雷阙 · 悬索';root.add(lines);
 return (time,charge)=>{
  lines.material.opacity=.36+.07*Math.sin(time*1.24)+.14*charge;
 };
}
