import {createBasin} from './surge-basin.js';
import {inductionCourt} from './induction-court.js';
import {createObservatory} from './observatory.js';
import {createBoilerRoom} from './boiler-room.js';
import {createReedField} from './reed-field.js';
import {createStonePlatform} from './stone-platform.js';
import * as THREE from 'three';
export const BOSS_ARENA_RADIUS=11;
/** Shared runtime geometry; no browser-only asset URLs or native packaging hooks. */
export function createArenaView(scene,ground,grid,doc=globalThis.document){
  const boiler=createBoilerRoom(scene);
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
  const moon=new THREE.Vector3(-5,13,6),silver=new THREE.Color('#e6e5ff'),mist=new THREE.Color('#625e7e');
  const court=inductionCourt(scene),basin=createBasin(scene),haze=new THREE.Color(0x94afb3);
  return {ready:Promise.all([ready,court.ready]),court,basin,group,columnParts,boiler,stonePlatform,reedField,setMode(mode){
    const practice=mode==='practice',foundry=mode==='cinderWarden',stone=mode==='stonekeeper',reeds=mode==='samurai';
    court.root.visible=mode==='scythemoth';
    const surge=mode==='surge';basin.setMode(surge);
    const observatory=!surge&&!court.root.visible&&!practice&&!foundry&&!stone&&!reeds;
    if(daylight){
      daylight.position.copy(court.root.visible?moon:(surge||stone)?terraceSun:observatory?dawn:defaultSun);
      daylight.color.copy(court.root.visible?silver:surge?warm:stone?terraceSunColor:observatory?warm:defaultSunColor);
      daylight.intensity=stone?3.6:defaultSunIntensity;
    }
    if(skylight)skylight.intensity=stone?1.85:defaultSkyIntensity;
    reedField.root.visible=reeds;
    scene.fog.near=surge?11:court.root.visible?19:stone?24:reeds?20:fogNear;
    scene.fog.far=surge?45:court.root.visible?66:stone?83:reeds?75:fogFar;
    boiler.setMode(foundry);
    stonePlatform.visible=stone;
    ground.visible=practice;
    group.visible=observatory;
    grid.visible=practice;
    ground.material.color.copy(practice?baseGround:arenaGround);
    scene.background.copy(practice?baseBackground:reeds?reedSky:stone?stoneSky:arenaSky);
    scene.fog.color.copy(surge?haze:court.root.visible?mist:practice?baseFog:reeds?reedSky:stone?stoneSky:arenaSky);
  }};
}
