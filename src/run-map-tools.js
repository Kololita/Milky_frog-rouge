const icons={
 pen:'<path d="m4 20 1-5L16 4l4 4L9 19zM14 6l4 4"/>',
 eraser:'<path d="m3 15 9-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-7 7H8zM7 11l8 8m-2 1h8"/>',
 clear:'<path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/>',
};
const svg=tool=>`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#533622" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[tool]}</svg>`;
const eraserWidth=24;
const colors=[['红色','#d33232'],['橙色','#ce7422'],['绿色','#2e7849'],['蓝色','#285fbb'],['紫色','#7744a4'],['黑色','#272626']];

export function createMapTools(doc,scroll,map,toolbar){
 const ink=doc.createElement('canvas');
 ink.className='run-map-ink';
 ink.setAttribute('aria-hidden','true');
 const context=ink.getContext('2d');
 const buttons={};
 const palette=doc.createElement('div');
 palette.className='run-map-palette';palette.hidden=true;
 palette.setAttribute('role','group');palette.setAttribute('aria-label','画笔颜色');
 let color=colors[0][1];
 let tool=null,gesture=null,suppressClick=false;

 function updateCursor(){
  const cursorTool=gesture?.button===2?'pen':tool;
  if(cursorTool)scroll.dataset.tool=cursorTool;
  else delete scroll.dataset.tool;
  if(cursorTool==='eraser'){
   const radius=eraserWidth/2*(map.getBoundingClientRect().width/ink.width||1);
   const center=Math.ceil(radius)+2,size=center*2+1;
   const ring=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="white" stroke-width="2.5"/><circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="#332820"/></svg>`;
   scroll.style.setProperty('--map-tool-cursor',`url("data:image/svg+xml,${encodeURIComponent(ring)}") ${center} ${center}, crosshair`);
  }else if(cursorTool)scroll.style.setProperty('--map-tool-cursor',`url("data:image/svg+xml,${encodeURIComponent(svg('pen'))}") 4 20, crosshair`);
  else scroll.style.removeProperty('--map-tool-cursor');
 }
 function select(next){
  tool=next;
  palette.hidden=next!=='pen';
  updateCursor();
  for(const id of ['pen','eraser'])buttons[id].setAttribute('aria-pressed',String(id===tool));
 }
 const clear=()=>context.clearRect(0,0,ink.width,ink.height);
 for(const [id,label] of Object.entries({pen:'画笔',eraser:'橡皮',clear:'清屏'})){
  const button=doc.createElement('button');
  button.type='button';button.title=label;button.setAttribute('aria-label',label);
  button.innerHTML=svg(id);buttons[id]=button;
  toolbar.append(button);
  button.addEventListener('click',()=>{
   if(id==='clear'){clear();palette.hidden=true;}
   else if(id==='pen'&&tool==='pen')palette.hidden=!palette.hidden;
   else select(tool===id?null:id);
  });
 }
 for(const [label,value] of colors){
  const swatch=doc.createElement('button');
  swatch.type='button';swatch.title=label;swatch.setAttribute('aria-label',label);
  swatch.setAttribute('aria-pressed',String(color===value));
  swatch.style.setProperty('--swatch',value);
  swatch.addEventListener('click',()=>{
   color=value;
   for(const button of palette.children)button.setAttribute('aria-pressed',String(button===swatch));
   palette.hidden=true;
  });
  palette.append(swatch);
 }
 toolbar.append(palette);
 select(null);

 function point(event){
  const rect=map.getBoundingClientRect();
  return {x:(event.clientX-rect.left)*ink.width/rect.width,y:(event.clientY-rect.top)*ink.height/rect.height};
 }
 function stroke(from,to,mode){
  context.globalCompositeOperation=mode==='eraser'?'destination-out':'source-over';
  const width=mode==='eraser'?eraserWidth:3;
  context.fillStyle=context.strokeStyle=color;
  context.lineWidth=width;context.lineCap='round';
  context.beginPath();
  if(from.x===to.x&&from.y===to.y){
   context.arc(to.x,to.y,width/2,0,Math.PI*2);context.fill();
  }else{
   context.moveTo(from.x,from.y);context.lineTo(to.x,to.y);context.stroke();
  }
 }
 function end(){
  if(gesture&&scroll.hasPointerCapture(gesture.pointerId))scroll.releasePointerCapture(gesture.pointerId);
  gesture=null;scroll.classList.remove('is-panning');
  updateCursor();
 }
 scroll.addEventListener('contextmenu',event=>event.preventDefault());
 scroll.addEventListener('mousedown',event=>{
  if(event.button===2&&tool){
   event.preventDefault();end();select(null);
  }
 });
 scroll.addEventListener('pointerdown',event=>{
  if(gesture||![0,2].includes(event.button))return;
  const right=event.button===2;
  if(right&&tool)return;
  suppressClick=false;
  if(!right&&!tool&&event.target.closest('button'))return;
  event.preventDefault();
  suppressClick=true;
  const mode=right?'pen':tool;
  gesture={pointerId:event.pointerId,button:event.button,mode,x:event.clientX,y:event.clientY};
  if(event.isTrusted)scroll.setPointerCapture(event.pointerId);
  updateCursor();
  if(mode){palette.hidden=true;gesture.last=point(event);stroke(gesture.last,gesture.last,mode);}
  else scroll.classList.add('is-panning');
 });
 scroll.addEventListener('pointermove',event=>{
  if(gesture?.pointerId!==event.pointerId)return;
  if(!(event.buttons&(gesture.button===2?2:1))){end();return;}
  if(gesture.mode){
   const next=point(event);stroke(gesture.last,next,gesture.mode);gesture.last=next;
  }else{
   scroll.scrollLeft-=event.clientX-gesture.x;
   scroll.scrollTop-=event.clientY-gesture.y;
   gesture.x=event.clientX;gesture.y=event.clientY;
  }
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
  scroll.addEventListener(type,event=>{if(gesture?.pointerId===event.pointerId)end();});
 }
 scroll.addEventListener('click',event=>{
  if(event.detail&&(tool||suppressClick)){
   event.preventDefault();event.stopPropagation();
  }
  suppressClick=false;
 },true);
 return {
  mount(width,height){
   if(ink.width!==width||ink.height!==Math.ceil(height)){ink.width=width;ink.height=Math.ceil(height);}
   map.append(ink);
   updateCursor();
  },
  updateCursor,
  reset(){end();select(null);clear();suppressClick=false;},
 };
}
