import {ASCENSIONS} from './ascension.js';
import './ascension.css';

const colors=['#8de0c1','#bcdf93','#f6d884','#ffbc74','#ff996d','#ff827e'];

export function createRankControls(doc,settings,onArenaChange){
 const get=id=>doc.getElementById(id);
 const panel=get('rank-dialog'),arena=get('arena-rank'),preference=get('settings-rank');
 const list=get('rank-list'),confirm=get('rank-confirm'),scope=get('rank-scope');
 const last=ASCENSIONS.length-1;
 let selected,activeRank=null,accept,cancel;
 const rows=ASCENSIONS.map(([name,detail],i)=>{
  const li=doc.createElement('li'),button=doc.createElement('button');
  button.type='button';
  button.innerHTML='<span class="rank-index"></span><span><b></b><span class="rank-description"></span></span><span class="rank-check" aria-hidden="true"></span>';
  button.querySelector('.rank-index').textContent=i;
  button.querySelector('b').textContent=name;
  button.querySelector('.rank-description').textContent=detail;
  button.onclick=()=>select(i);
  li.append(button);list.append(li);
  return button;
 });

 function select(rank){
  selected=Math.min(last,Math.max(0,rank));
  panel.style.setProperty('--rank-accent',colors[selected]);
  get('rank-number').textContent=selected;
  get('rank-title').textContent=ASCENSIONS[selected][0];
  get('rank-summary').textContent=ASCENSIONS[selected][2];
  get('rank-health').textContent='+'+selected*20+'%';
  get('rank-damage').textContent='+'+selected*10+'%';
  for(const [i,button] of rows.entries()){
   const applied=i>0&&i<=selected;
   button.classList.toggle('applied',applied);
   button.setAttribute('aria-pressed',String(i===selected));
   button.querySelector('.rank-check').textContent=i===selected?'◆':applied?'✓':'';
   button.querySelector('b').textContent=ASCENSIONS[i][0]+(applied&&i!==selected?' · 已生效':'');
  }
  const rules=list.parentElement;
  if(rules.scrollHeight>rules.clientHeight){
   const box=rules.getBoundingClientRect(),row=rows[selected].getBoundingClientRect();
   if(row.bottom>box.bottom)rules.scrollTop+=row.bottom-box.bottom+8;
   else if(row.top<box.top)rules.scrollTop=selected===0?0:rules.scrollTop+row.top-box.top-8;
  }
  panel.querySelector('.rank-prev').disabled=selected===0;
  panel.querySelector('.rank-next').disabled=selected===last;
 }
 function showPreference(current){
  activeRank=current;
  const rank=settings.values.ascension;
  preference.textContent='进阶 '+(current??rank)+(current!=null&&current!==rank?' · 下局 '+rank:'');
 }
 function save(rank,fromArena){
  settings.setAscension(rank);
  if(fromArena)onArenaChange(rank);
  renderArena();
 }
 function open(label,onConfirm,onBack,notice=''){
  accept=onConfirm;cancel=onBack;
  scope.hidden=!notice;scope.textContent=notice;
  confirm.textContent=label;
  panel.showModal();
  select(settings.values.ascension);
  panel.scrollTop=0;
  confirm.focus({preventScroll:true});
 }
 function close(confirmed){
  const callback=confirmed?accept:cancel;
  accept=cancel=null;
  panel.close();
  callback?.(selected);
 }
 confirm.onclick=()=>close(true);
 get('rank-close').onclick=()=>close(false);
 panel.addEventListener('cancel',event=>{event.preventDefault();close(false);});
 preference.onclick=()=>open('保存进阶',rank=>{
  save(rank,false);
  showPreference(activeRank);
 },null,activeRank==null?'':'本局保持进阶 '+activeRank+'，新选择从下一局生效。');

 // Both views support the same arrows. The full-screen selector only commits on confirmation.
 function bindArrows(root,step){
  for(const [dir,delta] of [['prev',-1],['next',1]]){
   root.querySelector('.rank-'+dir).onclick=()=>step(delta);
  }
  root.addEventListener('keydown',event=>{
   if(root===panel){
    event.stopPropagation();
    if(event.key==='Escape'){
     event.preventDefault();
     if(!event.repeat)close(false);
     return;
    }
   }
   if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();
   step(event.key==='ArrowLeft'?-1:1);
  });
 }
 bindArrows(panel,delta=>{
  const focus=doc.activeElement;
  select(selected+delta);
  if(rows.includes(focus))rows[selected].focus();
  else if(focus?.disabled)confirm.focus({preventScroll:true});
 });

 arena.setAttribute('role','group');
 arena.setAttribute('aria-label','选择进阶');
 arena.innerHTML=`<button type="button" class="rank-prev" aria-label="降低进阶">‹</button>
  <button type="button" class="rank-info" aria-haspopup="dialog" title="查看累计规则">
    <span class="rank-overview" aria-live="polite"><strong class="rank-name"></strong><span class="rank-pips" aria-hidden="true"></span><span class="rank-values"></span><span class="rank-more">规则 ↗</span></span>
    <span class="rank-rule"></span>
  </button>
  <button type="button" class="rank-next" aria-label="提高进阶">›</button>`;
 function renderArena(){
  const rank=settings.values.ascension;
  arena.style.setProperty('--rank-accent',colors[rank]);
  arena.querySelector('.rank-name').textContent='进阶 '+rank+' · '+ASCENSIONS[rank][0];
  arena.querySelector('.rank-pips').textContent='◆'.repeat(rank)+'◇'.repeat(last-rank);
  arena.querySelector('.rank-values').textContent='敌人生命 +'+rank*20+'%　伤害 +'+rank*10+'%';
  arena.querySelector('.rank-rule').textContent=ASCENSIONS[rank][2];
  arena.querySelector('.rank-prev').disabled=rank===0;
  arena.querySelector('.rank-next').disabled=rank===last;
 }
 const info=arena.querySelector('.rank-info');
 info.onclick=()=>open('确认进阶',rank=>save(rank,true));
 bindArrows(arena,delta=>{
  const next=settings.values.ascension+delta;
  if(!ASCENSIONS[next])return;
  save(next,true);
  if(next===last||next===0)info.focus({preventScroll:true});
 });
 renderArena();
 return {showPreference,chooseForRun(next,back){
  open('确认进阶，选择职业',rank=>{save(rank,false);next();},back);
 }};
}
