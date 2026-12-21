// A split session has two game documents. The outer page owns only the layout and transport.
const seat=Number(window.frameElement?.dataset.naiwaSeat);
if((seat===1||seat===2)&&parent.naiwaCouch){
  window.couchSeat=seat;
  window.couch=parent.naiwaCouch;
  const prefix='naiwa-couch-'+seat+':';
  const defaults=new Set(['naiwa-xbox-v1','milk-heroes-settings']);
  const store=parent.naiwaSettings??localStorage;
  window.naiwaSettings={
    getItem(key){
      const saved=localStorage.getItem(prefix+key);
      if(saved!=null||!defaults.has(key))return saved;
      const original=store.getItem(key);
      if(key!=='milk-heroes-settings')return original;
      let settings={};
      try{settings={...JSON.parse(original||'{}')};}catch{/* Use the same fallback as the settings menu. */}
      if(seat===2)settings.nickname='奶蛙 2';
      // Each viewport owns its GPU resources. Keep single-player quality preferences intact.
      Object.assign(settings,{shadowQuality:'off',reflectionQuality:'low',postQuality:'off',waterQuality:'low',resolution:'native',adaptiveArena:true});
      return JSON.stringify(settings);
    },
    setItem(key,value){localStorage.setItem(prefix+key,value);return true;}
  };
  document.body.classList.add('couch-player','seat-'+seat);
  import('./main.js').finally(()=>document.getElementById('boot-style')?.remove());
}else if(window===parent&&new URLSearchParams(location.search).get('local')==='1'){
  import('./couch.js');
}else{
  import('./main.js').finally(()=>document.getElementById('boot-style')?.remove());
}
