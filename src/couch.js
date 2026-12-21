import './couch.css';

document.title='奶蛙 · 同机双人';
document.body.className='couch';
document.body.innerHTML=`
  <header><div><b>1P</b> 键盘 + 鼠标</div>
    <button id="exit-couch">退出双人</button>
    <div><span id="pad-status">连接手柄后按 A</span>手柄 <b>2P</b></div>
  </header>
  <main id="screens"></main>
  <dialog id="leave-couch"><h2>退出同机双人？</h2><p>远征保留最近的共同存档。</p>
    <form method="dialog"><button>继续玩</button><button value="exit">退出</button></form>
  </dialog>`;
const grid=document.querySelector('#screens'),dialog=document.querySelector('#leave-couch');
const slots=[],frames=[];
let current=0,closing=false,context;
const goHome=()=>{if(!closing){closing=true;location.replace(location.pathname);}};
const focusLeft=()=>{if(!dialog.open&&document.hasFocus()&&document.activeElement!==frames[0])frames[0]?.contentWindow.focus();};
const padStatus=document.querySelector('#pad-status');
document.querySelector('#exit-couch').onclick=()=>{dialog.returnValue='';dialog.showModal();};
dialog.onclose=()=>{if(dialog.returnValue==='exit')goHome();else focusLeft();};

// Use the same serializable packets as LAN, but keep them in this tab.
// The async boundary prevents ready/ack handlers from re-entering each other.
window.naiwaCouch={
  get pad(){return Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected&&p.mapping==='standard'&&p.buttons.length>=16&&p.axes.length>=4);},
  get paused(){return dialog.open||!document.hasFocus();},
  get turn(){return current;},
  audio(){
    if(!context)context=new AudioContext({sampleRate:32000,latencyHint:'interactive'});
    return context;
  },
  join(seat,{onData,onState}){
    const i=seat-1;
    slots[i]={onData,onState};
    if(slots[0]&&slots[1])queueMicrotask(()=>{
      slots.forEach((p,n)=>p.onState('seat',{host:n===0,code:'本机',ips:[]}));
      slots.forEach(p=>p.onState('linked'));
      focusLeft();
    });
    return {
      send(data){
        if(closing)return;
        const copy=JSON.parse(JSON.stringify(data));
        queueMicrotask(()=>{if(!closing)slots[1-i].onData(copy);});
      },
      close:goHome
    };
  }
};
function layout(){
  const narrow=grid.clientWidth<1600;
  const complex=frames.map(frame=>{
    const doc=frame.contentDocument;
    return !doc?.querySelector('#duo-wait[open]')&&!!doc?.querySelector('#wardrobe[open],#equipment-dialog[open],#run-class-screen:not([hidden])');
  });
  // On small displays let the first player finish their loadout before handing over.
  current=narrow&&complex.some(Boolean)?(complex[0]?1:2):0;
  document.body.dataset.turn=current;
  for(const [i,frame] of frames.entries()){
    const box=frame.parentElement;
    box.classList.toggle('expanded',current===i+1);
    const width=box.clientWidth,height=box.clientHeight;
    const menu=!!frame.contentDocument?.querySelector('dialog[open],#run-class-screen:not([hidden]),#rest-screen:not([hidden])');
    const lobby=frame.contentDocument?.querySelector('#duo-lobby[open]');
    const scale=Math.min(1,width/(lobby?510:menu?930:720),height/650);
    if(!scale)continue;
    const key=[width,height,scale].join();
    if(frame.dataset.size===key)continue;
    frame.dataset.size=key;
    frame.style.width=Math.round(width/scale)+'px';
    frame.style.height=Math.round(height/scale)+'px';
    frame.style.transform='scale('+scale+')';
  }
  const confirm=frames[1].contentDocument?.querySelector('#run-class-detail[open],#equipment-dialog[open],#wardrobe[open]');
  const label=!window.naiwaCouch.pad?'连接手柄后按 A':confirm&&current!==1?'菜单键确认':'';
  if(padStatus.textContent!==label)padStatus.textContent=label;
}
for(let i=0;i<2;i++){
  const box=document.createElement('section'),frame=document.createElement('iframe');
  if(i)box.addEventListener('pointerdown',e=>{e.preventDefault();focusLeft();});
  frame.title=i?'2P 手柄':'1P 键盘和鼠标';
  frame.dataset.naiwaSeat=i+1;
  frame.allow='gamepad; autoplay';
  frame.src=location.pathname+'?seat='+(i+1);
  frames.push(frame);box.append(frame);grid.append(box);
  frame.onload=()=>{
    const child=frame.contentWindow;
    if(i)child.addEventListener('focus',()=>queueMicrotask(focusLeft));
    child.addEventListener('pointerdown',()=>frames.forEach(f=>f.contentWindow.couchUnlock?.()),true);
    child.addEventListener('keydown',()=>frames.forEach(f=>f.contentWindow.couchUnlock?.()),true);
    layout();focusLeft();
  };
}
window.addEventListener('focus',()=>queueMicrotask(focusLeft));
window.addEventListener('resize',layout);
layout();setInterval(layout,160);
