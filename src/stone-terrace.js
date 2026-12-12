export const STONE_TERRACE_RADIUS=11.65;
export const STONE_TERRACE_BEVEL=.9;
export const STONE_TERRACE_DEPTH=1.45;
const SLOW_RIM=.015;
const FINE_RIM=.009;
export const stoneTerraceScale=angle=>1+SLOW_RIM*Math.sin(5*angle)+FINE_RIM*Math.sin(13*angle);

export const stoneTerraceGLSL=`
 float stoneTerraceScale(float angle){
  return 1.+${SLOW_RIM}*sin(5.*angle)+${FINE_RIM}*sin(13.*angle);
 }
 bool onStoneTerrace(vec2 point){
  float radius=length(point);
  return radius<10.||radius<=${STONE_TERRACE_RADIUS}*stoneTerraceScale(atan(point.y,point.x));
 }
 bool insideStoneTerraceFace(vec3 point){
  float radius=length(point.xz);
  float bevel=${STONE_TERRACE_BEVEL}*clamp(-point.y/${STONE_TERRACE_DEPTH},0.,1.);
  return radius<10.||radius<=(${STONE_TERRACE_RADIUS}+bevel)*stoneTerraceScale(atan(point.z,point.x));
 }
`;

/** Trace both rims along the locked strike direction from a point on the deck. */
export function stoneFissureSpan(x,z,heading){
 const dx=Math.sin(heading),dz=Math.cos(heading);
 function rimDistance(direction){
  let inside=0,outside=STONE_TERRACE_RADIUS*2.1;
  for(let i=0;i<20;i++){
   const step=(inside+outside)*.5;
   const px=x+direction*step*dx,pz=z+direction*step*dz;
   if(Math.hypot(px,pz)<=STONE_TERRACE_RADIUS*stoneTerraceScale(Math.atan2(pz,px)))inside=step;
   else outside=step;
  }
  return (inside+outside)*.5;
 }
 const back=rimDistance(-1),front=rimDistance(1),center=(front-back)*.5;
 return {x:x+dx*center,z:z+dz*center,length:back+front,impactOffset:-center};
}
