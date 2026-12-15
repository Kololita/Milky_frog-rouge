import {inductionCourt} from './induction-court.js';
import {createObservatory} from './observatory.js';
import {createBoilerRoom} from './boiler-room.js';
import {createReedField} from './reed-field.js';
import {createStonePlatform} from './stone-platform.js';
import * as THREE from 'three';
export const BOSS_ARENA_RADIUS=11;
/** Shared runtime geometry; no browser-only asset URLs or native packaging hooks. */
export function createArenaView(scene,ground,grid,doc=globalThis.document){
  const boiler=createBoilerRoom(scene,doc);
  const stonePlatform=createStonePlatform(scene);
  const reedField=createReedField(scene);
  const {group,columnParts,ready}=createObservatory(scene);
  const dawn=new THREE.Vector3(8,11,9),warm=new THREE.Color('#ffdfac');
  const daylight=scene.children.find(child=>child.isDirectionalLight);
  const skylight=scene.children.find(child=>child.isHemisphereLight);
  const defaultSun=daylight?.position.clone();
  const defaultSunColor=daylight?.color.clone(),defaultSunIntensity=daylight?.intensity;
  const defaultSkyIntensity=skylight?.intensity;
  const terraceSun=new THREE.Vector3(-12,4.6,6);
  const terraceSunColor=new THREE.Color('#ffe8cb');
  const baseGround=ground.material.color.clone(),baseBackground=scene.background.clone(),baseFog=scene.fog.color.clone();
  const fogNear=scene.fog.near,fogFar=scene.fog.far,reedSky=new THREE.Color("#afb6a6");
  const arenaGround=new THREE.Color('#272c39'),arenaSky=new THREE.Color('#9ba3b6'),stoneSky=new THREE.Color('#adb8c4');
  const court=inductionCourt(scene);
  return {ready:Promise.all([ready,court.ready]),court,group,columnParts,boiler,stonePlatform,reedField,setMode(mode){
    const practice=mode==='practice',foundry=mode==='cinderWarden',stone=mode==='stonekeeper',reeds=mode==='samurai';
    court.root.visible=mode==='scythemoth';
    const observatory=!court.root.visible&&!practice&&!foundry&&!stone&&!reeds;
    if(daylight){
      daylight.position.copy(stone?terraceSun:observatory?dawn:defaultSun);
      daylight.color.copy(stone?terraceSunColor:observatory?warm:defaultSunColor);
      daylight.intensity=stone?3.6:defaultSunIntensity;
    }
    if(skylight)skylight.intensity=stone?1.85:defaultSkyIntensity;
    reedField.root.visible=reeds;
    scene.fog.near=stone?24:reeds?20:fogNear;
    scene.fog.far=stone?83:reeds?75:fogFar;
    boiler.setMode(foundry);
    stonePlatform.visible=stone;
    ground.visible=practice;
    group.visible=observatory;
    grid.visible=practice;
    ground.material.color.copy(practice?baseGround:arenaGround);
    scene.background.copy(practice?baseBackground:reeds?reedSky:stone?stoneSky:arenaSky);
    scene.fog.color.copy(practice?baseFog:reeds?reedSky:stone?stoneSky:arenaSky);
  }};
}
