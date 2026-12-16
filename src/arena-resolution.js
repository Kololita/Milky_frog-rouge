// Track only rendered frames, independent of the simulation's clamped delta.
// Avoid pumping between resolutions. Re-evaluate at full size on arena exit.
export function arenaResolution(){
  let mode,previous,start,frames,scale=1;
  const reset=()=>{
    mode=null;previous=start=null;frames=0;scale=1;
  };
  return {
    get scale(){return scale;},
    reset,
    sample(active,time,values,height){
      const enabled=values.adaptiveArena&&values.resolution==='native';
      const next=enabled&&['samurai','cinderWarden','scythemoth','stonekeeper'].includes(active)?active:null;
      const before=scale;
      if(mode!==next){reset();mode=next;}
      if(!mode)return before!==scale;
      const gap=time-previous;
      if(previous==null||gap>220||gap<=0){
        start=time+400;frames=0;
      }
      previous=time;
      if(time<=start)return before!==scale;
      frames++;
      const elapsed=time-start;
      if(elapsed<950||frames<8)return before!==scale;
      const mean=elapsed/frames;
      const threshold=Number(values.fps)===30?41:26;
      if(mean>threshold){
        const floor=Math.min(1,Math.max(.5,540/height));
        const target=mean>49&&scale>.67 ? .62 : scale>.8 ? .8 : scale>.67 ? .67 : .55;
        const newScale=Math.max(floor,Math.min(scale,target));
        if(scale-newScale>.035)scale=newScale;
      }
      start=time+(before===scale?0:600);frames=0;
      return before!==scale;
    },
  };
}
