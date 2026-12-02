export function attackHeight(origin,attack){
 const base=Number(origin.height??origin.y)||0;
 return {yMin:base+(attack.heightMin??.4),yMax:base+(attack.heightMax??1.4)};
}
export function overlapsHeight(volume,target,bodyHeight=1.55){
 const feet=Number(target.height??target.y)||0;
 const low=feet+.15,high=feet+(target.bodyHeight??bodyHeight);
 return volume.yMax>=low-1e-9&&volume.yMin<=high+1e-9;
}
export function forwardAttackCapsule(origin,attack){
 const radius=attack.capsuleRadius,fx=Math.sin(origin.heading),fz=Math.cos(origin.heading);
 return {shape:'capsule',radius,x:origin.x+fx*radius,z:origin.z+fz*radius,
  toX:origin.x+fx*(attack.reach-radius),toZ:origin.z+fz*(attack.reach-radius)};
}
export function overlapsForwardCapsule(origin,attack,target,targetRadius){
 const dx=target.x-origin.x,dz=target.z-origin.z;
 const sine=Math.sin(origin.heading),cosine=Math.cos(origin.heading),radius=attack.capsuleRadius;
 const forward=dx*sine+dz*cosine,side=dx*cosine-dz*sine;
 const nearest=Math.min(attack.reach-radius,Math.max(radius,forward));
 return Math.hypot(side,forward-nearest)<=radius+targetRadius;
}
