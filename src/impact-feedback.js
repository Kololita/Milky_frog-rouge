const CAMERA_SHAKE_SCALE=.5;
/** Short, deterministic landing feedback; it never changes orbit or controls. */
export class ImpactFeedback {
  constructor(){this.reset();this.count=0;}
  reset(){this.elapsed=Infinity;}
  trigger(strength=1,duration=.24,angularKick=0){this.elapsed=0;this.strength=strength;this.duration=duration;this.angularKick=angularKick;this.count++;}
  update(dt){this.elapsed+=Math.max(0,dt);}
  sample(){
    const t=this.elapsed;
    if(t>=.45)return {x:0,y:0,z:0,pitch:0,roll:0,ringScale:1,ringOpacity:0};
    const decay=CAMERA_SHAKE_SCALE*Math.max(0,1-t/this.duration)**2;
    const envelope=this.strength*decay;
    const kick=this.angularKick*decay;
    return {x:.035*envelope*Math.sin(t*139),y:.045*envelope*Math.sin(t*111),z:.018*envelope*Math.sin(t*157),
      pitch:kick*Math.cos(t*28),roll:.38*kick*Math.cos(t*39),
      ringScale:.55+1.4*Math.min(1,t/.45),ringOpacity:.42*(1-t/.45)};
  }
}
