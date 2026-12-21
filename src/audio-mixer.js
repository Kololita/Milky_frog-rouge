// Stems share a sample grid. Only the guardian's actual hammer impact
// can re-cue the musical layers; its waterfall runs independently.
const layers={surge:2,samurai:2,stonekeeper:3,scythemoth:3,cinderWarden:1};
const root='/audio/';
export function createMixer(win,doc){
  let ctx,music,sfx,frog,voices,master,duck,settings,paused=false,equipment=false;
  let wanted='',stage=0,playing,revision=0,cues,bank,speaker,voiceKey=0,voiceTicket=0;
  let lastLine=-Infinity,hammerRaised=false;
  const clips=new Map(),tones=new Map(),last=new Map(),live=new Set();
  const shortLines=new Map();
  const seat=win.couchSeat;
  function stopLines(){
    for(const src of shortLines.values())src.stop();
    shortLines.clear();
  }
  const report=error=>console.warn('音频加载失败',error);
  function bus(parent,value=1){
    const node=ctx.createGain();
    node.gain.value=value;
    node.connect(parent);
    return node;
  }
  function fade(node,value,speed=.04){
    node.gain.setTargetAtTime(value,ctx.currentTime,speed);
  }
  function configure(values){
    settings=values;
    if(!ctx)return;
    if(!voiceEnabled()){stopLines();if(voiceKey)silence();}
    fade(master,values.muted?0:.85);
    fade(music,values.musicVolume);
    fade(voices,voiceEnabled()?values.effectVolume:0);duckMusic();
  }
  const voiceEnabled=()=>settings?.frogVoice!==false&&!settings?.muted&&settings?.effectVolume>0;
  let previewTimer;
  function previewMusic(){
    if(!ctx||!paused)return;
    win.clearTimeout(previewTimer);
    previewTimer=win.setTimeout(()=>{
      previewTimer=undefined;
      duckMusic();
    },1500);
    duckMusic();
  }
  function duckMusic(){
    const level=previewTimer!==undefined?1:(paused ? .065:equipment ? .48:1)*(voiceKey ? .50:shortLines.size ? .72:1);
    if(ctx){
      fade(duck,level,paused||voiceKey||shortLines.size ? .032:.12);
      fade(sfx,settings.effectVolume*(voiceKey ? .64:shortLines.size ? .75:1),shortLines.size||voiceKey ? .018:.09);
    }
  }
  // Keep all music layers running through the menu, including late decodes.
  function pause(value,inventory=false){
    if(paused===value&&equipment===inventory)return;
    if(!value&&previewTimer!==undefined){
      win.clearTimeout(previewTimer);
      previewTimer=undefined;
    }
    equipment=inventory;
    paused=value;
    if(speaker&&voiceKey===1)fade(speaker.gain,paused||equipment?0:.86);
    duckMusic();
  }
  async function fetchFile(path){
    const res=await win.fetch(root+path);
    if(!res.ok)throw Error(path+' '+res.status);
    return res;
  }
  async function decode(path){
    return ctx.decodeAudioData(await (await fetchFile(path)).arrayBuffer());
  }
  function getVoice(id){
    if(!clips.has(id))clips.set(id,decode('voice/'+id+'.ogg').catch(e=>{
      clips.delete(id);report(e);
    }));
    return clips.get(id);
  }
  function prime(){
    if(!ctx||bank)return;
    bank=Promise.all([fetchFile('effects.json').then(r=>r.json()),decode('effects.ogg')])
      .then(([index,buffer])=>{cues={index,buffer};})
      .catch(e=>{report(e);bank=null;});
    for(const id of [1,3,4,5,6,7,8,9,10,11,12])getVoice(id).then(buffer=>{
      if(id>=8&&buffer)tones.set(id,buffer);
    });
  }
  function unlock(){
    if(doc.hidden)return;
    if(!ctx){
      const Context=win.AudioContext??win.webkitAudioContext;
      if(!Context)return;
      try{ctx=win.couch?win.couch.audio():new Context({sampleRate:32000,latencyHint:'interactive'});}
      catch{try{ctx=new Context();}catch{return;}}

      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-9;limiter.knee.value=9;limiter.ratio.value=7;
      limiter.attack.value=.004;limiter.release.value=.18;
      limiter.connect(ctx.destination);
      master=bus(limiter,0);
      music=bus(master);duck=bus(music);sfx=bus(master);frog=bus(sfx,.8);voices=bus(master);
      configure(settings);duckMusic();
      if(wanted)loadScore(wanted,++revision);
    }
    const ready=()=>{if(ctx.state==='running')doc.getElementById?.('audio-hint')?.remove();};
    if(ctx.state!=='running')ctx.resume().then(ready).catch(report);
    else ready();
    prime();
  }
  for(const type of ['pointerdown','keydown'])win.addEventListener(type,unlock,true);
  doc.addEventListener('visibilitychange',()=>{
    if(!ctx)return;
    if(doc.hidden)ctx.suspend().catch(report);
    else unlock();
  });
  win.addEventListener('pagehide',()=>ctx?.suspend().catch(report));
  win.addEventListener('pageshow',()=>{if(ctx)unlock();});

  function arrange(speed=.21,at){
    if(playing?.name!==wanted)return;
    const charging=wanted==='scythemoth'&&stage===4;
    const crossing=charging!==playing.charging;
    playing.charging=charging;
    playing.tracks.forEach(({gain},i)=>{
      let active=i===0||Boolean(stage&(1<<(i-1)));
      let slew=speed;
      if(wanted==='stonekeeper'){
        if(i===3)active=true;
        else if(hammerRaised){active=false;slew=.085;}
      }else if(wanted==='scythemoth'){
        if(charging)active=i===3;
        // Let the incoming layer bloom before the outgoing rhythm disappears.
        if(crossing)slew=active ? .48 : .78;
      }
      gain.gain.setTargetAtTime(active?1:0,at??ctx.currentTime,slew);
    });
  }
  function loop(buffer,gain,length,at,offset=0){
    const src=ctx.createBufferSource();
    src.buffer=buffer;src.loop=true;src.loopEnd=length;
    src.connect(gain);src.start(at,offset);
    return src;
  }
  // Trigger from combat time, never a wall-clock timer. When the hammer
  // lands, bars 9 and 25 give the two slams different, unambiguous downbeats.
  function hammer(action){
    if(wanted!=='stonekeeper')return;
    const lifted=action==='lift';
    if(hammerRaised===lifted)return;
    hammerRaised=lifted;
    if(playing?.name!==wanted)return;
    let at=ctx.currentTime;
    const restart=action==='strike'||action==='plain';
    const accent=action==='strike'&&playing.accent;
    if(restart){
      at+=.012;
      // One shot on the music bus. Never repeat it when the phrase loops.
      if(accent){
        const drum=ctx.createBufferSource();
        drum.buffer=accent;
        drum.connect(bus(playing.volume,stage===3?2.496:2.145));
        drum.start(at);
      }
      const offset=playing.length*(stage===3?24:8)/32;
      for(const track of playing.tracks.slice(0,3)){
        track.src.stop(at);
        track.src=loop(track.src.buffer,track.gain,playing.length,at,offset);
      }
    }
    arrange(accent ? .06 : restart ? .018 : .12,at);
    return at;
  }
  function stopScore(){
    revision++;
    wanted='';hammerRaised=false;
    if(!playing)return;
    fade(playing.volume,0,.06);
    for(const track of playing.tracks)track.src.stop(ctx.currentTime+.42);
    playing=null;
  }
  async function loadScore(name,ticket){
    try{
      const stems=Array.from({length:1+(layers[name]??0)},(_,i)=>
        decode('music/'+name+(i?'-'+i:'')+'.ogg'));
      const [buffers,accent]=await Promise.all([
        Promise.all(stems),
        name==='stonekeeper'?decode('music/stonekeeper-downbeat.ogg').catch(report):null
      ]);
      if(ticket!==revision)return;
      const at=ctx.currentTime+.04;
      if(playing){
        fade(playing.volume,0,.16);
        for(const track of playing.tracks)track.src.stop(at+1);
      }
      const volume=bus(duck,0);
      const length=Math.min(...buffers.map(b=>b.duration));
      const tracks=buffers.map((buffer,i)=>{
        const gain=bus(volume,0);
        return {src:loop(buffer,gain,length,at),gain};
      });
      playing={name,volume,tracks,length,accent,charging:false};
      arrange(.035);
      fade(volume,1,.19);
    }catch(error){if(ticket===revision)report(error);}
  }
  function score(name,mask=0){
    if(seat===2||wanted===name&&stage===mask)return;
    stage=mask;
    if(wanted!==name){
      wanted=name;hammerRaised=false;revision++;
      if(ctx&&playing?.name!==name)loadScore(name,revision);
    }
    arrange();
  }
  // One short, filtered noise burst per steam contact. Share the SFX bus.
  function steamTone(){
    const clip=ctx.createBuffer(1,Math.round(ctx.sampleRate*.66),ctx.sampleRate);
    const data=clip.getChannelData(0);
    let low=0,high=0;
    for(let i=0;i<data.length;i++){
      const t=i/ctx.sampleRate,n=Math.random()*2-1;
      high+=.69*(n-high);low+=.18*(n-low);
      data[i]=(high-low)*Math.min(1,t*51)*Math.exp(-6.4*t)*(.73+.17*Math.sin(t*39));
    }
    return clip;
  }
  // Route by actor, since e.g. the enemy and the player share some samples.
  const sound=(...args)=>play(false,...args);
  const playerSound=(...args)=>play(true,...args);
  // React immediately even while the effects atlas is decoding or all FX slots are full.
  function shortVoice(id,volume,spacing){
    if(!voiceEnabled()||voiceKey===1||ctx.currentTime-(last.get(id)??-Infinity)<spacing)return;
    last.set(id,ctx.currentTime);
    const ticket=voiceTicket,requested=ctx.currentTime;
    function start(buffer){
      if(!buffer||!voiceEnabled()||doc.hidden||ticket!==voiceTicket||ctx.currentTime-requested>.32)return;
      const src=ctx.createBufferSource();
      src.buffer=buffer;src.connect(bus(voices,volume));
      shortLines.get(id)?.stop();
      shortLines.set(id,src);duckMusic();
      src.onended=()=>{if(shortLines.get(id)===src){shortLines.delete(id);duckMusic();}};
      // Leave room for the metal transient on a deflect.
      src.start(ctx.currentTime+(id===8 ? .055:.018));
    }
    if(tones.has(id))start(tones.get(id));else getVoice(id).then(start);
  }
  function play(player,key,volume=.6,speed=1,spacing=.065,pan=0,at){
    if(!ctx||doc.hidden||settings.muted||!settings.effectVolume)return;
    if(player&&typeof key==='number')return shortVoice(key,volume,spacing);
    if(seat===2&&!player)return;
    if(!cues){
      const then=ctx.currentTime;
      bank?.then(()=>{if(cues&&ctx.currentTime-then<.22)play(player,key,volume,speed,spacing,pan,at);});
      return;
    }
    const now=ctx.currentTime;
    if(key==='quench'&&!tones.has(key))tones.set(key,steamTone());
    const tone=tones.get(key);
    if((!cues.index[key]&&!tone)||now-(last.get(key)??-Infinity)<spacing||live.size>=24)return;
    last.set(key,now);
    const [start,duration]=tone?[0,tone.duration]:cues.index[key],src=ctx.createBufferSource();
    src.buffer=tone??cues.buffer;src.playbackRate.value=speed;
    const level=bus(player?frog:sfx,volume);
    if(pan&&ctx.createStereoPanner){
      const p=ctx.createStereoPanner();p.pan.value=pan;src.connect(p);p.connect(level);
    }else src.connect(level);
    live.add(src);
    src.onended=()=>live.delete(src);
    src.start(at??now,start,duration);
  }
  // At most one sustained ultimate is active. Loop just its section of
  // the decoded bank, never the guard gap or the following cue.
  let sustain;
  function sustainSkill(key,volume=0,speed=1){
    if(!ctx||!cues)return;
    if(settings.muted||!settings.effectVolume||paused||equipment||doc.hidden)key=null;
    if(sustain&&sustain.key!==key){
      fade(sustain.gain,0,.022);
      sustain.src.stop(ctx.currentTime+.13);
      sustain=null;
    }
    if(!key||!cues.index[key])return;
    if(!sustain){
      const [start,duration]=cues.index[key];
      const src=ctx.createBufferSource(),gain=bus(frog,0);
      src.buffer=cues.buffer;src.loop=true;src.loopStart=start;src.loopEnd=start+duration;
      src.playbackRate.value=speed;src.connect(gain);src.start(ctx.currentTime,start);
      sustain={src,gain,key,speed,volume:0};
    }
    if(Math.abs(volume-sustain.volume)>.002){
      fade(sustain.gain,volume,.038);sustain.volume=volume;
    }
    if(Math.abs(speed-sustain.speed)>.012){
      sustain.src.playbackRate.setTargetAtTime(speed,ctx.currentTime,.062);sustain.speed=speed;
    }
  }
  function silence(){
    voiceTicket++;
    if(speaker){
      speaker.gain.gain.cancelScheduledValues(ctx.currentTime);
      fade(speaker.gain,0,.022);
      speaker.src.stop(ctx.currentTime+.12);
      speaker=null;
    }
    voiceKey=0;duckMusic();
  }
  async function say(id,priority=false){
    if(!ctx||doc.hidden||!voiceEnabled())return;
    if(id!==1&&voiceKey===1)return;
    if(id===1)stopLines();
    if(id>=5&&!priority){
      if(voiceKey||ctx.currentTime-lastLine<5)return;
      lastLine=ctx.currentTime;
    }
    silence();
    const ticket=voiceTicket;
    voiceKey=id;duckMusic();
    const buffer=await getVoice(id);
    if(ticket!==voiceTicket)return;
    if(!buffer||doc.hidden){silence();return;}
    const src=ctx.createBufferSource(),gain=bus(voices,id===1 ? (paused||equipment?0:.86):.83);
    src.buffer=buffer;src.loop=id===1;src.connect(gain);
    if(!src.loop){
      const end=ctx.currentTime+buffer.duration;
      gain.gain.setValueAtTime(.83,end-.036);
      gain.gain.linearRampToValueAtTime(0,end-.002);
    }
    speaker={src,gain};
    src.onended=()=>{if(ticket===voiceTicket){speaker=null;voiceKey=0;duckMusic();}};
    src.start();
  }
  function stopEffects(){
    if(!ctx)return;
    silence();stopLines();sustainSkill(null);
    for(const src of live)src.stop();
    live.clear();last.clear();
  }
  return {configure,unlock,previewMusic,pause,score,hammer,stopScore,sound,playerSound,sustainSkill,say,silence,stopEffects,get voiceEnabled(){return voiceEnabled();},get ready(){return bank;},get voiceKey(){return voiceKey;}};
}
