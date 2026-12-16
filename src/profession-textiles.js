import {CanvasTexture,SRGBColorSpace} from 'three';

// Patterns are laid out in garment space, so the thread follows the skin weights.
const fabrics={
 starlight:['#142044','#435e94','#ffdc87','#101938'],
 plum:['#7c1d3b','#d45865','#ffe4be','#4d1a35'],
 metal:['#8d4820','#e5a340','#ffedaa','#452910'],
 wood:['#244334','#72a564','#f7de88','#153428'],
 water:['#102d68','#236caf','#8cfaf7','#091c53'],
 rage:['#6c1518','#da3917','#ffd163','#43111e'],
 earth:['#523a32','#a26039','#ffd390','#362527'],
 fistwind:['#115f63','#40b5a0','#fffad5','#184654'],
 rain:['#21578a','#57a9d1','#fff1bf','#163652'],
 thunder:['#35184e','#8148b6','#f6ddff','#260f41'],
 electric:['#bdb39d','#fff9e8','#aa6429','#235963'],
};

export function textile(id,layout='mantle'){
 if(typeof document==='undefined')return null;
 const [dark,light,thread,shadow]=fabrics[id];
 const belt=layout==='belt',hat=layout==='hat';
 const c=document.createElement('canvas');
 c.width=1024;c.height=belt?96:hat?256:384;
 const g=c.getContext('2d'),w=c.width,h=c.height;
 const base=g.createLinearGradient(0,0,0,h);
 base.addColorStop(0,dark);base.addColorStop(.28,light);base.addColorStop(.85,dark);base.addColorStop(1,shadow);
 g.fillStyle=base;g.fillRect(0,0,w,h);
 for(let x=0;x<w;x++){
  const phi=x/w*2*Math.PI;
  const v=Math.cos(phi*12)*.082+Math.cos(phi*24)*.032+Math.cos(phi*5)*.05;
  g.fillStyle=v<0?'rgba(0,0,0,'+(-v)+')':'rgba(255,255,235,'+v+')';g.fillRect(x,0,1,h);
 }
 g.lineCap='round';g.lineJoin='round';
 function stroke(d,color=thread,width=4,fill=false){
  const path=new Path2D(d);g.lineWidth=width;g.strokeStyle=g.fillStyle=color;
  if(fill)g.fill(path);else g.stroke(path);
 }
 function line(y,color,width){stroke('M0 '+y+'H1024',color,width);}
 function circle(x,y,r,color,fill=true,width=3){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=g.strokeStyle=color;g.lineWidth=width;
  if(fill)g.fill();else g.stroke();
 }
 if(hat){
  g.fillStyle='#bc823c';g.fillRect(0,0,w,h);
  for(let j=0;j<34;j++){
   const y=j*8;
   line(y,'#714222',2);
   for(let i=0;i<64;i++){
    const x=i*16+(j%2)*8;
    g.fillStyle=(i+j)%3?'#dfac5e':'#e9c17d';g.fillRect(x,y+1,14,3);
   }
  }
  for(let i=0;i<32;i++){
   g.fillStyle='#885626';g.fillRect(i*32,0,4,h);
   g.fillStyle='#ffd38a';g.fillRect(i*32,0,2,h);
  }
  line(h-15,'#623521',18);line(h-13,'#efc278',4);
 }else{
  const hem=belt?4:12;
  for(const y of [hem,h-hem]){
   line(y,shadow,belt?10:20);line(y,thread,belt?5:8);
  }
  line(h-hem*2.2,thread,2);
  g.save();g.globalAlpha=.44;
  for(let i=0;i<32;i++){
   g.save();g.translate(i*32,h-hem*2.2);
   if(id==='water'||id==='rain'||id==='fistwind'){
    for(let j=0;j<3;j++)stroke('M-16 0 Q0 '+(-44+j*12)+' 16 0',thread,2);
   }else if(id==='metal'||id==='earth'||id==='electric'){
    stroke('M0 0 V-21 H23 V-7 H10 V-13 H15',thread,3);
   }else if(id==='rage'){
    stroke('M0 0 Q13 -14 5 -32 Q31 -16 22 0',thread,3,true);
   }else{
    stroke('M-16 0 L0 -22 L16 0',thread,3);
    circle(0,-7,3,thread);
   }
   g.restore();
  }
  g.restore();
  // Embroidered motif on the back, centred on the spine.
  g.save();g.translate(512,h*.5);g.scale(belt?.35:1,belt?.35:1);
  if(layout==='mantle'||belt){
   g.shadowBlur=6;g.shadowColor=shadow;g.shadowOffsetY=3;
   circle(0,0,107,shadow,false,8);circle(0,0,106,thread,false,4);
   for(let k=0;k<16;k++){
    g.rotate(Math.PI/8);circle(0,-106,k%4===3?8:3,thread);
   }
   circle(0,0,93,shadow);
   if(id==='starlight'){
    stroke('M-2 -69 C-82 -12 -10 69 65 24 C14 123 -119 19 -49 -50 Z',thread,3,true);
    stroke('M26 -68 L33 -39 L57 -32 L33 -24 L26 4 L18 -24 L-7 -32 L18 -39 Z',thread,3,true);
    for(const [x,y,r] of [[-34,-69,4],[61,-9,3],[2,-56,3],[3,6,4]])circle(x,y,r,thread);
   }else if(id==='plum'){
    for(let k=0;k<5;k++){
     g.rotate(2*Math.PI/5);
     stroke('M0 -12 C-65 -59 -12 -87 0 -69 C12 -87 65 -59 0 -12',thread,2,true);
    }
    circle(0,0,12,'#ffbb59');
   }else if(id==='wood'){
    stroke('M-49 53 Q-86 -24 58 -69 Q87 47 -49 53',thread,5,true);
    stroke('M-54 71 Q-23 15 46 -52 M-17 24 L-30 -13 M1 6 L35 0 M12 -8 L8 -30',shadow,6);
   }else if(id==='thunder'||id==='electric'){
    stroke('M10 -82 L-53 9 L-7 4 L-30 79 L55 -20 L13 -12 L43 -82 Z',thread,5,true);
   }else if(id==='rain'||id==='water'){
    stroke('M0 -76 C-14 -44 -61 -4 -50 32 C-32 84 32 84 50 32 C61 -4 14 -44 0 -76',thread,5,true);
    stroke('M-33 11 Q-39 42 -10 48',shadow,7);
   }else if(id==='rage'){
    stroke('M-15 -77 Q16 -45 7 -12 Q23 -19 26 -41 C86 37 35 72 4 74 Q27 43 1 23 Q-24 52 -12 71 C-63 57 -77 9 -42 -25 Q-42 5 -26 8 Q-4 -36 -15 -77',thread,6,true);
   }else if(id==='fistwind'){
    stroke('M-65 -17 H13 C69 -17 34 -81 6 -49 M-73 6 H49 C91 6 67 -42 53 -26 M-50 29 H13 C56 29 29 78 2 59',thread,10);
   }else if(id==='earth'){
    stroke('M-75 34 L-25 -55 L0 -8 L24 -37 L74 34 Z M-41 53 H41',thread,10);
   }else{
    circle(0,0,72,thread,false,9);g.strokeStyle=thread;g.lineWidth=13;g.strokeRect(-27,-27,54,54);
   }
   for(const sign of [-1,1]){
    g.save();g.scale(sign,1);
    stroke('M125 0 Q165 -4 179 -41 Q235 -25 293 -63 Q252 -7 180 1 Q231 13 259 6 Q218 47 125 0',thread,4);
    circle(321,-66,6,thread);g.restore();
   }
  }
  g.restore();
 }
 g.globalAlpha=.075;g.fillStyle='#fff7de';
 for(let y=1;y<h;y+=3)g.fillRect(0,y,w,1);
 const texture=new CanvasTexture(c);texture.colorSpace=SRGBColorSpace;texture.anisotropy=4;
 texture.name=id+'-'+layout;
 return texture;
}
