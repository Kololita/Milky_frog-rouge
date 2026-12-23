import * as T from 'three';
import {atlas} from './celestial-model.js';
import {starGate} from './victory-models.js';
import {runMapIcon} from './run-map-icons.js';

const hues={monster:'#ffd342',elite:'#c383ff',event:'#ff8533',shop:'#49afff',rest:'#ff5045',boss:'#eb2666'};
const emblems=new Map();
function badge(node,guided){
 if(typeof document==='undefined')return null;
 const key=(node.encounter&&node.type==='boss'?node.encounter:node.type)+(guided?'-guided':'');
 if(emblems.has(key))return emblems.get(key);
 let svg=runMapIcon(node).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" ');
 if(guided)svg=svg.replace('viewBox="0 0 72 72"','viewBox="-14 -14 100 100"').replace('</svg>',`
  <g fill="none" transform="translate(36 36)">
   <circle r="40" stroke="#643007" stroke-width="8"/>
   <circle r="40" stroke="#ffc123" stroke-width="6"/>
   <circle r="40" stroke="#ffffce" stroke-width="2.6"/>
   <path fill="#fff6a3" stroke="#ae600c" d="M0 -49L5 -40L0 -34L-5 -40Z M49 0L40 5L34 0L40 -5Z M0 49L5 40L0 34L-5 40Z M-49 0L-40 5L-34 0L-40 -5Z"/>
  </g></svg>`);
 const style='<style>.map-icon-rim{fill:#221935;stroke:'+hues[node.type]+';stroke-width:3}.map-icon-bezel{fill:'+hues[node.type]+'}.map-icon-crest{stroke:#302031;stroke-width:1.6;stroke-linejoin:round}.crest-ink{fill:#302031}.crest-dark{fill:#976545}.crest-light{fill:#fff6cd}.crest-detail{fill:none}</style>';
 const texture=new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('</svg>',style+'</svg>')));
 texture.colorSpace=T.SRGBColorSpace;
 emblems.set(key,texture);return texture;
}

// The party stands in front of the portal, clear of its opaque vortex.
const GATE_OFFSET=.88;
// Both the floor pads and the gates fill from the top, gold on the left.
export function createSplitMeter(parent,inner,outer){
 const frame=new T.Group();parent.add(frame);
 const material=(color,opacity=1)=>new T.MeshBasicMaterial({color,toneMapped:false,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
 const halves=[1,-1].map((sign,i)=>{
  const arc=new T.RingGeometry(inner,outer,96,1,Math.PI/2+.035,Math.PI-.07);
  const track=new T.Mesh(new T.RingGeometry(inner-.032,outer+.032,96,1,Math.PI/2+.018,Math.PI-.036),material('#0c1c24',.92));
  track.scale.x=sign;frame.add(track);
  const bar=new T.Mesh(arc,material(i?'#52ffec':'#ffbb29'));
  bar.position.z=.01;bar.scale.x=sign;bar.renderOrder=3;frame.add(bar);
  return bar;
 });
 return {frame,show(a,b){
  frame.visible=true;
  halves[0].geometry.setDrawRange(0,6*Math.floor(96*a));
  halves[1].geometry.setDrawRange(0,6*Math.floor(96*b));
 }};
}
function createMeters(root){
 const frame=new T.Group();root.add(frame);
 const floor=new T.Mesh(new T.RingGeometry(1.01,1.09,80),new T.MeshBasicMaterial({color:'#b3fff4',toneMapped:false,transparent:true,opacity:.72,depthWrite:false,side:T.DoubleSide}));
 floor.rotation.x=-Math.PI/2;floor.position.y=.044;frame.add(floor);
 const meter=createSplitMeter(frame,.84,.975);
 meter.frame.position.set(0,1.15,.115-GATE_OFFSET);
 return {frame,show(a,b){frame.visible=true;meter.show(a,b);}};
}
// Geometry, scroll clock and particle buffers are shared across all exits.
export function createRouteGates(parent,textures=atlas()){
 const base=new T.Group(),animate=starGate(base,textures);
 const slots=[];
 function allocate(){
  const root=new T.Group(),model=base.clone();root.add(model);
  const core=model.children.find(o=>o.material?.uniforms?.routeTint);
  core.material=core.material.clone();
  core.material.uniforms.clock=base.children.find(o=>o.material?.uniforms?.routeTint).material.uniforms.clock;
  const icon=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false}));
  model.add(icon);
  root.name='路线传送门';root.userData.cameraOcclusion=false;
  parent.add(root);
  return {root,model,icon,core};
 }
 return {
  get visibleRoots(){return slots.filter(s=>s.root.visible).map(s=>s.root);},
  ready:textures.ready(),
  set(nodes,placement,guideId,duo=false){
   for(const slot of slots)slot.root.visible=false;
   nodes.forEach((node,i)=>{
    const slot=slots[i]??(slots[i]=allocate());
    slot.node=node;slot.model.position.z=duo?-GATE_OFFSET:0;
    if(slot.meter)slot.meter.frame.visible=false;
    const {x,z,yaw=0,scale=1}=placement(i,nodes.length);
    slot.root.position.set(x,0,z);slot.root.rotation.y=yaw;
    slot.size=scale;slot.root.scale.setScalar(scale);slot.root.visible=true;
    slot.core.material.uniforms.routeTint.value.set(hues[node.type]);
    const guided=guideId!=null&&node.id===guideId;
    slot.icon.scale.setScalar(.73*(guided?100/72:1));
    slot.icon.material.map=badge(node,guided);
    slot.icon.material.needsUpdate=true;
    slot.icon.position.y=2.7;
   });
  },
  meters(s){
   for(const slot of slots)if(slot.root.visible){
    if(!s){if(slot.meter)slot.meter.frame.visible=false;continue;}
    const meter=slot.meter??=createMeters(slot.root);
    meter.show(s.id===slot.node.id?s.fill:0,s.peer?.id===slot.node.id?s.peer.fill:0);
   }
  },
  nearest(p,duo=false){
   let best,distance=Infinity;
   for(const slot of slots)if(slot.root.visible){
    const d=Math.hypot(p.x-slot.root.position.x,p.z-slot.root.position.z);
    if(d<distance&&d<(duo?slot.root.scale.x*1.09:Math.max(1.36,slot.root.scale.x*1.04))){best=slot.node;distance=d;}
   }
   return best;
  },
  center:new T.Vector3(),
  update(age,reveal=1){
   animate(age);
   for(const slot of slots)if(slot.root.visible){
    slot.root.scale.setScalar(slot.size*reveal);
    slot.icon.position.y=2.69+.066*Math.sin(age*2.6);
   }
  }
 };
}
