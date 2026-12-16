import {ASCENSIONS} from './ascension.js';
import './ascension.css';

export function createRankControls(doc,settings,onArenaChange){
 const panel=doc.getElementById('rank-dialog');
 const selectors=[doc.getElementById('class-rank'),doc.getElementById('arena-rank')];
 const stats=rank=>`敌人生命 +${rank*20}%　伤害 +${rank*10}%`;
 const colors=['#8de0c1','#a5dd99','#e5d484','#ffc779','#ff996d','#ff827e'];
 function render(){
  const rank=settings.values.ascension;
  for(const el of selectors){
   el.style.setProperty('--rank-accent',colors[rank]);
   el.querySelector('.rank-name').textContent=`进阶 ${rank} · ${ASCENSIONS[rank][0]}`;
   el.querySelector('.rank-pips').textContent='◆'.repeat(rank)+'◇'.repeat(5-rank);
   el.querySelector('.rank-values').textContent=stats(rank);
   el.querySelector('.rank-rule').textContent=ASCENSIONS[rank][1];
   el.querySelector('.rank-prev').disabled=rank===0;
   el.querySelector('.rank-next').disabled=rank===ASCENSIONS.length-1;
  }
 }
 function change(step,el){
  const next=settings.values.ascension+step;
  if(!ASCENSIONS[next])return;
  settings.setAscension(next);
  if(el.id==='arena-rank')onArenaChange(next);
  render();
 }
 function details(){
  const rank=settings.values.ascension;
  panel.style.setProperty('--rank-accent',colors[rank]);
  doc.getElementById('rank-title').textContent=`进阶 ${rank} · ${ASCENSIONS[rank][0]}`;
  doc.getElementById('rank-stats').textContent=stats(rank);
  const list=doc.getElementById('rank-list');
  list.replaceChildren();
  for(let i=0;i<=rank;i++){
   const li=doc.createElement('li'),title=doc.createElement('b'),detail=doc.createElement('span');
   title.textContent=ASCENSIONS[i][0];
   // Display the rules currently in force, even when later ranks replace an earlier rule.
   detail.textContent=i?ASCENSIONS[i][1]:[
    '休息回满生命。',
    rank<3?'初始 8 瓶血瓶。':'',
    rank===0?'喝药回满生命。':'',
    rank<2?'普通及以上近战格挡可获得金光。':''
   ].join('');
   li.append(title,detail);list.append(li);
  }
  panel.showModal();
 }
 doc.getElementById('rank-close').onclick=()=>panel.close();
 panel.addEventListener('keydown',e=>e.stopPropagation());
 for(const el of selectors){
  el.setAttribute('role','group');
  el.setAttribute('aria-label','选择进阶');
  el.innerHTML=`<button type="button" class="rank-prev" aria-label="降低进阶">‹</button>
    <button type="button" class="rank-info" aria-haspopup="dialog" title="查看累计规则">
      <span class="rank-overview" aria-live="polite"><strong class="rank-name"></strong><span class="rank-pips" aria-hidden="true"></span><span class="rank-values"></span><span class="rank-more">规则 ↗</span></span>
      <span class="rank-rule"></span>
    </button>
    <button type="button" class="rank-next" aria-label="提高进阶">›</button>`;
  const info=el.querySelector('.rank-info');
  info.onclick=details;
  const select=step=>{
   change(step,el);
   if(step>0&&settings.values.ascension===5||step<0&&settings.values.ascension===0)info.focus({preventScroll:true});
  };
  el.querySelector('.rank-prev').onclick=()=>select(-1);
  el.querySelector('.rank-next').onclick=()=>select(1);
  el.addEventListener('keydown',event=>{
   if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
   event.preventDefault();event.stopPropagation();
   select(event.key==='ArrowLeft'?-1:1);
  });
 }
 render();
}
