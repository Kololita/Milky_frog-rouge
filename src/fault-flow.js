export const STREAM_RATE=.65;
export const WAVE_SPEED=5;
export const BANK_HEIGHT=.985;

// Reduced junction storage, in metres, square metres and cubic metres per second.
export class FaultBasin {
 constructor(){this.reset();}
 reset(){
  this.depth=.3;this.time=0;this.outflow=0;this.spill=0;this.phase=0;
  this.inputVolume=0;this.outputVolume=0;this.spillVolume=0;
 }
 connect(at,width,arrivals,area){
  this.reset();this.time=at;this.width=width;this.arrivals=arrivals;this.area=area;
 }
 advance(now){
  while(this.time<now){
   const dt=Math.min(1/30,now-this.time);
   let incoming=0;
   for(const at of this.arrivals)incoming+=STREAM_RATE*Math.min(1,Math.max(0,(this.time-at)*2));
   const q=12*this.width*this.depth**1.5;
   const spill=36*Math.max(0,this.depth-BANK_HEIGHT)**1.5;
   this.inputVolume+=incoming*dt;
   this.outputVolume+=q*dt;
   this.spillVolume+=spill*dt;
   this.depth+=(incoming-q-spill)*dt/this.area;
   this.phase+=dt*Math.min(1.35,Math.max(0,q/STREAM_RATE-1)*.55);
   this.outflow=q;this.spill=spill;
   this.time+=dt;
  }
 }
}
