// Track only rendered frames, independent of the simulation's clamped delta.
// Avoid pumping between resolutions. Re-evaluate at full size on arena exit.
export function arenaResolution(){
  let mode,previous,start,frames,scale=1,fast=0;
  const reset=()=>{
    mode=null;previous=start=null;frames=0;scale=1;fast=0;
  };
  return {
    get scale(){return scale;},
    reset,
    sample(active,time,values,height){
      const enabled=values.adaptiveArena&&values.resolution==='native';
      const duo=active==='duo-host'||active==='duo-guest';
      const next=enabled&&(duo||['samurai','cinderWarden','scythemoth','stonekeeper'].includes(active))?active:null;
      const before=scale;
      if(mode!==next){reset();mode=next;}
      if(!mode)return before!==scale;
      // Co-op stays at one scale between the map and the arena. Limit the
      // *initial* pixel budget, then tune against this device's rendered FPS.
      const ceiling=duo?Math.min(1,(active==='duo-guest'?900:1080)/height):1;
      const floor=duo?Math.min(1,540/height):Math.min(1,Math.max(.5,540/height));
      if(duo)scale=Math.max(floor,Math.min(ceiling,scale));
      const gap=time-previous;
      if(previous==null||gap>(duo?800:220)||gap<=0){
        start=time+(duo?220:400);frames=0;fast=0;
      }
      previous=time;
      if(time<=start)return before!==scale;
      frames++;
      const elapsed=time-start;
      if(elapsed<(duo?750:950)||frames<(duo?5:8))return before!==scale;
      const mean=elapsed/frames;
      const threshold=Number(values.fps)===30?41:26;
      if(duo){
        const slow=mean>threshold;
        fast=mean<(Number(values.fps)===30?34:18.5)?fast+1:0;
        if(slow)scale=Math.max(floor,scale*(mean>48 ? .75 : .86));
        else if(fast>=6&&scale<ceiling){scale=Math.min(ceiling,scale*1.1);fast=0;}
      }else if(mean>threshold){
        const target=mean>49&&scale>.67 ? .62 : scale>.8 ? .8 : scale>.67 ? .67 : .55;
        const newScale=Math.max(floor,Math.min(scale,target));
        if(scale-newScale>.035)scale=newScale;
      }
      start=time+(before===scale?0:600);frames=0;
      return before!==scale;
    },
  };
}
