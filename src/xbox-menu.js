export const REMOVE_PIECE_BUTTON=6;
const byId=id=>document.getElementById(id);
const center=e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];};
function back(root){
 if(root.id==='equipment-picker')return byId('equipment-picker-close').click();
 if(root.id==='run-class-screen')return byId('run-class-back').click();
 if(root.open&&root.dispatchEvent(new Event('cancel',{cancelable:true})))root.close();
}
function change(el,d){
 if(el.matches('select'))el.selectedIndex=Math.max(0,Math.min(el.options.length-1,el.selectedIndex+d));
 else if(d>0)el.stepUp();else el.stepDown();
 for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
}
function neighbor(all,current,dx,dy){
 const [x,y]=center(current);
 let best,score=Infinity;
 for(const el of all){
  const [a,b]=center(el),along=(a-x)*dx+(b-y)*dy,side=Math.abs((a-x)*dy-(b-y)*dx);
  if(along<3)continue;
  const cost=along+side*2+side*side/along;
  if(cost<score){best=el;score=cost;}
 }
 return best;
}
export function createPadMenu(equipment){
 let focus,repeat=0,direction='',drawing=false;
 function clear(){
  focus?.classList.remove('pad-focus');focus=null;direction='';
  if(drawing)draw('pointerup');
 }
 function select(el){
  if(!el)return;
  focus?.classList.remove('pad-focus');focus=el;
  el.classList.add('pad-focus');
  if(window.couchSeat!==2)el.focus({preventScroll:true});
  el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  if(el.dataset.x!=null&&equipment.holding)equipment.padPreview(...center(el));
 }
 function draw(type){
  const map=byId('run-map-scroll'),[x,y]=center(map);
  drawing=type!=='pointerup';
  map.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,pointerId:991,buttons:drawing?1:0,bubbles:true}));
  map.classList.toggle('pad-drawing',drawing);
 }
 function update(root,left,right,taps,held,time,dt){
  const hit=i=>taps.includes(i);
  const board=root.id==='equipment-dialog',carrying=board&&equipment.holding;
  const map=root.matches('.run-map-preview,#run-screen');
  if(map){
   const scroll=byId('run-map-scroll');
   if(hit(4)||hit(5))byId('run-map-zoom-'+(hit(4)?'out':'in')).click();
   scroll.scrollBy((left.x+right.x)*dt*650,(left.y+right.y)*dt*650);
   if(hit(2)||hit(3))root.querySelector(hit(2)?'[aria-label="画笔"]':'[aria-label="橡皮"]').click();
   if(held[7]&&!drawing&&!scroll.dataset.tool)root.querySelector('[aria-label="画笔"]').click();
   if(held[7]||drawing)draw(held[7]?drawing?'pointermove':'pointerdown':'pointerup');
  }
  if(carrying&&(hit(1)||hit(6)||hit(2)||hit(3)||hit(4)||hit(5)||hit(7))){
   const code=hit(1)||hit(6)?'Escape':hit(2)?'KeyF':hit(3)?'KeyT':hit(7)?'KeyY':'KeyR';
   const cell=focus?.dataset;
   for(let n=hit(4)&&code==='KeyR'?3:1;n>0;n--)byId('equipment-dialog').dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
   if(cell?.x!=null)select(equipment.padCell(cell.x,cell.y));
   return;
  }
  if(root.id==='custom-game-dialog'&&focus?.id==='custom-game-seed'&&(hit(2)||hit(3))){
   focus.value=hit(2)?focus.value.slice(0,-1):String(Math.floor(Math.random()*1e9)).padStart(9,'0');
   focus.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  if(hit(1)||map&&hit(8)||root.id==='settings-dialog'&&hit(9)){back(root);return;}
  if(!map&&Math.abs(right.y)>.1){
   for(let el=focus;el;el=el.parentElement)if(el.scrollHeight>el.clientHeight+2&&/auto|scroll/.test(getComputedStyle(el).overflowY)){el.scrollTop+=dt*560*right.y;break;}
  }
  let dx=Number(held[15])-Number(held[14]),dy=Number(held[13])-Number(held[12]);
  if(!map&&!dx&&!dy&&left.r>.42){
   if(Math.abs(left.x)>Math.abs(left.y))dx=Math.sign(left.x);else dy=Math.sign(left.y);
  }
  if(dx)dy=0;
  const dir=dx||dy?dx+','+dy:'';
  const step=dir&&(direction!==dir||time>=repeat);
  if(step)repeat=time+(direction===dir?105:340);
  direction=dir;
  if(!step&&!taps.length&&focus?.isConnected&&root.contains(focus)&&!focus.disabled&&!focus.closest('[hidden]'))return;
  const all=[...root.querySelectorAll('button,input:not([readonly]),select,summary,[role="button"],[tabindex="0"]')].filter(el=>
    !el.matches(':disabled,.assembly-tile,[type="hidden"],[aria-disabled="true"]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
  if(!all.length)return;
  const code=focus?.id==='duo-code';
  if((code&&focus.value.length<=6||focus?.id==='custom-game-seed')&&step){
   if(dx>0&&focus.value.length<(code?6:9))focus.value+='0';
   else if(dx<0&&focus.value)focus.value=focus.value.slice(0,-1);
   else if(dy)focus.value=focus.value.slice(0,-1)+((Number(focus.value.slice(-1))-dy+10)%10);
   focus.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  // A held across a ready check must never select Leave as the default.
  if(!all.includes(focus)&&root.classList.contains('duo')){
   const join=byId('duo-code').value.trim().length>=6;
   const preferred=['duo-begin','duo-choice','duo-mode','duo-copy',...(join?['duo-join']:[]),'duo-host','duo-code','duo-card-close'];
   const target=preferred.map(byId).find(el=>all.includes(el));
   if(!target&&!hit(4)&&!hit(5))return;
   select(target??all[0]);
  }
  if(!all.includes(focus))select(all.find(e=>e.matches('#rank-confirm,#run-class-detail-confirm,#run-class-roster button,#run-class-roster [role=button],#equipment-add,.equipment-choice,#home-new-game,#home-continue-game,#settings-close,#pad-back'))??all[0]);
  if(step){
   if(dx&&focus.matches('select,[type="range"]'))change(focus,dx);
   else{
    const next=(focus.matches('.assembly-cell')&&equipment.padCell(+focus.dataset.x+dx,+focus.dataset.y+dy))||neighbor(all,focus,dx,dy);
    if(!carrying||next?.matches('.assembly-cell'))select(next);
   }
  }
  if((hit(4)||hit(5))&&!map)select(all[(all.indexOf(focus)+(hit(5)?1:-1)+all.length)%all.length]);
  if(!hit(0)&&!(board&&hit(REMOVE_PIECE_BUTTON)))return;
  if(focus.id==='duo-code'){byId('duo-join').click();return;}
  if(focus.id==='custom-game-seed'){focus.form.requestSubmit();return;}
  if(focus.matches('select')){
   if(focus.selectedIndex===focus.options.length-1)focus.selectedIndex=-1;
   change(focus,1);return;
  }
  if(focus.matches('.assembly-cell')){
   const {x,y}=focus.dataset;
   equipment.padActivate(+x,+y,hit(REMOVE_PIECE_BUTTON));
   select(equipment.padCell(x,y));return;
  }
  focus.click();
  if(equipment.holding&&root.id==='equipment-picker')select(equipment.padStart());
 }
 return {update,clear};
}
