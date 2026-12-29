import {stageCamera} from './surge-stage.js';
import {createCoop} from './coop-ui.js';
import {createCompanion} from './coop-avatar.js';
import {stoneFissureSpan} from './stone-terrace.js';
import {createRankControls} from './ascension-ui.js';
import {createGameAudio} from './game-audio.js';
import {createJourneyStage} from './journey-stage.js';
import {arenaResolution} from './arena-resolution.js';
import {createFaceEditor} from './character-face.js';
import {createWardrobe} from './wardrobe.js';
import {createProfessionAppearance} from './profession-appearance.js';
import {deriveSeed,seededRandom} from './run-random.js';
import {GOLD_SKILLS,DEFAULT_GOLD_SKILL} from './gold-skills.js';
import {createEquipmentReforge} from './equipment-reforge.js';
import {createHingeWorkshop} from './hinge-workshop.js';
import {createImpactRing} from './impact-ring.js';
import {useGpuBillboard} from './gpu-billboard.js';
import {createPlayerEffects} from './player-effects.js';
import {createDeveloperEquipment} from './developer-equipment.js';
import {warmScene,compileSceneInBatches,waitForStartupGpu} from './startup-warmup.js';
import {createLoadingBudget,yieldStartup} from './loading-budget.js';
import {createFrameProfiler} from './frame-profiler.js';
import {damageCoolingValve} from './cooling.js';
import {launchEnemyProjectiles} from './enemy-projectiles.js';
import {createMirrorReflections} from './mirror-reflections.js';
import {ENCOUNTERS,SELECTABLE_ENCOUNTERS} from './encounters.js';
import {RUN_EVENTS as jumpEvents} from './run-events.js';
import {createRunStartUI} from './run-start.js';
import {NODE_LABELS} from './run-map.js';
import {createRunGuide} from './run-guide.js';
import {loadEnemyModels,ENEMY_MODEL_IDS} from './enemy-models.js';
import {watchModelLoading} from './model-loading.js';
import * as THREE from 'three';
import { FROG_HIT_ANIMATION_URL, loadAnimatedModel } from './assets.js';
import './style.css';
import './wardrobe.css';
import {createXbox} from './xbox.js';
import { nextBlinkDelay, movementInput, jumpForMovement, advanceMovement } from './movement.js';
import { AttackCombo } from './attack-combo.js';
import { CHARACTER_HEIGHT, DODGE_NAMES, planDodge, planDirectionalDodge, dodgeProgress, dodgeVisualTurn, dodgeEndHeading } from './dodge.js';
import { screenInputDirection, attackHeading } from './direction.js';
import { worldCameraPose, pointerYaw, advanceZoom,TargetLock,createCameraOcclusion,createCombatCamera } from './world-camera.js';
import { CAMERA, ANIMATION, BLOCK, MOVEMENT } from './control-tuning.js';
import {isGait,gaitTransitionPhase,locomotionName,locomotionRate,transitionDuration} from './locomotion-animation.js';
import { ShiftTap, isShift } from './shift-tap.js';
import { CharacterState, reconcileGesture } from './character-state.js';
import { CommandBuffer } from './command-buffer.js';
import { ActionBlend } from './action-blend.js';
import {isAttack,attackRate,advanceAttackTime,attackCanFinish,attackRecoveryGap,PALM_RELEASE_CLIP_TIME,airSlamRate,mobilityTime,jumpClearance,AirSlam,airDriftDistance} from './combat.js';
import {createFloorProbe} from './floor-probe.js';
import {ImpactFeedback} from './impact-feedback.js';
import {Battle} from './battle.js';
import {createArenaMenu} from './arena-menu.js';
import {createEnemyView,createArenaView,BOSS_ARENA_RADIUS,createWaveView,createEnemyProjectileView} from './enemy-view.js';
import {createBattleHUD} from './battle-hud.js';
import {dodgeInvulnerable} from './defense.js';
import {RAGE_STATS,GUARD_TIERS,COMBAT_FPS,PLAYER_STATS} from './battle-values.js';
import {createBackThrowClip} from './back-throw.js';
import {moveActorMotion} from './actor-collision.js';
import {createThrowGrip} from './throw-grip.js';
import {randomHomeArt} from './home-art.js';
import {createSettings,keyLabel} from './settings.js';
import {createRestSite} from './rest-site.js';
import {createRunUI} from './run-ui.js';
import {createVictoryScene} from './victory-scene.js';
import {createRunSaveStore} from './run-save.js';
import {createHitboxView} from './hitbox-view.js';
import {characterPanelRows} from './character-panel.js';
import {createEquipmentMenu} from './equipment.js';
import {createDeveloperSettings} from './developer-settings.js';

const canvas = document.querySelector('#scene');
const scene = new THREE.Scene();
import {nearestMirror,turnMirror,breakTiming} from './mirror-circuit.js';
const mirrorPrompt=document.createElement('div');
mirrorPrompt.className='interaction-prompt';mirrorPrompt.hidden=true;
mirrorPrompt.textContent='按 E 旋转镜子';document.getElementById('app').append(mirrorPrompt);
const victoryScene=createVictoryScene(scene,document.getElementById('victory-interaction'),document.getElementById('victory-hud'),()=>gameAudio.sound('coins',.53));
scene.background = new THREE.Color('#dce8e9');
scene.fog = new THREE.Fog('#dce8e9', 24, 70);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !window.couch,powerPreference:'high-performance' });
const profile = new URLSearchParams(location.search).has('profile') ? createFrameProfiler(renderer) : null;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 110);
scene.add(new THREE.HemisphereLight('#f4fbff', '#839480', 2));
const sun = new THREE.DirectionalLight('#fff0d4', 2.8);
sun.position.set(0, 16, 0);
sun.target.position.set(0,0,0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.1, far: 30 });
sun.shadow.normalBias = 0.025;
sun.shadow.bias = -0.00015;
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: '#c5d7cc', roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(160, 160, '#a0b9aa', '#a0b9aa');
grid.position.y = 0.002;
grid.material.transparent = true;
grid.material.opacity = 0.3;
scene.add(grid);

const player = new THREE.Group();
player.userData.cameraOcclusion=false;
scene.add(player);
let professionAppearance,journey,wardrobe;
function closeStage(){
 if(!journey?.state)return;
 journey.close();
 scene.add(player);player.position.set(0,0,0);player.rotation.y=heading;
}
function showStage(options){
 clearInput();inPractice=false;
 restoreStanding({clearKeys:true});
 player.visible=modelPivot.visible=true;
 modelPivot.rotation.set(0,0,0);
 journey.scene.add(player);
 journey.show({...options,player,side:coop?.side??0});
}

const modelPivot = new THREE.Group();
player.add(modelPivot);
const impactFeedback=new ImpactFeedback();
const guardImpactFeedback=new ImpactFeedback();
const cameraBeforeGuardKick=new THREE.Quaternion();
const impactRingView=createImpactRing(),impactRing=impactRingView.mesh;
scene.add(impactRing);
const battle=new Battle();
if(profile) {
  window.naiwaProfile = {
    reset: profile.reset,
    snapshot: profile.snapshot,
    foundryReflection:()=>({source:'matte'}),
    grantCounter() {
      battle.player.counterReady=true;
      battle.player.counterUntil=battle.time+5;
      battle.emit('blocked',{grade:'perfect',counterReady:true,x:player.position.x,z:player.position.z});
    },
    absorbCounter:()=>startEnergyAbsorption(),
    launchProjectile() {
      const move=battle.enemy.stats.moves.find(move=>move.projectile);
      if(!move)return false;
      launchEnemyProjectiles(battle,move);
      return battle.enemyProjectiles.length>0;
    },
    drinkPotion() {
      battle.player.health=battle.maxHealth*.5;
      return battle.usePotion();
    },
    effectState() {
      return {
        projectileVisible:enemyProjectileView.root.visible,
        potionVisible:modelPivot.getObjectByName('HealingPotion')?.visible??false,
        drinking:Boolean(battle.drinking),
        health:battle.player.health,
      };
    },
    start(mode) {
      runGame?.abandon();
      enterArena(mode);
    },
    movementState() {
      return {velocity,action:currentAction?.getClip().name,dodge:activeDodge?.name,heading,yaw:orbit.yaw,
        player:{x:player.position.x,z:player.position.z},
        enemy:{x:battle.enemy.x,z:battle.enemy.z,heading:battle.enemy.heading}};
    },
    surgeState(){
      const s=battle.surge,e=s?.active??battle.enemy;
      return {time:battle.enemyTime,hp:battle.player.health,guard:battle.player.guard,pose:battle.player.pose,
        phase:s?.phase,count:battle.enemies.length,life:e.health,mode:battle.mode,actor:e.id,
        move:e.move?.key,left:e.hitAt-e.elapsed,state:e.state,hint:s?.hint,gold:battle.player.counterReady,
        distance:Math.hypot(e.x-player.position.x,e.z-player.position.z),wet:s?.water.area(s.clock)};
    },
    encounterState() {
      const enemy=battle.enemy,model=enemyView.monsterVisuals.entries[battle.enemyStats.model];
      const hit=activeGesture?.name==='Hit'?activeGesture.action:null;
      return {mode:battle.mode,time:battle.enemyTime,state:enemy.state,motion:enemy.move?.motion,elapsed:enemy.elapsed,
        hitResolved:enemy.hitResolved,rigged:Boolean(model?.rigged&&model.ready),
        sunShadows:sun.castShadow,
        stonePlatform:arenaView.stonePlatform.visible,foundry:arenaView.boiler.root.visible,standard:arenaView.group.visible,
        playerAction:currentAction?.getClip().name,hitDuration:hit?hit.getClip().duration/hit.getEffectiveTimeScale():null};
    },
    isolate(feature) {
      arenaView.boiler.setWaterDetail(feature!=='refraction'&&settings.values.waterQuality==='high');
      renderer.shadowMap.autoUpdate=feature!=='shadow';
      mirrorReflections.setFrozen(feature==='mirror');
      const room=arenaView.boiler.root;
      for(const name of ['low-molten-reservoir','continuous-molten-inflow','molten-splash'])room.getObjectByName(name).visible=feature!=='lava';
    },
    // Deterministic effects stress scene, only exposed by the local ?profile build.
    holdBurner(){
      const e=battle.enemy;
      if(battle.mode!=='cinderWarden')throw Error('Foundry only');
      Object.assign(e,{x:0,z:0,heading:Math.atan2(7,-3),move:e.stats.moves[2],moveIndex:2,
        state:'windup',elapsed:2.1,telegraph:2,hitAt:2,nextChannelHit:Infinity,
        windup:100,swingDuration:3,activeAura:null,auraCasting:null});
    },
    junctionPreview(reverse=false,surge=false,angle=90,x=-2,z=2,low=false){
      if(battle.mode!=='stonekeeper')throw Error('Stone platform only');
      const preview=camera.clone();
      preview.position.set(x+3.9,low?1.85:5.2,z-4.6);
      preview.lookAt(x,-.48,z);
      const terrace=arenaView.stonePlatform.userData;
      const headings=[0,angle*Math.PI/180];
      terrace.clearFaults();
      for(const heading of reverse?headings.reverse():headings){
        terrace.openFault({...stoneFissureSpan(x,z,heading),heading,at:0});
      }
      terrace.update(18);
      if(surge){
        terrace.surge({x,z,radius:2,heading:0,at:18});
        terrace.update(18.4);
      }
      renderer.render(scene,preview);
      return renderer.domElement.toDataURL('image/jpeg',.94);
    },
    cruciblePreview(){
      const preview=camera.clone();
      const tank=arenaView.boiler.root.getObjectByName('low-molten-reservoir').parent;
      const center=tank.getWorldPosition(new THREE.Vector3());
      preview.position.copy(center).add(new THREE.Vector3(3.45,3.25,-4.6));
      preview.lookAt(center.add(new THREE.Vector3(0,1.72,0)));
      renderer.render(scene,preview);
      return renderer.domElement.toDataURL('image/jpeg',.94);
    },
    fluidSnapshot:()=>arenaView.boiler.fluid.snapshot(),
    breakValves(count) {
      for (const valve of battle.coolingValves.slice(0, count)) damageCoolingValve(battle, valve, valve.health);
    },
    setValveDuration(seconds) {
      for (const valve of battle.coolingValves) {
        if (Number.isFinite(valve.brokenAt)) valve.until = battle.enemyTime + seconds;
      }
      return battle.coolingValves.filter(valve=>Number.isFinite(valve.brokenAt)).length;
    },
  };
}
const restSite=createRestSite(document,{equipment:()=>equipmentMenu});
const hitboxView=createHitboxView(scene);
const enemyView=createEnemyView(scene);
const enemyViews=[enemyView];
const mirrorReflections=createMirrorReflections(renderer,scene);
const arenaView=createArenaView(scene,ground,grid);
arenaView.boiler.fluid.connect(renderer);
const waveView=createWaveView(scene),enemyProjectileView=createEnemyProjectileView(scene),cameraOcclusion=createCameraOcclusion(scene),combatCamera=createCombatCamera(scene);
const playerEffects=createPlayerEffects(scene,player,document);
const battleHUD=createBattleHUD(document,scene);
let playerKnockback;
let battleFrameTime;
let xbox;
const keys = new Set();
const attackInputsHeld=new Set();
const directionKeys = new Set(['KeyW','KeyS','KeyA','KeyD']);
const movementKeys = new Set([...directionKeys, 'ShiftLeft', 'ShiftRight']);
const shiftTap = new ShiftTap();
const orbit = { yaw:0,pitch:CAMERA.pitch,distance:CAMERA.initialDistance };
const targetLock=new TargetLock();
const lockRing=new THREE.Mesh(new THREE.RingGeometry(.43,.48,48),new THREE.MeshBasicMaterial({color:'#f7d77d',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
lockRing.name='锁定目标';lockRing.rotation.x=-Math.PI/2;lockRing.visible=false;scene.add(lockRing);
const lockShape=new THREE.Shape();lockShape.moveTo(-.10,.09);lockShape.lineTo(.10,.09);lockShape.lineTo(0,-.10);lockShape.closePath();
const lockArrow=new THREE.Mesh(new THREE.ShapeGeometry(lockShape),new THREE.MeshBasicMaterial({color:'#ffdb35',side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
useGpuBillboard(lockArrow);lockArrow.name='锁定敌人倒三角';lockArrow.renderOrder=20;lockArrow.visible=false;scene.add(lockArrow);
let targetDistance=orbit.distance;
const movementForward = new THREE.Vector3();
let mixer, currentAction, pointerX, activeGesture, activeJump, activeDodge;
let activeAirAttack,floorProbe,rightHand,throwGrip;
let actions = {};
let faceActions = {};
const combo = new AttackCombo();
const characterState = new CharacterState();
const commandBuffer = new CommandBuffer();
const bodyBlend = new ActionBlend();
let readyCommand;
let attackMotion = {}, dodgeMotion = {}, attackScale = 1, attackTravel = new THREE.Vector3();
const gestures = [
  { name: 'Jump', code: 'Space' },
  { name: 'Attack' },
  { name: 'Block', persistent: true },
  { name: 'Hit', code: 'KeyK' },
  { name: 'Dodge' },
  { name: 'Blink', code: 'KeyB', overlay: true },
  { name: 'Crouch', code: 'KeyC', persistent: true },
  { name: 'Sit', code: 'KeyX', persistent: true },
];
let heading = 0;
let velocity = 0;
let pivot;
let turnTarget;
let loaded = false;
let blockHeldAt = null;
let blockReleaseUntil = null;
let blockButtonHeld = false;
let blockQueuedAt = null;
let blockNextEligibleAt = -Infinity;
let blockLastReleaseAt = -Infinity;
let blockLastAttemptPerfect = true;
let blockAttemptPerfect = false;
let blockPerfectScale = 1;
let lastGuardWindow;
let blinkRandom=Math.random;
let blinkCountdown = nextBlinkDelay();
let menuOpenedAt=0;
const homeScreen=document.getElementById?.('home-screen');
if(homeScreen)homeScreen.hidden=true;
const startupStatus=document.getElementById('startup-status');
const startupProgress=document.getElementById('startup-progress');
const startupPercent=document.getElementById('startup-percent');
const startupProgressValues=profile?[]:null;
const startupPhases=profile?[]:null;
const foundryCompileBatches=profile?[]:null;
const foundryPreviewPasses=profile?[]:null;
if(profile){
  window.naiwaProfile.startupProgress=()=>startupProgressValues.slice();
  window.naiwaProfile.startupPhases=()=>startupPhases.slice();
  window.naiwaProfile.foundryCompileBatches=()=>foundryCompileBatches.slice();
  window.naiwaProfile.foundryPreviewPasses=()=>foundryPreviewPasses.slice();
}
function showStartupProgress(percent,message){
  const value=Math.round(percent);
  if(startupProgress)startupProgress.value=value;
  if(startupPercent)startupPercent.textContent=`${value}%`;
  if(startupStatus&&startupStatus.textContent!==message)startupStatus.textContent=message;
  if(startupPhases&&startupPhases.at(-1)?.message!==message){
    startupPhases.push({message,time:performance.now(),programs:renderer.info.programs.length});
  }
  if(startupProgress)startupProgressValues?.push(startupProgress.value);
}
function refreshHomeArt(){
  if(!homeScreen)return;
  const art=randomHomeArt(homeScreen.dataset.zodiac);
  homeScreen.dataset.zodiac=art.id;
  homeScreen.style.setProperty('--home-background',`url("${art.url}")`);
}
refreshHomeArt();
let inPractice=!homeScreen;
const practiceButton=document.getElementById?.('home-practice');
const gameAudio=createGameAudio(window,document);
if(window.couch)window.couchUnlock=gameAudio.unlock;
document.getElementById('voice-test')?.addEventListener('click',()=>{
  const {muted,effectVolume,frogVoice}=settings.values;
  const disabled=muted?'请先取消静音':!effectVolume?'请调高音效音量':!frogVoice?'请先打开奶蛙语音':'';
  if(disabled){
    const button=document.getElementById('voice-test');
    button.textContent=disabled;
    setTimeout(()=>{button.textContent='试听奶蛙语音';},1600);
    return;
  }
  gameAudio.unlock();
  gameAudio.say(3,true);
});
const quenchSound=()=>gameAudio.sound('quench',.34,1,.7);
const arenaPixels=arenaResolution();
const settings=createSettings(document,window,{
  applyAudio:gameAudio.configure,previewMusic:gameAudio.previewMusic,
  apply(values){
    gameAudio.configure(values);
    targetDistance=({near:3.5,medium:5.5,far:8})[values.camera]??5.5;
    camera.fov=48;camera.updateProjectionMatrix();
    renderer.toneMappingExposure=Number(values.brightness)||1.12;
    battle.debugHitboxes=Boolean(values.hitboxes);if(!values.hitboxes)hitboxView.clear();
    const shadowSize={off:0,low:512,medium:1024,high:2048}[values.shadowQuality];
    renderer.shadowMap.enabled=shadowSize>0;
    if(shadowSize)scene.traverse(light=>{
      // The outdoor sun pauses its shadows inside the foundry, but must still receive settings.
      if(!light.isLight||(!light.castShadow&&light!==sun)||!light.shadow)return;
      const size=Math.min(shadowSize,renderer.capabilities.maxTextureSize);
      if(light.shadow.mapSize.x===size&&light.shadow.mapSize.y===size)return;
      light.shadow.map?.dispose();light.shadow.map=null;
      light.shadow.mapSize.set(size,size);
    });
    arenaView.boiler.setQuality(values);
    mirrorReflections.setQuality(values.reflectionQuality);
    arenaPixels.reset();
    const mode=values.ui??'simple';
    const panel=document.getElementById?.('battle-hud');panel?.classList.toggle('detailed',mode==='detailed');
    if(panel)panel.style.display=mode==='none'?'none':'';
    resize(values);
  },
  onOpen(){
    coop?.setMenu(true);
    ranks.showPreference(runGame?.run?.ascension??(inPractice?battle.ascension:null));
    exitActiveLaugh();clearInput();menuOpenedAt=performance.now()/1000;},
  onClose(){
    coop?.setMenu(false);
    coop?.setPadLost(false);
    if(!coop?.fighting)resumeMenuTimers();
  },
});
let runGame,coop,companion;
const ranks=createRankControls(document,settings,rank=>{
  battle.ascension=rank;
  battle.player.potions=battle.potionCapacity;
  equipmentMenu.refresh();
});
const equipmentMenu=createEquipmentMenu(document,window,{
  characterRows:()=>characterPanelRows(battle),
  equip:loadout=>{battle.applyEquipment(loadout);battleHUD.update(battle);},
  canOpen:()=>!inPractice||battle.encounter.kind==='training'||Boolean(runGame?.run?.aftermath),
  onOpen(){
    document.getElementById('arena-rank').hidden=Boolean(coop?.active||runGame?.run)||!document.getElementById('equipment-dialog').classList.contains('prebattle');
    attackInputsHeld.clear();if(battle.counterCharge)cancelHeldCounterCharge();keys.clear();shiftTap.reset();blockButtonHeld=false;blockQueuedAt=null;releaseBlock({immediate:true});pointerX=undefined;menuOpenedAt=performance.now()/1000;},
  onClose(){resumeMenuTimers();runGame?.refreshEvent();restSite.refresh();},
});
function resumeMenuTimers(duration=performance.now()/1000-menuOpenedAt){
  if(Number.isFinite(characterState.until))characterState.until+=duration;
  if(Number.isFinite(combo.finishedAt))combo.finishedAt+=duration;
  if(blockHeldAt!==null)blockHeldAt+=duration;
  if(blockReleaseUntil!==null)blockReleaseUntil+=duration;
  blockNextEligibleAt+=duration;blockLastReleaseAt+=duration;pointerX=undefined;
}
createDeveloperSettings(document,window,{onApply(){
  battle.reset();returnToOrigin();orbit.pitch=CAMERA.pitch;
  if(loaded){
    const clip=createBackThrowClip(Object.values(actions).map(action=>action.getClip()));
    if(clip){const previous=actions.BackThrow;previous?.stop();if(previous)mixer.uncacheClip(previous.getClip());actions.BackThrow=mixer.clipAction(clip);}
  }
}});
function showHome(){
  if(coop?.active)return;
  guide.detach();
  if(!homeScreen)return;
  closeStage();runGame?.abandon();restSite.close();document.getElementById('app').classList.remove('on-map','on-rest');
  cameraOcclusion.clear();combatCamera.reset();
  clearInput();battle.reset('practice',{runHealthBonus:0,runHealthScale:1,runPoseBonus:0,runPotionCapacityDelta:0,runGold:0,profession:null,runTalents:null});arenaView.setMode('practice');returnToOrigin();inPractice=false;homeScreen.hidden=false;
  document.getElementById('app').classList.add('on-home');
  updateHomeRunButtons();
  clearCombatEffects();
  refreshHomeArt();
  orbit.yaw=Math.PI;orbit.distance=5.5;updateCamera();
  document.getElementById('home-practice').focus();
}
function enterArena(mode='practice',{run=false,floor=0}={}){
  if(!loaded)return;
  closeStage();if(!run)runGame?.abandon();restSite.close();document.getElementById?.('app')?.classList.remove('on-map','on-rest');
  cameraOcclusion.clear();combatCamera.reset();
  const mapRun=run?runGame?.run:null;
  const modifiers=mapRun?.playerModifiers??{runHealthBonus:0,runHealthScale:1,runPoseBonus:0,runPotionCapacityDelta:0};
  settings.close();battle.reset(mode,{floor,ascension:coop?.active?coop.rank:settings.values.ascension,...modifiers,runGold:mapRun?.gold??0,profession:mapRun?.startingUltimate??(coop?.arena?equipmentMenu.loadout.ultimate:null),runTalents:mapRun?.talents??null});
  if(mapRun)for(const enemy of battle.enemies)enemy.seed=deriveSeed(mapRun.seedFor('enemy-ai'),enemy.id);
  blinkRandom=mapRun?seededRandom(mapRun.seedFor('blink')):Math.random;
  blinkCountdown=nextBlinkDelay(blinkRandom);
  arenaView.setMode(mode);inPractice=true;if(homeScreen)homeScreen.hidden=true;document.getElementById?.('app')?.classList.remove('on-home');
  returnToOrigin();orbit.yaw=heading;updateCamera();
}
function enterSurge(run=false){
  if(battle.surge){
    const phase=!run&&!coop?.active?Number(new URLSearchParams(location.search).get('phase')):1;
    if(phase===3){battle.surge.enter(battle,3);battle.surge.scatter(battle.surge.home,Math.PI,5);}
    else if(phase===2)battle.surge.previewRelay(battle);
    else battle.surge.begin(battle,'arrival');
  }
}
practiceButton?.addEventListener('click',()=>{equipmentMenu.sandbox();enterArena();});
const arenaMenu=createArenaMenu(document,{select:mode=>{
  equipmentMenu.sandbox({maxLevel:true});
  battle.reset('practice',{ascension:settings.values.ascension,floor:0});
  equipmentMenu.open({beforeBattle:true,onStart:()=>enterArena(mode)});
}});
let finishArtisan;
const artisanWorkshop=createHingeWorkshop(document,{equipment:()=>equipmentMenu,finish:()=>finishArtisan?.(),dialogId:'artisan-workshop'});
const shopWorkshop=createHingeWorkshop(document,{equipment:()=>equipmentMenu,dialogId:'shop-workshop'});
const eventWorkshop=createHingeWorkshop(document,{equipment:()=>equipmentMenu,dialogId:'event-workshop',itemFilter:item=>item.slot!=='skill'});
const eventReforge=createEquipmentReforge(document,()=>equipmentMenu);
const runSave=createRunSaveStore({
  getItem:key=>(window.naiwaSettings??window.localStorage).getItem(key),
  setItem:(key,value)=>(window.naiwaSettings??window.localStorage).setItem(key,value),
});
const guide=createRunGuide({
  battle,gear:equipmentMenu,settings,storage:window.naiwaSettings??window.localStorage,
  run:()=>runGame?.run,readSave:()=>runSave.read(),writeSave:save=>runSave.save(save),save:()=>runGame?.save(),
  paired:()=>Boolean(coop?.active||coop?.inRoom||window.couchSeat),release:clearInput,
  bindings:()=>xbox?.bindings(settings.values.bindings)??settings.values.bindings,pad:()=>xbox?.active,
  state(){
    const input=currentMovement();
    const onGround=!activeJump&&!activeDodge&&!activeAirAttack&&!battle.drinking&&!battle.backThrow&&!battle.breakLaugh&&!battle.absorption&&!battle.earthRoll&&!battle.earthExit&&!battle.counterCharge;
    return {x:player.position.x,z:player.position.z,moving:input.move,sprint:input.sprint,
     jump:!!activeJump,roll:!!activeDodge,locked:!!targetLock.target,
     free:onGround&&(!activeGesture||activeGesture.name==='Block'),
     guardable:onGround&&activeGesture?.name!=='Hit'&&!battle.electricChain};
  },
  guard(origin){
    restoreStanding({preserveCounter:true});
    heading=Math.atan2(origin.x-player.position.x,origin.z-player.position.z);player.rotation.y=heading;
    blockButtonHeld=true;beginBlock();
    return {...battlePose(),guarding:true,guardElapsed:0};
  },
  project(chest){
    const size=chest?1.85:3.6;
    return victoryScene.guideTargets.flatMap(o=>{
      const p=o.getWorldPosition(new THREE.Vector3());p.y+=chest ? .57 : 1.52;
      const distance=-p.clone().applyMatrix4(camera.matrixWorldInverse).z;
      if(distance<.2)return [];
      p.project(camera);
      const h=Math.min(innerHeight*.7,size*innerHeight*camera.projectionMatrix.elements[5]/(2*distance));
      const w=h*(chest?1.08:.72);
      return [{left:(p.x+1)*innerWidth/2-w/2,top:(1-p.y)*innerHeight/2-h/2,width:w,height:h,round:true}];
    });
  }
});
function reportSaveError(){window.alert('无法保存远征进度，请检查本地存储是否可用。');}
coop=createCoop({
 battle,readPose:battlePose,avatar:()=>companion,openSettings:()=>settings.open(),closeSettings:()=>settings.close(),
 readScene(){
  const run=runGame?.run,stage=journey?.state;
  const kind=stage?.type??(run?.aftermath?'aftermath':null);
  if(!kind)return null;
  const {x,y,z}=player.position;
  return {id:kind+'/'+(run?.selected?.id??run?.layer??0),x,z,lift:y,heading:player.rotation.y};
 },
 profile:()=>({run:runGame?.run,name:settings.values.nickname||'奶蛙',look:wardrobe?.teamLook()}),
 animation:()=>({action:Object.keys(actions).find(id=>actions[id]===currentAction),clip:currentAction?.time,y:modelPivot.position.y,yaw:modelPivot.rotation.y}),
 clear:clearInput,
 resetGame(){
  settings.close();equipmentMenu.close({starting:true});
  document.getElementById('run-class-screen').hidden=true;
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  showHome();
  document.getElementById('developer-jump-go').disabled=false;
  document.getElementById('developer-equipment-get').disabled=false;
 },
 launch(seed,rank,mode,save){
  homeScreen.hidden=true;
  if(mode){
   equipmentMenu.sandbox({maxLevel:true});
   battle.reset('practice',{ascension:rank,floor:0});
   const node={id:'arena-'+mode,encounter:mode};
   const open=()=>equipmentMenu.open({beforeBattle:true,onCancel:()=>queueMicrotask(()=>{if(coop?.active)open();}),
    onStart:()=>coop.prepare(node,()=>{enterArena(mode);coop.fight(node,player);})});
   open();
  }else if(save)runGame.resume(save);
  else runStart.open(seed);
  document.getElementById('developer-jump-go').disabled=true;
  document.getElementById('developer-equipment-get').disabled=true;
 },
});
runGame=createRunUI(document,{
  coop,
  preferredRank:()=>settings.values.ascension,
  saveStore:runSave,
  getAssembly:()=>equipmentMenu.assembly,
  onSaveError:reportSaveError,
  eventState:()=>({health:battle.player.health,maxHealth:battle.maxHealth,potions:battle.player.potions,capacity:battle.potionCapacity,attack:battle.player.attackPower,canReforge:eventReforge.canOpen(),canHinge:eventWorkshop.canOpen('hinge'),canTrim:eventWorkshop.canOpen('trim'),canBoth:eventWorkshop.canOpen('both'),upgradeItems:equipmentMenu.hingeItems().filter(entry=>entry.upgrade&&entry.item.slot!=='skill').map(entry=>entry.item.id),flaskRefillClaims:[...battle.flaskRefillClaims]}),
  applyEvent:effect=>{
   if(effect.talent==='devil')equipmentMenu.signContract(seededRandom(runGame.run.seedFor('devil')));
   if(effect.lostHealth)runGame.run.eventStats.lostHealth=effect.lostHealth;
   if(effect.capacity){const run=runGame.run;run.eventPotionCapacity=(run.eventPotionCapacity??0)+effect.capacity;battle.runPotionCapacityDelta=run.playerModifiers.runPotionCapacityDelta;}
   if(effect.talent!=='devil')battle.player.health=Math.min(battle.maxHealth,effect.health);
   battle.player.potions=Math.min(battle.potionCapacity,effect.potions);
   for(const id of effect.upgraded??[])equipmentMenu.upgradeItem(id);
   if(effect.upgraded?.length)effect.upgradeNames=Object.fromEntries(equipmentMenu.hingeItems().map(({item})=>[item.id,item.name]));
   battleHUD.update(battle);
  },
  onNew(save,progress,guided=false){
   const preset=guide.start(progress,!save,guided);
   const assembly=save?.assembly??preset??progress.startingAssembly;
   equipmentMenu.startRun({...assembly,rolls:{...progress.equipmentRolls,...assembly?.rolls}},progress.inventory,{fixedUltimate:progress.startingUltimate});
   battle.reset('practice',{floor:0,...progress.playerModifiers,runGold:progress.gold,profession:progress.startingUltimate,ascension:progress.ascension,runTalents:progress.talents});
   battle.flaskRefillClaims=new Set(save?.player.flaskRefillClaims??battle.flaskEquipmentIds);
   if(save){
    const oldMax=save.player.maxHealth;
    const health=Number.isFinite(oldMax)&&oldMax>0?save.player.health/oldMax*battle.maxHealth:save.player.health;
    battle.player.health=Math.max(0,Math.min(battle.maxHealth,Math.round(health*100)/100));
    battle.player.potions=Math.max(0,Math.min(battle.potionCapacity,save.player.potions));
   }
   battleHUD.update(battle);
   restoreStanding({clearKeys:true});
  },
  stage:showStage,
  onMap(){closeStage();restSite.close();document.getElementById('app').classList.remove('on-home');document.getElementById('app').classList.remove('on-rest');clearCombatEffects();targetLock.clear();inPractice=false;if(homeScreen)homeScreen.hidden=true;document.getElementById('app').classList.add('on-map');},
  prepare(node,start,cancel){
   if(guide.prepare(node)){start();return;}
   const open=()=>equipmentMenu.open({beforeBattle:true,onStart:()=>coop?.active?coop.prepare(node,start):start(),onCancel:coop?.active?()=>queueMicrotask(()=>{if(coop?.active)open();}):cancel});
   open();
  },
  startBattle(node,opening={energy:0,enemyHealthFactor:1}){
   const health=battle.player.health,potions=battle.player.potions;
   enterArena(node.encounter,{run:true,floor:node.layer+1});
   battle.player.health=Math.min(battle.maxHealth,health);
   battle.player.energy=opening.energy;battle.player.potions=potions;
   battle.player.shield=opening.shield??0;battle.player.eventDamageMultiplier=opening.damage??1;
   battle.startTalentEncounter();
   if(opening.openingDamage)battle.applyPlayerStatus(opening.openingDamage);
   if(opening.enemyHealthFactor!==1)for(const enemy of battle.enemies)enemy.health=enemy.maxHealth=Math.round(enemy.maxHealth*opening.enemyHealthFactor*100)/100;
   if(battle.surge)battle.surge.hp=battle.surge.max=battle.enemy.maxHealth;
   guide.enter(node);
   coop?.fight(node,player);
  },
  showAftermath(node,state,resumed){
   if(coop?.active)coop.retire();
   if(resumed){
    const health=battle.player.health,potions=battle.player.potions;
    enterArena(node.encounter,{run:true,floor:node.layer+1});
    battle.player.health=health;battle.player.potions=potions;
    for(const enemy of battle.enemies){enemy.state='dead';enemy.health=0;enemy.elapsed=1;}
   }
   battle.clearBattleEffects({preserveScenery:true});
   hitboxView.clear();playerEffects.clear();battleHUD.clearEffects();
   targetLock.clear();restoreStanding({clearKeys:true});battleHUD.update(battle);
   const startAngle=coop?.active?0:Math.atan2(player.position.x,player.position.z);
   const destinations=runGame.run.available().slice().sort((a,b)=>a.x-b.x);
   const layout=planVictoryGates(destinations.length,startAngle);
   const obstacle=victoryScene.footprint(state.kind);
   const distance=Math.hypot(player.position.x,player.position.z);
   const clearance=obstacle.radius+PLAYER_STATS.radius+.04;
   if(distance<clearance){
    const away=distance>1e-4?startAngle:heading+Math.PI*.82;
    player.position.set(Math.sin(away)*clearance,0,Math.cos(away)*clearance);
   }
   victoryScene.show(state,layout.heading,layout.radius,coop?.active?0:Math.atan2(player.position.x,player.position.z),destinations,i=>layout.positions[i],runGame.run.guidedRoute[1],coop?.active);
   document.getElementById('app').classList.add('on-aftermath');
   faceVictoryTarget();
  },
  animateReward(stage,gold){
   victoryScene.animate(stage,gold);
   if(stage==='claimed')faceVictoryTarget();
  },
  enterRest:(leave,options)=>openRestSite(leave,options),
  onPotionPurchased:progress=>{battle.runPotionCapacityDelta=progress.playerModifiers.runPotionCapacityDelta;battle.refillPotions(1);battleHUD.update(battle);},
  awardTalent:talents=>{battle.applyRunTalents(talents);battleHUD.update(battle);},
  award:(item,roll,upgrade)=>equipmentMenu.grant(item.id,roll,upgrade),
  openInventory:()=>equipmentMenu.open(),
  openSettings:()=>settings.open(),
  shopWorkshop,eventWorkshop,eventReforge,
  openArtisan(done){finishArtisan=done;return artisanWorkshop.open({onlyTrim:true});},
  onExit(){showHome();},
});
const developerEquipment=createDeveloperEquipment(document,{grant:(id,roll)=>{if(!equipmentMenu.debugGrant(id,roll))return false;const run=runGame?.run;if(run){if(!run.inventory.includes(id))run.inventory.push(id);if(roll)run.equipmentRolls[id]=roll;}return true;}});
document.getElementById('developer-equipment-get').addEventListener('click',()=>{if(loaded)developerEquipment.open();});
const jumpSelect=document.getElementById('developer-jump-target');
const jumpEntries=[];
for(const [type,label] of Object.entries(NODE_LABELS)){
 const group=document.createElement('optgroup');group.label=label;
 const encounters=SELECTABLE_ENCOUNTERS.filter(encounter=>encounter.kind===type);
 const choices=type==='event'
  ?jumpEvents.map((event,eventIndex)=>({label:event.name,eventIndex}))
  :encounters.map(encounter=>({label:encounter.name??encounter.stats.name,encounter:encounter.id}));
 if(!choices.length)choices.push({label});
 for(const choice of choices){
  const option=document.createElement('option');option.value=String(jumpEntries.length);option.textContent=choice.label;
  jumpEntries.push({type,...choice});group.append(option);
 }
 jumpSelect.append(group);
}
document.getElementById('developer-jump-go').addEventListener('click',()=>{if(!loaded)return;settings.close();equipmentMenu.close({starting:true});guide.detach();restSite.close();clearInput();runGame.jump(jumpEntries[Number(jumpSelect.value)]);});

const homeNewGame=document.getElementById('home-new-game'),homeContinue=document.getElementById('home-continue-game');
const newGameDialog=document.getElementById('new-game-dialog'),discardGameDialog=document.getElementById('discard-game-dialog');
const customGameButton=document.getElementById('home-custom-game');
const customGameDialog=document.getElementById('custom-game-dialog');
const customGameForm=document.getElementById('custom-game-form');
const customGameSeed=document.getElementById('custom-game-seed');
const customGameError=document.getElementById('custom-game-error');
const runStart=createRunStartUI(document,{
  onPreview:gameAudio.entrance,
  onConfirm:gameAudio.entrance,
  customize:(id,done)=>wardrobe.editLook(id,done),
  offer({back,...options}){
   const next=()=>showStage({...options,type:'boon',route:coop?.active?coop.route:null,back:coop?.active?null:()=>{closeStage();document.getElementById('app').classList.add('on-home');back();}});
   const reveal=()=>wardrobe.reveal(options.ultimate,next,document.getElementById('run-class-detail-title').textContent);
   if(coop?.active)coop.outfit(options.ultimate,reveal);
   else reveal();
  },
  start(seed,setup){
    if(!loaded||(!coop?.active&&runSave.read())){closeStage();homeScreen.hidden=false;updateHomeRunButtons();return;}
    const begin=()=>runGame.start(seed,{...setup,lootSeat:coop?.side??0,ascension:coop?.active?coop.rank:settings.values.ascension});
    if(coop?.active)coop.meet('boon','正在领取共同选择的赠礼',begin);
    else begin();
  },
  inRoom:()=>coop?.inRoom,
  back:seed=>openRunStart(seed),
});
function openRunStart(seed){
  if(!runStart)return;
  newGameDialog.close();
  homeScreen.hidden=true;
  ranks.chooseForRun(()=>runStart.open(seed),()=>{
    homeScreen.hidden=false;
    if(runSave.read()){updateHomeRunButtons();homeContinue.focus();return;}
    newGameDialog.showModal();
  });
}
function updateHomeRunButtons(){
  const hasSave=Boolean(runSave.read());
  homeContinue.hidden=!hasSave;homeContinue.disabled=!loaded;
  homeNewGame.disabled=!loaded;homeNewGame.textContent=hasSave?'放弃当前游戏':'开始新游戏';
  homeNewGame.classList.toggle('home-primary',!hasSave);
}
const guideRestartDialog=document.getElementById('guide-restart-dialog');
function startFirstFight(){
  runGame.start(undefined,{guided:true,ultimate:'earth',ascension:0});
}
function restartGuide(confirmed=false){
  if(!loaded||coop?.active||coop?.inRoom||window.couchSeat)return;
  if(runSave.read()||runGame.run){
    if(!confirmed){guideRestartDialog.showModal();return;}
    if(!runSave.clear()){reportSaveError();return;}
  }
  guideRestartDialog.close();
  settings.close();
  equipmentMenu.close({starting:true});
  showHome();
  startFirstFight();
}
document.getElementById('guide-restart').addEventListener('click',()=>restartGuide());
document.getElementById('guide-restart-cancel').addEventListener('click',()=>guideRestartDialog.close());
document.getElementById('guide-restart-confirm').addEventListener('click',()=>restartGuide(true));
homeNewGame.addEventListener('click',()=>{
  if(!loaded)return;
  if(runSave.read())discardGameDialog.showModal();
  else if(guide.next)startFirstFight();
  else newGameDialog.showModal();
});
homeContinue.addEventListener('click',()=>{
  if(!loaded)return;
  const save=runSave.read();
  if(!save){updateHomeRunButtons();return;}
  try{runGame.resume(save);}
  catch(error){console.error(error);showHome();window.alert('无法读取此远征存档。');}
});
document.getElementById('discard-game-cancel').addEventListener('click',()=>discardGameDialog.close());
document.getElementById('discard-game-confirm').addEventListener('click',()=>{
  if(!runSave.clear()){reportSaveError();return;}
  discardGameDialog.close();updateHomeRunButtons();homeNewGame.focus();
});
document.getElementById('new-game-cancel').addEventListener('click',()=>newGameDialog.close());
document.getElementById('home-random-game').addEventListener('click',()=>{
  if(!loaded||runSave.read())return;
  openRunStart();
});
function clearSeedError(){
  customGameError.hidden=true;
  customGameSeed.removeAttribute('aria-invalid');
}
customGameButton?.addEventListener('click',()=>{
  if(!loaded)return;
  customGameForm.reset();
  clearSeedError();
  customGameDialog.showModal();
});
document.getElementById('custom-game-cancel')?.addEventListener('click',()=>customGameDialog.close());
customGameSeed?.addEventListener('input',clearSeedError);
customGameDialog?.addEventListener('keydown',event=>event.stopPropagation());
customGameForm?.addEventListener('submit',event=>{
  event.preventDefault();
  if(!loaded||runSave.read())return;
  if(!customGameSeed.validity.valid){
    customGameError.hidden=false;
    customGameSeed.setAttribute('aria-invalid','true');
    customGameSeed.focus();
    return;
  }
  const seed=customGameSeed.value;
  customGameDialog.close();openRunStart(seed);
});

document.getElementById?.('potion-use')?.addEventListener('click',()=>{if(inPractice&&!guide.frozen&&!runGame?.run?.aftermath&&!settings.opened&&!equipmentMenu.opened)battle.usePotion();});

// A pre-battle loadout is mandatory in co-op. Esc still needs a way to
// reach the settings menu after the current drag/selection is dismissed.
document.getElementById('equipment-dialog')?.addEventListener('cancel',event=>{
 if(!coop?.active||!event.currentTarget.classList.contains('prebattle'))return;
 event.preventDefault();event.stopImmediatePropagation();settings.open();
},true);
const saveAndExit=document.getElementById('return-home');
const trainSurge=document.getElementById('practice-surge');
trainSurge?.addEventListener('click',()=>{
  if(!inPractice||battle.mode!=='practice'||coop?.inRoom||runGame?.run)return;
  settings.close();document.getElementById('home-surge').click();
});
const openHomeSettings=document.getElementById('home-settings');
openHomeSettings?.addEventListener('click',()=>settings.open());
document.getElementById('settings-dialog')?.addEventListener('toggle',event=>{
  if(event.newState==='open'&&saveAndExit){
    if(trainSurge)trainSurge.hidden=!(inPractice&&battle.mode==='practice'&&!coop?.inRoom&&!runGame?.run);
    saveAndExit.hidden=!coop?.inRoom&&!homeScreen.hidden;
    guide.refreshSettings();
    saveAndExit.textContent=coop?.inRoom?(coop.active&&!coop.arena&&runGame.run?'保存并退出联机':'退出联机'):'保存并退出';
  }
});
document.getElementById?.('return-home')?.addEventListener('click',()=>{
  if(!runGame.save()){reportSaveError();return;}
  settings.close();if(coop?.inRoom)coop.close();else showHome();
});
window.addEventListener('pagehide',()=>runGame.save());
window.addEventListener('storage',()=>{if(!homeScreen.hidden)updateHomeRunButtons();});

function openRestSite(leave,options){
  if(journey.state?.type!=='rest')showStage({type:'rest'});
  journey.sit();
  modelPivot.position.y=0;
  mixer.stopAllAction();bodyBlend.reset();currentAction=undefined;
  switchAction('Sit',true);
  actions.Sit.paused=true;actions.Sit.time=Math.min(2.3,actions.Sit.getClip().duration);
  mixer.update(0);
  restSite.open(battle,leave,options);
}
function clearCombatEffects(){
  mirrorPrompt.hidden=true;
  victoryScene.clear();
  document.getElementById('app').classList.remove('on-aftermath');
  arenaView.stonePlatform.userData.clearFaults();
  battle.clearBattleEffects();restoreStanding({clearKeys:true});pointerX=undefined;
  playerEffects.clear();hitboxView.clear();
  for(const view of enemyViews){view.impactParticles.clear();view.dazeStars.visible=false;view.group.visible=false;}waveView.update(battle);enemyProjectileView.update(battle);battleHUD.clearEffects();
}
function clearInput() {
  targetLock.cancelPress();
  journey?.pause();
  attackInputsHeld.clear();
  if(battle.counterCharge)cancelHeldCounterCharge();
  battle.cancelAbsorption();
  keys.clear();
  shiftTap.reset();
  commandBuffer.clear();
  readyCommand = undefined;
  pointerX = undefined;
  pivot = undefined;
  velocity = 0;
  turnTarget = null;
  blockButtonHeld=false;
  blockQueuedAt=null;
  releaseBlock({immediate:true});
}
function playLaughPose(){
  restoreStanding({preserveCounter:true});
  activeGesture={name:'Laugh',action:actions.Laugh,forced:true};
  characterState.begin('Laugh');
  currentAction=undefined;
  switchAction('Laugh',true);
  actions.Laugh.paused=true;
  if(faceActions.Laugh){faceActions.Laugh.reset().setEffectiveWeight(1).play();faceActions.Laugh.paused=true;}
}
function exitActiveLaugh(){
  if(!battle.endActiveLaugh())return false;
  restoreStanding({preserveCounter:true});
  return true;
}
function controlKeyDown(event) {
  if(settings.opened||equipmentMenu.opened)return;
  if(runGame?.run?.aftermath&&event.code!=='KeyI'&&!movementKeys.has(event.code))return;
  if(battle.earthRoll||battle.earthExit){
    event.preventDefault();
    if(directionKeys.has(event.code))keys.add(event.code);
    return;
  }
  if(!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&exitActiveLaugh()&&event.code==='Laugh'){event.preventDefault();return;}
  if(event.code==='KeyI'&&!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();equipmentMenu.open();return;}
  const electricToggle=event.code==='KeyF'&&battle.loadout.ultimate==='electric';
  if(battle.backThrow&&!electricToggle&&event.code!=='Home'&&!movementKeys.has(event.code))return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const spec = gestures.find(item => item.code === event.code);
  if (!movementKeys.has(event.code) && !spec && !['KeyR','Home','KeyQ','KeyF','KeyI','KeyE','KeyH','Laugh'].includes(event.code)) return;
  event.preventDefault();
  if(battle.electricChain&&spec?.name!=='Attack'&&!movementKeys.has(event.code)&&!['KeyF','KeyQ','Home'].includes(event.code))return;
  if (movementKeys.has(event.code)) {
    cancelBlockRelease();
    keys.add(event.code);
    const now=performance.now();
    shiftTap.updateWalk(now,keys,canWalkForSprint());
    if (isShift(event.code) && !event.repeat) shiftTap.press(event.code,now,keys);
    shiftTap.rememberDirections(keys);
  }
  else if (!event.repeat && loaded) {
    if(battle.breakLaugh&&!electricToggle&&event.code!=='Home')return;
    if(battle.player.health<=0 && event.code!=='Home')return;
    if (event.code === 'KeyR') restoreStanding();
    else if (event.code === 'Home') {if(runGame?.run?.status!=='battle')returnToOrigin();}
    else if (event.code === 'KeyQ') {
      if(settings.values.manualLock)targetLock.press(battle.enemies,player.position,performance.now());
      else targetLock.toggle(battle.nearestEnemy(player.position));
      if(targetLock.target)battle.focusEnemy(targetLock.target);
      updateCamera();
    }
    else if (event.code === 'KeyF') startPlayerUltimate();
    else if (event.code === 'KeyI') equipmentMenu.open();
    else if (event.code === 'KeyE') battle.beginSkill();
    else if(event.code==='Laugh'){
      if(!activeJump&&!activeDodge&&!activeAirAttack&&!battle.drinking&&(!activeGesture||activeGesture.persistent)&&battle.beginActiveLaugh())playLaughPose();
    }
    else if (event.code === 'KeyH') battle.usePotion();
    else {if(spec.name==='Attack')battle.noteAttackInput();triggerGesture(spec);}
  }
}
function controlKeyUp(event) {
  if(event.code==='KeyQ'&&settings.values.manualLock){
    if(settings.opened||equipmentMenu.opened){targetLock.cancelPress();return;}
    targetLock.release(battle.enemies,player.position,performance.now());
    if(targetLock.target)battle.focusEnemy(targetLock.target);
    updateCamera();return;
  }
  if(battle.earthRoll||battle.earthExit){keys.delete(event.code);event.preventDefault();return;}
  if(settings.opened||equipmentMenu.opened)return;
  const dodgeKeys = isShift(event.code) ? shiftTap.release(event.code,performance.now(),keys) : null;
  keys.delete(event.code);
  shiftTap.updateWalk(performance.now(),keys,canWalkForSprint());
  shiftTap.rememberDirections(keys);
  if (movementKeys.has(event.code)) event.preventDefault();
  if (dodgeKeys && loaded && !event.consumed) requestDodge(dodgeKeys);
}
function dispatchBinding(event,down,physical) {
  if(coop?.paused||coop?.active&&physical==='Home'||coop?.fighting&&battle.player.health<=0)return;
  if(journey?.state){
    const modal=document.querySelector('dialog[open]');
    if(settings.opened||equipmentMenu.opened)return;
    if(physical==='KeyM'&&runGame.run&&(!modal||document.querySelector('.run-map-preview[open]'))){
     if(down&&!event.repeat){journey.pause();runGame.viewMap();}return;
    }
    if(modal)return;
    const code=event.pad?event.action:physical==='KeyE'?physical:settings.resolve(physical);
    if(code==='KeyI'&&runGame.run&&down&&!event.repeat){journey.pause();equipmentMenu.open();return;}
    if(code==='KeyE'&&physical!=='KeyE')return;
    if(code){journey.key(code,down,event.repeat);if(directionKeys.has(code))event.preventDefault();}
    return;
  }
  if(settings.opened||equipmentMenu.opened||!inPractice)return;
  if(physical==='KeyE'&&down&&!guide.frozen){
    const mirror=nearestMirror(battle.enemy,player.position);
    if(mirror){
      if(!event.repeat){
        if(battle.coop)battle.coop.mirror(battle.enemy,mirror);else turnMirror(battle.enemy,mirror);
        if(battle.enemy.field.solved){
          gameAudio.sound('thunder',.55,1.24);
          gameAudio.sound('shatter',.56,1.35);
        }else gameAudio.sound('loot',.4,1.15);
      }
      event.preventDefault();return;
    }
  }
  const aftermath=runGame?.run?.aftermath;
  if(aftermath){
    const modal=document.querySelector('dialog[open]');
    const canMap=!modal||modal.matches('.run-map-preview,#loot-dialog');
    if(physical==='KeyM'&&canMap&&down&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
      event.preventDefault();clearInput();runGame.viewMap();return;
    }
    if(modal)return;
    const interact=guide.active&&!event.pad?settings.resolve(physical)==='Laugh':physical==='KeyE';
    if(interact){
      event.preventDefault();
      if(down&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
        const target=victoryScene.nearest(player.position);
        if(target?.id!=null){
          if(coop?.active&&aftermath.stage==='claimed')return;
          clearInput();runGame.leaveAftermath(target);
        }
        else if(target&&runGame.openAftermath())gameAudio.sound('loot',target==='chest' ? .22:.64);
      }
      return;
    }
  }
  const code=event.pad?event.action:settings.resolve(physical);
  if(!code)return;
  if(guide.consume(code,down,event.repeat)){event.preventDefault();return;}
  if(code==='Mouse0'){
    if(down)attackInputsHeld.add(physical);
    else attackInputsHeld.delete(physical);
  }
  if(code.startsWith('Mouse')){const mapped={button:Number(code.slice(5)),preventDefault:()=>event.preventDefault()};down?controlMouseDown(mapped):controlMouseUp(mapped);}
  else {const mapped={code,consumed:event.consumed,repeat:event.repeat,ctrlKey:event.ctrlKey,metaKey:event.metaKey,altKey:event.altKey,preventDefault:()=>event.preventDefault()};down?controlKeyDown(mapped):controlKeyUp(mapped);}
}
window.addEventListener('keydown',event=>{if(window.couchSeat!==2&&window.couch?.turn!==2)dispatchBinding(event,true,event.code);});
window.addEventListener('keyup',event=>dispatchBinding(event,false,event.code));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('auxclick', event => {if(event.button===1)event.preventDefault();});
function controlMouseDown(event) {
  if(coop?.paused)return;
  if(settings.opened||equipmentMenu.opened||runGame?.run?.aftermath)return;
  if(battle.earthRoll||battle.earthExit||(battle.electricChain&&event.button!==0)){event.preventDefault();return;}
  exitActiveLaugh();
  if(battle.breakLaugh||battle.backThrow)return;
  if (!loaded || battle.player.health<=0 || ![0,1,2].includes(event.button)) return;
  event.preventDefault();
  if(event.button===1){GOLD_SKILLS[DEFAULT_GOLD_SKILL].activate({absorb:startEnergyAbsorption});return;}
  if(event.button===2) {
    blockButtonHeld=true;
    blockQueuedAt=performance.now()/1000;
    if(blockHeldAt!==null){
      // A successful parry may re-arm immediately without dropping the arm pose.
      if(blockReleaseUntil!==null&&blockAttemptPerfect){lastGuardWindow={start:blockHeldAt,end:blockQueuedAt,scale:blockPerfectScale,heading};blockHeldAt=null;blockReleaseUntil=null;beginBlock(blockQueuedAt);}
      return;
    }
    if(blockQueuedAt<blockNextEligibleAt-1e-9)return;
    beginBlock(blockQueuedAt);
    return;
  }
  if(event.button===0)battle.noteAttackInput();
  triggerGesture(gestures.find(spec => spec.name === (event.button === 0 ? 'Attack' : 'Block')));
}
canvas.addEventListener('mousedown',event=>dispatchBinding(event,true,`Mouse${event.button}`));
// Listen on the window so releasing over the UI or outside the canvas also works.
function controlMouseUp(event){if(event.button===0&&!attackInputsHeld.size)releaseCounterCharge();if(event.button===2){blockButtonHeld=false;blockQueuedAt=null;releaseBlock();}}
window.addEventListener('mouseup',event=>dispatchBinding(event,false,`Mouse${event.button}`));
window.addEventListener('pointercancel', () => {
  for(const input of attackInputsHeld)if(input.startsWith('Mouse'))attackInputsHeld.delete(input);
  if(!attackInputsHeld.size&&battle.counterCharge)cancelHeldCounterCharge();
  blockButtonHeld=false;blockQueuedAt=null;releaseBlock({immediate:true});
 });
function combatPointerActive(){return !coop?.paused&&inPractice&&!settings.opened&&!equipmentMenu.opened&&!restSite.opened&&battle.player.health>0&&(!runGame?.run||runGame.run.status==='battle'&&!runGame.run.aftermath)&&!document.querySelector?.('dialog[open]');}
const POINTER_ESCAPE_RECOVERY_MS=1300;
let pointerRetryUntil=0,pointerRetryTimer,pointerRequestInFlight=false,pointerReleasedByMenu=false;
function cancelPointerRetry(){
  clearTimeout(pointerRetryTimer);
  pointerRetryTimer=undefined;
}
function requestCombatPointer(){
  if(window.couchSeat===2||window.couch?.turn===2||xbox?.active||!combatPointerActive()||document.hidden||!document.hasFocus()||document.pointerLockElement===canvas||pointerRequestInFlight)return;
  const delay=pointerRetryUntil-performance.now();
  if(delay>0){
    pointerRetryTimer??=setTimeout(()=>{pointerRetryTimer=undefined;requestCombatPointer();},Math.ceil(delay));
    return;
  }
  cancelPointerRetry();
  try{
    pointerRequestInFlight=true;
    Promise.resolve(canvas.requestPointerLock?.()).catch(error=>console.warn('Pointer lock unavailable:',error.message)).finally(()=>{pointerRequestInFlight=false;});
  }catch{pointerRequestInFlight=false;}
}
document.addEventListener('pointerdown',requestCombatPointer);
document.addEventListener('click',requestCombatPointer);
window.addEventListener('keyup',event=>{if(event.code!=='Escape')requestCombatPointer();});
document.addEventListener('selectstart',event=>event.preventDefault());
document.addEventListener('dragstart',event=>event.preventDefault());
let combatPointerLocked=false;
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===canvas;
  const released=combatPointerLocked&&!locked;
  const releasedByMenu=pointerReleasedByMenu;
  pointerReleasedByMenu=false;
  combatPointerLocked=locked;
  pointerX=undefined;
  document.body?.classList.toggle('combat-pointer-locked',locked);
  // Browsers can consume Escape to release Pointer Lock before sending a key event.
  if(released&&document.hasFocus()){
    if(!releasedByMenu)pointerRetryUntil=performance.now()+POINTER_ESCAPE_RECOVERY_MS;
    if(combatPointerActive())settings.open();
  }
});
canvas.addEventListener('pointerenter', event => { pointerX = event.clientX; });
let lockMouseAccum=0,lockMouseAt=0,lockSwitchAt=-Infinity;
// Locked mouse movement is relative and has no screen-edge limit.
document.addEventListener('mousemove', event => {
  if(xbox?.active)return;
  if(runGame?.run?.aftermath){
    if(event.target===canvas&&event.buttons===1&&!settings.opened&&!equipmentMenu.opened&&!document.querySelector('dialog[open]')){
      orbit.yaw=pointerYaw(orbit.yaw,event.movementX*settings.values.sensitivity*(settings.values.invert?-1:1));
      updateCamera();
    }
    return;
  }
  if(!combatPointerActive()||battle.earthRoll||battle.earthExit)return;
  const locked=document.pointerLockElement===canvas;
  if(!locked&&event.target!==canvas)return;
  const delta=locked?event.movementX:(pointerX===undefined?0:event.clientX-pointerX);
  pointerX=event.clientX;
  if(delta||event.movementY)exitActiveLaugh();
  if(targetLock.target){
    const now=performance.now();
    if(now-lockMouseAt>180||Math.sign(delta)!==Math.sign(lockMouseAccum))lockMouseAccum=0;
    lockMouseAt=now;
    if(!settings.values.manualLock&&now-lockSwitchAt>=300){
      lockMouseAccum+=delta;
      if(Math.abs(lockMouseAccum)>=40){
        const next=targetLock.switchDirection(Math.sign(lockMouseAccum),battle.enemies,player.position,orbit);
        if(next)battle.focusEnemy(next);
        lockMouseAccum=0;lockSwitchAt=now;
      }
    }
  }else{lockMouseAccum=0;}
  if(!targetLock.target)orbit.yaw=pointerYaw(orbit.yaw,delta*settings.values.sensitivity*(settings.values.invert?-1:1));
  updateCamera();
});for (const event of ['pointerleave', 'pointercancel']) {
  canvas.addEventListener(event, () => { pointerX = undefined; });
}
function resize(values) {
  const resolution=values?.resolution??settings?.values.resolution??'native';
  let ratio=Math.min(window.devicePixelRatio||1,2);
  if(resolution!=='native'){const [width,height]=resolution.split('x').map(Number);ratio=Math.min(width/window.innerWidth,height/window.innerHeight);}
  if(window.couch)ratio=Math.min(ratio,1,Math.sqrt(470000/(innerWidth*innerHeight)));
  renderer.setPixelRatio(ratio*arenaPixels.scale);
  renderer.setSize(window.innerWidth,window.innerHeight,false);
  camera.aspect = window.innerWidth / window.innerHeight;
  if(window.couch)camera.fov=48+Math.max(0,Math.min(12,(1.4-camera.aspect)*17));
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function updateControlState(now = performance.now()/1000) {
  if(blockReleaseUntil!==null&&now>=blockReleaseUntil-1e-9)endBlock(blockReleaseUntil);
  if(blockButtonHeld&&blockHeldAt===null&&blockQueuedAt!==null&&now>=blockNextEligibleAt-1e-9)beginBlock(now);
  activeGesture=reconcileGesture(characterState,activeGesture,now);
  combo.expire(now);
}
function beginBlock(now=performance.now()/1000) {
  if(blockHeldAt!==null||!blockButtonHeld)return;
  const repeat=blockQueuedAt!==null&&blockQueuedAt-blockLastReleaseAt<=BLOCK.repeatPenaltyWindow+1e-9&&!blockLastAttemptPerfect;
  blockPerfectScale=repeat?BLOCK.repeatPerfectScale:1;
  blockAttemptPerfect=false;
  blockReleaseUntil=null;
  blockHeldAt=now;
  triggerGesture(gestures.find(spec=>spec.name==='Block'));
}
function endBlock(now=performance.now()/1000) {
  if(blockHeldAt!==null&&activeGesture?.name==='Block')lastGuardWindow={start:blockHeldAt,end:now,scale:blockPerfectScale,heading};
  blockReleaseUntil=null;
  blockHeldAt=null;
  blockNextEligibleAt=blockAttemptPerfect?now:Math.max(blockNextEligibleAt,now+BLOCK.reblockVulnerability);
  if(commandBuffer.pending?.name==='Block')commandBuffer.clear();
  if(readyCommand?.name==='Block')readyCommand=undefined;
  if(activeGesture?.name==='Block')finishCommand('Block',now);
}
function cancelBlockRelease() {
  if(blockReleaseUntil!==null&&performance.now()/1000>=blockMinimumUntil()-1e-9)endBlock();
}
function blockMinimumUntil(){return blockHeldAt===null?-Infinity:blockHeldAt+GUARD_TIERS[0].maxFrames*blockPerfectScale/COMBAT_FPS;}
function releaseBlock({immediate=false}={}) {
  if(blockHeldAt===null)return;
  updateControlState();
  // A guard released before landing must never fire later from the input queue.
  if(commandBuffer.pending?.name==='Block')commandBuffer.clear();
  if(readyCommand?.name==='Block')readyCommand=undefined;
  if(blockReleaseUntil!==null)return;
  blockLastReleaseAt=performance.now()/1000;
  blockLastAttemptPerfect=blockAttemptPerfect;
  const otherInput=[...movementKeys].some(code=>keys.has(code))||commandBuffer.has('Block');
  const now=performance.now()/1000;
  if(immediate||activeGesture?.name!=='Block')endBlock();
  else blockReleaseUntil=Math.max(blockMinimumUntil(),otherInput?now:now+BLOCK.releaseGrace);
}
function finishCommand(name, now = performance.now()/1000) {
  if(!characterState.finish(name,now)) return;
  if(isAttack(name)&&battle.isRaging())characterState.until=now+(characterState.until-now)*RAGE_STATS.attackInterval;
  activeGesture = undefined;
  velocity = 0;
  // Read the buffer at completion, then dispatch after mixer.update returns.
  // This also permits replaying the same dodge without resetting it mid-update.
  readyCommand = commandBuffer.take(name);
  if (readyCommand) return;
  if(name==='RunAttack'&&isGait(currentAction?.getClip().name??''))return;
  switchAction('Idle');
}

function switchAction(name, oneShot = false) {
  const next = actions[name];
  if (!next) return;
  if(!isAttack(name))battle.cancelAttack();
  // Automatic blink is an overlay. Only idle / walking movement preserves a combo.
  if(!isAttack(name)&&!['Idle','Walk','WalkBack','PivotLeft','PivotRight','TurnLeft','TurnRight'].includes(name)) {
    combo.reset();
  }
  if (next === currentAction) return;
  const from=currentAction?.getClip().name;
  const phase=gaitTransitionPhase(currentAction,name);
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
  // The first half of Block reaches the fully raised pose; compress it to 0.1s.
  if(name==='Block')next.setEffectiveTimeScale(next.getClip().duration*BLOCK.raiseClipFraction/BLOCK.raiseDuration);
  if (phase!==null) next.time=phase*next.getClip().duration;
  next.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
  next.clampWhenFinished = oneShot;
  next.play();
  bodyBlend.to(next,transitionDuration(from,name));
  currentAction = next;
}
function restoreStanding({clearKeys=false,preserveCounter=false}={}) {
  if (!loaded) return;
  if(battle.counterCharge)battle.cancelCounterCharge();
  throwGrip?.prepare();
  battle.cancelBackThrow();
  battle.cancelAbsorption();playerEffects.resetStance();
  blockHeldAt = null;
  blockReleaseUntil = null;
  blockButtonHeld=false;blockQueuedAt=null;blockNextEligibleAt=-Infinity;
  blockLastReleaseAt=-Infinity;blockLastAttemptPerfect=true;blockAttemptPerfect=false;blockPerfectScale=1;
  lastGuardWindow=undefined;
  if(!preserveCounter)battle.clearCounter();
  playerKnockback = undefined;
  activeGesture = undefined;
  activeJump = undefined;
  activeDodge = undefined;
  activeAirAttack = undefined;
  battle.earthExit=null;
  modelPivot.visible=true;
  if(clearKeys){impactFeedback.reset();guardImpactFeedback.reset();}
  impactRingView.clear();
  pivot = undefined;
  turnTarget = null;
  modelPivot.rotation.y = 0;
  modelPivot.position.y = 0;
  combo.reset();
  characterState.reset();
  commandBuffer.clear();
  readyCommand = undefined;
  if(clearKeys){keys.clear();attackInputsHeld.clear();}
  shiftTap.reset();
  velocity = 0;
  actions.Blink?.stop();
  Object.values(faceActions).forEach(action => action.stop());
  switchAction('Idle');
}
function startJump() {
  if (activeJump || activeDodge || (activeGesture && !activeGesture.persistent)) return;
  const name = jumpForMovement(currentMovement(), velocity);
  if (!actions[name]) return;
  pivot = undefined;
  activeGesture = undefined;
  combo.reset();
  commandBuffer.clear();
  characterState.reset();
  gameAudio.playerSound('jump',.39);
  activeJump = { name, action: actions[name],elapsed:0,height:0 };
  if(currentAction===actions[name])currentAction=undefined;
  switchAction(name, true);
  activeJump.action.paused=true;
}
function startEnergyAbsorption() {
  battle.expireCounter();
  if(!battle.player.counterReady||battle.player.health<=0||battle.breakLaugh||battle.backThrow)return;
  const owner=activeJump?.name??activeGesture?.name;
  if(owner&&(activeJump||activeDodge||activeAirAttack||activeGesture.name!=='Block'||performance.now()/1000<blockMinimumUntil()-1e-9)){
    commandBuffer.push('Absorb',owner);return;
  }
  if(!battle.beginAbsorption())return;
  blockHeldAt=null;blockReleaseUntil=null;blockButtonHeld=false;blockQueuedAt=null;
  activeGesture=undefined;characterState.reset();combo.reset();commandBuffer.clear();readyCommand=undefined;
  switchAction('Idle');
}
function completeJump() {
  if(!activeJump)return;
  gameAudio.playerSound('land',.44);
  const name=activeJump.name;
  activeJump=undefined;
  modelPivot.position.y=0;
  readyCommand=commandBuffer.take(name);
}
function completeDodge(now=performance.now()/1000) {
  if(!activeDodge)return;
  const {name,duration,endHeading}=activeDodge;
  applyDodgeTravel(duration);
  heading=endHeading;
  player.rotation.y=heading;
  activeDodge=undefined;
  modelPivot.rotation.y=0;
  finishCommand(name,now);
}
function returnToOrigin() {
  if (!loaded) return;
  victoryScene.clear();
  document.getElementById('app').classList.remove('on-aftermath');
  arenaView.stonePlatform.userData.clearFaults();
  targetLock.clear();
  battle.reset();
  enterSurge(!!runGame?.run);
  playerEffects.clear();
  restoreStanding({clearKeys:true});
  const spawn=battle.enemyStats.playerSpawn??{x:0,z:0,heading:0};
  player.position.set(spawn.x,0,spawn.z);
  heading = spawn.heading??0;
  player.rotation.y = heading;
  mixer.stopAllAction();
  bodyBlend.reset();
  currentAction = undefined;
  switchAction('Idle');
  mixer.update(0);
}
function applyDodgeTravel(time) {
  if (!activeDodge) return;
  const { origin,direction,duration,facing,name,motionEnd,endHeading } = activeDodge;
  const sample = dodgeMotion[name]?.evaluate(time);
  const progress = sample ? Math.max(0,Math.min(1,(sample[0]*motionEnd.x+sample[2]*motionEnd.z)/motionEnd.lengthSq())) : dodgeProgress(time,duration);
  const distance = activeDodge.distance*progress;
  const travel=Math.max(0,distance-(activeDodge.lastTravel??0));activeDodge.lastTravel=distance;
  const desired={x:player.position.x+direction.x*travel,z:player.position.z+direction.z*travel};
  const result=moveActorMotion(player.position,desired,battle.movementObstacles);
  player.position.set(result.x,origin.y,result.z);
  modelPivot.rotation.y = dodgeVisualTurn(facing,heading,time,duration,endHeading);
}
function requestDodge(directionKeys = keys) {
  if (!loaded) return;
  updateControlState();
  const forward = camera.getWorldDirection(movementForward);
  const {direction} = planDodge(directionKeys,forward,heading,characterState.isFree,xbox?.move);
  triggerGesture(gestures.find(spec => spec.name === 'Dodge'),direction);
}
function startDodge(aim) {
  if (activeJump || activeDodge) return;
  battle.cancelAbsorption();
  updateControlState();
  const {heading:nextHeading,...spec} = planDirectionalDodge(aim,heading,characterState.isFree);
  const {direction} = spec;
  const action = actions[spec.name];
  if (!action) return;
  battle.stopElectricChain();
  pivot = undefined;
  heading = nextHeading;
  player.rotation.y = heading;
  combo.reset();
  actions.Blink?.stop();
  Object.values(faceActions).forEach(action => action.stop());
  const duration = action.getClip().duration;
  battle.extinguishByDodge(spec.name);
  const end = dodgeMotion[spec.name]?.evaluate(duration);
  activeDodge = {
    origin:player.position.clone(),
    ...spec, direction, action, duration,elapsed:0,
    endHeading:dodgeEndHeading(spec.name,direction,heading),
    motionEnd:end ? new THREE.Vector3(end[0],0,end[2]) : undefined,
  };
  velocity = 0;
  activeGesture = { name:spec.name,action };
  commandBuffer.clear();
  characterState.begin(spec.name);
  if (currentAction === action) currentAction = undefined;
  switchAction(spec.name,true);
  action.paused=true;
}
function applyAttackTravel(time) {
  if(activeGesture?.name==='RunAttack'&&time>=.5-1e-9)return;
  if (!combo.stage || !isAttack(activeGesture?.name ?? '')) return;
  const sample = attackMotion[activeGesture.name]?.evaluate(time);
  if (!sample) return;
  const dx=(sample[0]-attackTravel.x)*attackScale,dz=(sample[2]-attackTravel.z)*attackScale;
  const cosine=Math.cos(heading),sine=Math.sin(heading);
  const desired={x:player.position.x+cosine*dx+sine*dz,z:player.position.z-sine*dx+cosine*dz};
  const moved=moveActorMotion(player.position,desired,battle.movementObstacles,PLAYER_STATS.radius);
  player.position.x=moved.x;player.position.z=moved.z;
  attackTravel.set(sample[0],0,sample[2]);
}
function lockedTargetAim() {
  const target=targetLock.target;
  if(!target||target.health<=0)return null;
  const x=target.x-player.position.x,z=target.z-player.position.z,length=Math.hypot(x,z);
  return Number.isFinite(length)&&length>1e-6 ? {x:x/length,z:z/length} : null;
}
function playAttack(stage, name = `Attack${stage}`) {
  battle.clearCounter();
  pivot = undefined;
  // Resolve the live target at execution, including buffered and special attacks.
  const targetAim=lockedTargetAim();
  heading = targetAim ? Math.atan2(targetAim.x,targetAim.z) : attackHeading(heading,combo.aim,stage);
  player.rotation.y = heading;
  actions.Blink?.stop();
  Object.values(faceActions).forEach(action => action.stop());
  activeGesture = { name, action: actions[name] };
  battle.beginAttack(name);
  commandBuffer.clear();
  characterState.begin(name);
  attackTravel.set(0,0,0);
  velocity = 0;
  switchAction(name,true);
  activeGesture.action.paused=true;
}
function startAirAttack(aim) {
  aim=lockedTargetAim()??aim;
  const height=Math.max(0,activeJump?.height??(floorProbe()-player.position.y));
  const origin=player.position.clone(),distance=airDriftDistance(velocity);
  const direction=aim ? {...aim} : {x:Math.sin(heading),z:Math.cos(heading)};
  activeJump=undefined;
  combo.enter(1,aim);
  playAttack(1,'AirAttack');
  activeAirAttack={timeline:new AirSlam(height,battle.chargeTimeScale),elapsed:0,sample:null,origin,direction,distance};
  activeGesture.action.paused=true;
}
function completeAttack(now=performance.now()/1000) {
  if(!activeGesture || !isAttack(activeGesture.name)) return;
  const name=activeGesture.name;
  const gap=attackRecoveryGap(name)*battle.meleeIntervalScale;
  if(gap>0){
    activeGesture.gapStartedAt??=battle.time;
    if(battle.time-activeGesture.gapStartedAt<gap-1e-9)return;
  }
  applyAttackTravel(activeGesture.action.time);
  battle.resolveAttack(activeGesture.action.time,battlePose());
  if(activeAirAttack) {activeAirAttack=undefined;modelPivot.position.y=0;}
  if(name==='AirAttack') combo.reset();
  else combo.finish(now);
  const speed=velocity;finishCommand(name,now);if(name==='RunAttack'){characterState.reset();velocity=speed;}
}
function cancelHeldCounterCharge(){
  battle.cancelCounterCharge();
  battle.expireCounter();
  restoreStanding({preserveCounter:true});
}
function releaseCounterCharge(){
  if(!battle.releaseCounterCharge())return;
  restoreStanding({preserveCounter:true});
  combo.enter(4,screenInputDirection(keys,camera.getWorldDirection(movementForward),xbox?.move));
  playAttack(4,'CounterWave');
  activeGesture.action.time=PALM_RELEASE_CLIP_TIME;
  const sample=attackMotion.CounterWave?.evaluate(PALM_RELEASE_CLIP_TIME);
  if(sample)attackTravel.set(sample[0],0,sample[2]);
}
function triggerGesture(spec, capturedAim = undefined) {
  if (!loaded || battle.player.health<=0) return;
  if(spec.name==='Attack')battle.stopElectricChain();
  if(battle.electricChain&&!spec.overlay&&spec.name!=='Dodge')return;
  if(battle.breakLaugh||battle.backThrow)return;
  if(battle.drinking){if(!['Attack','Dodge'].includes(spec.name))return;battle.cancelPotion('self');restoreStanding({preserveCounter:true});}
  if(battle.counterCharge&&spec.name==='Attack')return;
  runAttackRecovery();
  if(spec.name==='Attack'&&battle.time<battle.runAttackLockUntil-1e-9)return;
  if(spec.name==='Attack'&&!battle.player.counterReady&&!activeJump&&!activeDodge&&!activeAirAttack&&tryStartBackThrow())return;
  if(!spec.overlay)battle.cancelAbsorption();
  if(!spec.overlay&&spec.name!=='Block')cancelBlockRelease();
  if(spec.name==='Block' && blockHeldAt===null)return;
  if(!spec.overlay&&spec.name!=='Block'&&activeGesture?.name==='Block'&&performance.now()/1000<blockMinimumUntil()-1e-9){
    commandBuffer.push(spec.name,'Block',capturedAim??screenInputDirection(keys,camera.getWorldDirection(movementForward),xbox?.move));return;
  }
  updateControlState();
  battle.expireCounter();
  const buffered = ['Attack','Block','Dodge','Jump'].includes(spec.name);
  const aim = capturedAim === undefined
    ? screenInputDirection(keys,camera.getWorldDirection(movementForward),xbox?.move) : capturedAim;
  if (spec.name === 'Dodge' && !aim) return requestDodge();
  if(spec.name==='Dodge'&&runAttackRecovery())return startDodge(aim);
  if (buffered && activeJump) {
    if(spec.name==='Attack'&&!battle.player.counterReady) startAirAttack(aim);
    else {
      commandBuffer.push(spec.name,activeJump.name,aim);
    }
    return;
  }
  if (spec.name === 'Block' && activeGesture?.name === 'Block') {
    return;
  }
  if(battle.counterCharge&&spec.name!=='Attack'&&!spec.overlay)cancelHeldCounterCharge();
  if(spec.name==='Attack'&&battle.player.counterReady&&!activeJump&&!activeDodge&&!activeAirAttack&&(!activeGesture||activeGesture.persistent||activeGesture.name==='Block')) {
    if(!battle.beginCounterCharge())return;
    gameAudio.playerSound('charge',.38);
    blockHeldAt=null;blockReleaseUntil=null;blockButtonHeld=false;blockQueuedAt=null;readyCommand=undefined;
    switchAction('CounterWave',true);currentAction.paused=true;currentAction.time=0;
    characterState.begin('Charge');activeGesture={name:'Charge',persistent:true,action:currentAction};
    if(!attackInputsHeld.size)releaseCounterCharge();
    return;
  }
  if(spec.name==='Dodge'&&canDodgeFromHit()){
    activeGesture.action.stop();activeGesture=undefined;playerKnockback=undefined;currentAction=undefined;
    commandBuffer.clear();readyCommand=undefined;
    return startDodge(aim);
  }
  const playing = activeGesture && (activeGesture.name==='Block' || !activeGesture.persistent || activeGesture.action.time < activeGesture.action.getClip().duration);
  if (buffered && playing && (spec.name!=='Block' || activeDodge || activeAirAttack || activeGesture.name==='Hit')) {
    commandBuffer.push(spec.name,activeGesture.name,aim);
    return;
  }
  if (spec.name === 'Dodge') return startDodge(aim);
  if (activeDodge && !spec.overlay) return;
  if (spec.name === 'Attack') {
    const movement=currentMovement();
    if(characterState.isFree&&movement.sprint)combo.reset();
    if(!combo.stage && !activeGesture && characterState.isFree && !pivot && movement.sprint && velocity>1.6) {
      combo.enter(2,aim);playAttack(2,'RunAttack');return;
    }
    const next = combo.press(performance.now()/1000,aim);
    if (next) playAttack(next);
    return;
  }
  if (!actions[spec.name]) return;
  if (activeAirAttack && !spec.overlay) return;
  if (spec.name === 'Jump') return startJump();
  if (activeJump && !spec.overlay) return;
  if (spec.overlay) {
    // Blink contains facial weights only, so walking keeps playing underneath.
    if (activeGesture?.name === 'Laugh') return;
    const blink = actions[spec.name];
    blink.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(THREE.LoopOnce, 1);
    blink.clampWhenFinished = false;
    blink.play();
    blinkCountdown = nextBlinkDelay(blinkRandom);
    return;
  }
  pivot = undefined;
  if(spec.name==='Block') {
    if(isAttack(activeGesture?.name ?? '')) {
      applyAttackTravel(activeGesture.action.time);
      battle.resolveAttack(activeGesture.action.time,battlePose());
    }
  }
  combo.reset();
  commandBuffer.clear();
  actions.Blink?.stop();
  Object.values(faceActions).forEach(action => action.stop());
  if (faceActions[spec.name]) {
    const face = faceActions[spec.name];
    face.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(THREE.LoopOnce, 1);
    face.clampWhenFinished = false;
    face.play();
  }
  if (activeGesture?.name === spec.name && spec.persistent) return finishCommand(spec.name);
  if (spec.name === 'Block') {
    const target=targetLock.target;
    if(target?.health>0)heading=Math.atan2(target.x-player.position.x,target.z-player.position.z);
    else if (aim) heading = Math.atan2(aim.x,aim.z);
    player.rotation.y = heading;
  }
  if (currentAction === actions[spec.name]) currentAction = undefined;
  activeGesture = { ...spec, action: actions[spec.name] };
  characterState.begin(spec.name);
  velocity = 0;
  switchAction(spec.name, true);
}
function canWalkForSprint(){return characterState.isFree&&!activeGesture&&!activeJump&&!activeDodge;}
function tryStartBackThrow(){
  const pose=battlePose();
  if(!actions.BackThrow)return false;
  return battle.beginBackThrow(pose,()=>{
    if(activeJump||activeDodge||activeAirAttack||battle.earthRoll||battle.drinking)return false;
    restoreStanding({preserveCounter:true});
    activeGesture={name:'BackThrow',action:actions.BackThrow};characterState.begin('BackThrow');
    currentAction=undefined;switchAction('BackThrow',true);actions.BackThrow.paused=true;
  });
}
function applyBackThrowPose(sample){
  throwGrip?.prepare();
  const pose=sample.hero;heading=pose.heading;player.rotation.y=heading;player.position.set(pose.x,0,pose.z);
  actions.BackThrow.time=pose.time;modelPivot.position.y=0;mixer.update(0);player.updateMatrixWorld(true);
  // Publish the same world-space lift to the rendered model and to the grip IK.
  modelPivot.position.y=pose.height-(floorProbe()-player.position.y);
  player.updateMatrixWorld(true);throwGrip?.apply(battle.backThrow);
}
function currentMovement(now=performance.now()){
  const input=movementInput(keys,camera.getWorldDirection(movementForward),xbox?.move);
  const timing=shiftTap.sprintTiming(now,keys,canWalkForSprint()&&!battle.drinking);
  input.sprintRamp=timing?.ramp;
  input.sprint=activeJump ? input.sprint&&activeJump.name==='JumpRun' : timing?.sprint??false;
  return input;
}
function runAttackRecovery(){const recovering=activeGesture?.name==='RunAttack'&&(activeGesture.recoveryStartedAt!==undefined||activeGesture.action.time>=.5-1e-9);if(recovering&&activeGesture.recoveryStartedAt===undefined){activeGesture.recoveryStartedAt=battle.time;activeGesture.recoveryDuration=.5*battle.meleeIntervalScale;battle.runAttackLockUntil=battle.time+activeGesture.recoveryDuration;}return recovering;}
function updateLocomotion(input,dt) {
  if(battle.electricChain){
    if(input.sprint)battle.stopElectricChain();
    else input.sprintRamp=null;
  }
  const movementUnlocked=characterState.isFree||Boolean(battle.drinking)||runAttackRecovery();
  if(characterState.isFree&&!activeJump&&input.sprint)combo.reset();
  const targetAim=movementUnlocked&&!activeJump&&!input.sprint ? lockedTargetAim() : null;
  const facingHeading=targetAim ? Math.atan2(targetAim.x,targetAim.z) : null;
  const step = advanceMovement({ heading, velocity, pivot, turnTarget }, input, dt, !movementUnlocked, {airborne:Boolean(activeJump),facingHeading});
  pivot = step.pivot;
  turnTarget = step.turnTarget;
  heading = step.heading;
  velocity = step.velocity;
  const stonePlatform=arenaView.stonePlatform;
  const wading=!activeJump&&stonePlatform.visible&&
    stonePlatform.userData.hasWaterAt(player.position.x,player.position.z,battle.enemyTime);
  const wet=!activeJump&&!activeDodge&&!activeAirAttack&&!battle.earthRoll&&battle.surge?.water.wet(player.position,battle.surge.clock);
  const surge=battle.surge;
  if(surge)surge.wading=wet?Math.min(1,(surge.wading??0)+dt/.2):0;
  const moveScale=wet?1-.2*surge.wading:wading?MOVEMENT.waterSpeedScale:battle.mirrorMoveScale;
  const obstacle=victoryScene.obstacle;
  const obstacles=obstacle?[...battle.movementObstacles,obstacle]:battle.movementObstacles;
  const travel=moveActorMotion(player.position,{x:player.position.x+step.dx*moveScale,z:player.position.z+step.dz*moveScale},obstacles,PLAYER_STATS.radius);
  if(!activeJump&&!activeDodge&&dt>0){
    const speed=Math.hypot(travel.x-player.position.x,travel.z-player.position.z)/dt;
    gameAudio.walk(speed,dt,wading||wet);
  }
  player.position.x=travel.x;player.position.z=travel.z;
  const updatedAim=targetAim ? lockedTargetAim() : null;
  if(updatedAim)heading=Math.atan2(updatedAim.x,updatedAim.z);
  player.rotation.y = heading;
  if ((!activeGesture||battle.drinking||runAttackRecovery()) && !activeJump) {
    if (pivot) {
      switchAction(pivot.name,true);
      // Sample explicitly so the planted steps and the world turn stay in sync.
      currentAction.paused = true;
      currentAction.time = pivot.elapsed/pivot.duration*currentAction.getClip().duration;
    } else {
      const name=locomotionName(input,velocity,currentAction?.getClip().name,!movementUnlocked);
      const changed=currentAction!==actions[name];
      switchAction(name);
      if (isGait(name)) {
        const rate=locomotionRate(name,velocity)*Math.min(1.36,moveScale);
        const previous=currentAction.getEffectiveTimeScale();
        currentAction.setEffectiveTimeScale(changed ? rate : rate+(previous-rate)*Math.exp(-ANIMATION.rateResponse*dt));
      }
    }
  }
}
function planVictoryGates(count,start){
 const clearance=victoryScene.portalClearance;
 let best;
 for(let i=0;i<48;i++){
  const heading=start+i*Math.PI/24,positions=[];
  let score=0;
  for(let k=0;k<count;k++){
   const a=heading-(k-(count-1)/2)*.63;
   const dx=Math.sin(a),dz=Math.cos(a),r=arenaBoundary(dx,dz)-clearance;
   const x=dx*r,z=dz*r;
   const free=Math.min(...battle.sceneryColliders.map(body=>Math.hypot(body.x-x,body.z-z)-body.radius));
   score+=Math.min(0,free-clearance)*10+(coop?.active?0:Math.min(0,Math.hypot(x-player.position.x,z-player.position.z)-clearance-orbit.distance));
   positions.push({x,z,yaw:a+Math.PI});
  }
  if(!best||score>best.score)best={heading,radius:arenaBoundary(Math.sin(heading),Math.cos(heading))-clearance,score,positions};
  if(score===0)break;
 }
 return best;
}
function faceVictoryTarget(){
  const target=victoryScene.focusPosition;
  pivot=turnTarget=null;
  heading=Math.atan2(target.x-player.position.x,target.z-player.position.z);
  player.rotation.y=orbit.yaw=heading;
  combatCamera.reset();
  updateCamera();
}
function updateCamera(dt=0) {
  if(settings.values.manualLock){
    targetLock.checkHold(performance.now());
    const next=targetLock.followDeath(battle.enemies,player.position);
    if(next)battle.focusEnemy(next);
  }
  targetLock.update(orbit,player.position,dt,{playerAlive:battle.player.health>0,fov:camera.fov,aspect:camera.aspect});
  lockRing.visible=Boolean(targetLock.target)&&!battle.surge?.scene&&settings.values.ui!=='none';
  if(targetLock.target)lockRing.position.set(targetLock.target.x,.025,targetLock.target.z);
  const focusEnemy=targetLock.target??(inPractice?battle.enemies.filter(e=>e.health>0).reduce((best,e)=>Math.hypot(e.x-player.position.x,e.z-player.position.z)<Math.hypot((best?.x??Infinity)-player.position.x,(best?.z??Infinity)-player.position.z)?e:best,null):null);
  const cameraPose=worldCameraPose(arenaView.court.root.visible?{...orbit,pitch:orbit.pitch*.62}:orbit,player.position);

  if(victoryScene.showingExit)cameraPose.target.y+=.15*orbit.distance;
  const {position,target} = combatCamera.update(cameraPose,orbit,player.position,focusEnemy,dt);
  if(focusEnemy?.field){
    const broken=focusEnemy.field.brokenAt;
    const age=focusEnemy.elapsed-broken;
    // Ease the camera back before the plunge so the fall reads against the arena.
    const blend=broken==null?THREE.MathUtils.smoothstep(focusEnemy.height,0,5.8):
      1-THREE.MathUtils.smoothstep(age,breakTiming.shock+.12,breakTiming.land);
    const x=player.position.x*.49,z=player.position.z*.49;
    const distance=13+Math.hypot(x,z)*.43;
    position.x+=(x-Math.sin(orbit.yaw)*distance-position.x)*blend;
    position.z+=(z-Math.cos(orbit.yaw)*distance-position.z)*blend;
    position.y+=(16+Math.hypot(x,z)*.86-position.y)*blend;
    target.x+=(x-target.x)*blend;target.z+=(z-target.z)*blend;
    const lift=broken==null?0:THREE.MathUtils.smoothstep(age,0,.23)*(1-THREE.MathUtils.smoothstep(age,breakTiming.drop-.1,breakTiming.land));
    target.y+=(2.25+lift*1.8-target.y)*blend;
    if(broken!=null)target.y+=1.8*(1-blend)*focusEnemy.height/5.8;
  }
  if(inPractice&&battle.surge?.scene)stageCamera(battle.surge,position,target,camera.aspect);
  const shake=settings.values.shake?impactFeedback.sample():{x:0,y:0,z:0,pitch:0,roll:0};
  camera.position.set(position.x+shake.x,position.y+shake.y,position.z+shake.z);
  camera.lookAt(target.x+shake.x,target.y+shake.y,target.z+shake.z);
  camera.rotateX(shake.pitch);
  camera.rotateZ(shake.roll);
  camera.updateMatrixWorld(true);
  lockArrow.visible=Boolean(targetLock.target)&&settings.values.ui!=='none';
  if(targetLock.target){lockArrow.position.set(targetLock.target.x,(targetLock.target.uiHeight??1.76)+(targetLock.target.field?targetLock.target.height:0)+(targetLock.target.state==='dazed'?.89:.64),targetLock.target.z);}
}
function battlePose() {
  return {x:player.position.x,z:player.position.z,heading,
    lockedTarget:targetLock.target,
    rolling:Boolean(battle.earthRoll),
    impactTime:battleFrameTime,
    height:activeAirAttack?.sample?.height??activeJump?.height??battle.earthExit?.height??0,
    landed:Boolean(activeAirAttack?.sample?.landed),
    guarding:activeGesture?.name==='Block'&&blockHeldAt!==null,
    guardElapsed:blockHeldAt===null?Infinity:Math.max(0,performance.now()/1000-blockHeldAt),
    guardPerfectScale:blockPerfectScale,
    guardToken:blockHeldAt,
    previousGuard:lastGuardWindow?{elapsed:performance.now()/1000-lastGuardWindow.start,endedAgo:performance.now()/1000-lastGuardWindow.end,scale:lastGuardWindow.scale,heading:lastGuardWindow.heading,token:lastGuardWindow.start}:null,
    invulnerable:Boolean(activeDodge&&dodgeInvulnerable(activeDodge.name,activeDodge.elapsed)),
    dodgeName:activeDodge?.name,dodgeElapsed:activeDodge?.elapsed,
  };
}
function canStartPlayerUltimate(){
  if(!battle.canUseUltimate||battle.earthRoll||battle.earthExit)return false;
  const earth=battle.loadout.ultimate==='earth';
  if(earth&&(activeJump||activeDodge||activeAirAttack||activeGesture?.name==='Hit'||battle.drinking))return false;
  if(battle.loadout.ultimate==='electric'&&!battle.electricChain&&
    (!characterState.isFree||activeGesture||activeJump||activeDodge||battle.drinking||
     currentAction===actions.Run||currentMovement().sprint))return false;
  return true;
}
function startPlayerUltimate(){
  if(!canStartPlayerUltimate())return;
  if(!battle.beginUltimate(battlePose(),targetLock.target))return;
  if(battle.loadout.ultimate==='earth'){
    restoreStanding({preserveCounter:true});
    for(const code of keys)if(!directionKeys.has(code))keys.delete(code);
    modelPivot.visible=false;
  }
}
function arenaBoundary(x,z){
  if(battle.mode==='scythemoth')return BOSS_ARENA_RADIUS*1.4;
  return battle.mode==='samurai'?arenaView.reedField.boundaryRadius(Math.atan2(z,x)):BOSS_ARENA_RADIUS;
}
function updateEarthControl(dt,input){
  const ball=battle.earthRoll;
  if(ball){
    const boundary=battle.encounter.kind==='training'?undefined:arenaBoundary;
    battle.moveEarthRoll(player.position,input.direction,dt,boundary,(dx,dz)=>playerEffects.rollEarth(dx,dz,ball.stats.radius));
    return;
  }
  const exit=battle.earthExit;
  if(!exit)return;
  const {stats}=exit;
  exit.elapsed+=dt;
  const phase=Math.min(1,exit.elapsed/stats.exitDuration);
  const pose=actions.DodgeBackflip;
  pose.time=phase*pose.getClip().duration;
  mixer.update(0);
  exit.height=stats.exitHeight*Math.sin(Math.PI*phase);
  modelPivot.position.y+=exit.height-(floorProbe()-player.position.y);
  player.updateMatrixWorld(true);
  if(phase>=1)restoreStanding({preserveCounter:true});
}
function canDodgeFromHit(){return activeGesture?.name==='Hit'&&battle.time>=activeGesture.dodgeAt-1e-9;}
function receiveBattleHit(event) {
  if(battle.breakLaugh||event.armored||(event.impactLevel===0&&event.type!=='guardBroken'))return;
  restoreStanding({preserveCounter:true});
  const hitName=event.impactLevel>=3?'HitLaunch':event.impactLevel===2?'HitSit':'HitRecoil';
  const hitAction=actions[hitName]??actions.Hit;
  activeGesture={name:'Hit',action:hitAction,dodgeAt:battle.time+(event.dodgeAfter??(event.impactLevel===2?1:event.impactLevel>=3?3:Infinity))};
  characterState.begin('Hit');
  currentAction=undefined;
  switchAction(actions[hitName]?hitName:'Hit',true);
  hitAction.setEffectiveTimeScale(hitAction.getClip().duration/event.stun);
  playerKnockback=new THREE.Vector3(Math.sin(event.heading),0,Math.cos(event.heading)).multiplyScalar(event.knockback*12);
}
function updateBattle(dt) {
  if(battle.coop?.finished)return [];
  if(runGame?.run?.aftermath){
    battle.time+=dt;battle.enemyTime+=dt;
    for(const enemy of battle.enemies)enemy.elapsed+=dt;
    const position=player.position,radius=Math.hypot(position.x,position.z);
    const limit=arenaBoundary(position.x,position.z)-.6;
    if(radius>limit){position.x*=limit/radius;position.z*=limit/radius;}
    return [];
  }
  if(!battle.backThrow&&battle.enemy.health<=0){const next=targetLock.target?.health>0?targetLock.target:battle.nearestEnemy(player.position);if(next)battle.focusEnemy(next);}
  if(playerKnockback) {
    const decay=Math.exp(-12*dt);
    const knocked=moveActorMotion(player.position,{x:player.position.x+playerKnockback.x*(1-decay)/12,z:player.position.z+playerKnockback.z*(1-decay)/12},battle.movementObstacles,PLAYER_STATS.radius);
    player.position.x=knocked.x;player.position.z=knocked.z;playerKnockback.multiplyScalar(decay);
    if(playerKnockback.lengthSq()<.0001)playerKnockback=undefined;
  }
  const pose=battlePose();
  const pairedThrow=battle.backThrow;
  battle.update(dt,pose);
  if(pairedThrow)applyBackThrowPose(pairedThrow.sample);
  if(battle.encounter.kind!=='training'){
    for(const actor of [...battle.enemies,player.position]){
      if(actor===player.position&&pose.rolling)continue;
      const radius=Math.hypot(actor.x,actor.z);
      const boundary=arenaBoundary(actor.x,actor.z);
      const limit=boundary-.6;
      if(radius>limit){actor.x*=limit/radius;actor.z*=limit/radius;}
    }
  }
  if(arenaView.stonePlatform.visible&&battle.enemy.alive)arenaView.stonePlatform.userData.checkSurges(battle,pose);
  const events=battle.takeEvents();
  battle.coop?.step(events);
  gameAudio.combat(events);
  for(const event of events) {
    if(arenaView.stonePlatform.visible&&(event.type==='terrainFissure'||event.type==='stoneUpheaval'))arenaView.stonePlatform.userData.surge(event);
    if(event.type==='stoneUpheaval'&&arenaView.stonePlatform.visible)arenaView.stonePlatform.userData.upheaval.trigger(event);
    if(event.type==='terrainFissure'&&arenaView.stonePlatform.visible)arenaView.stonePlatform.userData.openFault(event);
    if((event.type==='mantisCrash'||event.type==='elementalUltimateStarted'&&event.id==='metal')&&settings.values.shake)impactFeedback.trigger();
    if(event.type==='earthRollEnded'&&battle.earthExit){
      const {vx,vz}=battle.earthExit;
      if(Math.hypot(vx,vz)>.05){heading=Math.atan2(vx,vz);player.rotation.y=heading;}
      switchAction('DodgeBackflip',true);
      actions.DodgeBackflip.paused=true;
      modelPivot.visible=true;
    }
    if(event.type==='breakLaughStarted')playLaughPose();
    if(event.type==='breakLaughEnded'&&activeGesture?.forced)restoreStanding({preserveCounter:true});
    if(event.type==='blocked')xbox?.vibrate(event.grade==='perfect'?.65:.28,85);
    if(event.type==='playerHit')xbox?.vibrate(.7,125);
    if(event.type==='enemyHit')xbox?.vibrate(.19,45);
    if(event.type==='blocked'&&event.impactLevel!=null&&battle.player.health>0){
      const level=Math.max(0,Math.min(3,Math.floor(event.impactLevel)));
      const perfect=event.grade==='perfect';
      const bodyWidth=PLAYER_STATS.radius*2;
      const distance=[0,.14,.5,1.2][level]*bodyWidth*(perfect?.5:1);
      if(distance){
        playerKnockback??=new THREE.Vector3();
        playerKnockback.x+=Math.sin(event.heading)*distance*12;
        playerKnockback.z+=Math.cos(event.heading)*distance*12;
      }
      if(settings.values.shake){
        const kickDegrees=perfect?[1.5,3.5,5,6.5]:[1,2.5,4.5,7];
        guardImpactFeedback.trigger(0,perfect?.24:.30,THREE.MathUtils.degToRad(kickDegrees[level]));
      }
    }
    if(event.type==='blocked'&&event.grade==='perfect') {
      blockNextEligibleAt=-Infinity;
      if(event.guardToken==null||event.guardToken===blockHeldAt){
        blockAttemptPerfect=true;if(blockReleaseUntil!==null)blockLastAttemptPerfect=true;
      }else if(event.guardToken===lastGuardWindow?.start)blockLastAttemptPerfect=true;
    }
    if(event.type==='backThrowCompleted')restoreStanding({preserveCounter:true});
    if(event.type==='enemyHit'&&event.label==='过肩背摔 · 坐砸'){
      impactFeedback.trigger();impactRingView.trigger(event.x,event.z);
    }
    if(event.type==='potionStarted'){restoreStanding({preserveCounter:true});characterState.begin('Drink');activeGesture={name:'Drink',persistent:true,action:actions.Idle};}
    if(event.type==='potionUsed'||event.type==='potionInterrupted'){if(activeGesture?.name==='Drink')restoreStanding({preserveCounter:true});}
    if((event.type==='playerHit'||event.type==='guardBroken')&&activeGesture?.name==='Charge')restoreStanding({preserveCounter:true});
    if(event.type==='playerHit'||event.type==='guardBroken')receiveBattleHit(event);
    if(event.type==='playerDefeated') {
      restoreStanding({clearKeys:true});
      characterState.begin('Defeated');activeGesture={name:'Defeated',persistent:true,action:actions.Crouch};
      switchAction('Crouch',true);
    }
    if(event.type==='playerRespawned') {
      enterSurge(!!runGame?.run);
      arenaView.stonePlatform.userData.clearFaults();
      restoreStanding({clearKeys:true});const spawn=battle.enemyStats.playerSpawn??{x:0,z:0,heading:0};player.position.set(spawn.x,0,spawn.z);heading=spawn.heading??0;player.rotation.y=heading;
    }
  }
  // Standalone arena victories have no expedition aftermath to retire active skills.
  if(!runGame?.run&&battle.encounter.kind!=='training'&&battle.player.health>0&&
     events.some(e=>e.type==='enemyDefeated')&&battle.allDefeated){
    const rolling=battle.earthRoll||battle.earthExit;
    battle.clearUltimates();
    if(rolling)restoreStanding({preserveCounter:true});
  }
  if(battle.breakLaugh&&activeGesture?.forced){
    const phase=(battle.time-battle.breakLaugh.start)/battle.breakLaugh.duration;
    const progress=battle.breakLaugh.active?phase%1:Math.min(1,phase);
    actions.Laugh.time=actions.Laugh.getClip().duration*progress;
    if(faceActions.Laugh)faceActions.Laugh.time=faceActions.Laugh.getClip().duration*progress;
    mixer.update(0);
  }
  const correction=battle.separation({x:player.position.x,z:player.position.z,height:pose.height,rolling:pose.rolling});
  player.position.x+=correction.x;player.position.z+=correction.z;
  battleHUD.update(battle,events,targetLock.target===battle.enemy&&battle.enemy.health>0);
  battleHUD.updateShortcuts(battle,xbox.bindings(settings.values.bindings),canStartPlayerUltimate());
  return events;
}
async function loadPlayer() {
  let stopProgress;
  try {
    showStartupProgress(0,'正在加载资源…');
    const complete=new Set();
    let last=0,lastTime=0;
    const refresh=(models,force=false)=>{
      const now=performance.now();
      if(!force&&now-lastTime<110)return;
      lastTime=now;
      let frog=0,enemies=0,environment=0,bytes=0,enemyCount=0;
      for(const [url,item] of models){
        const f=item.done?1:item.total?Math.min(.97,item.loaded/item.total):0;
        bytes+=item.loaded;
        if(url.includes('/enemies/')){enemies+=f;if(item.done)enemyCount++;}
        else if(url.includes('/characters/'))frog=f;
        else environment+=f;
      }
      const progress=2+(complete.has('frog')?5:4*frog)+(complete.has('enemies')?16:16*enemies/ENEMY_MODEL_IDS.length)
        +(complete.has('scene')?7:Math.min(6,environment*.75));
      last=Math.max(last,Math.min(29,progress));
      const group=complete.has('enemies')?(complete.has('scene')?'角色动画':'场景贴图'):'敌人 '+enemyCount+' / '+ENEMY_MODEL_IDS.length;
      showStartupProgress(last,bytes?'已读取模型 '+(bytes/1048576).toFixed(1)+' MB · '+group:'正在下载角色和场景资源…');
    };
    let transfers;
    stopProgress=watchModelLoading(items=>{transfers=items;refresh(items,last===0);});
    const trackResource=async (name,task)=>{
      const result=await task;
      complete.add(name);
      if(stopProgress)refresh(transfers,true);
      return result;
    };
    const [asset] = await Promise.all([
      trackResource('frog',loadAnimatedModel('/models/characters/frog.glb?v=welded-lip-2',FROG_HIT_ANIMATION_URL)),
      trackResource('enemies',loadEnemyModels()),
      trackResource('scene',Promise.all([arenaView.ready,victoryScene.ready,arenaView.boiler.ready])),
    ]);
    stopProgress();stopProgress=null;
    if(profile)window.naiwaProfile.bakedHitClips=asset.bakedHitClips;
    showStartupProgress(30,'正在准备角色和动画…');
    await yieldStartup();
    const cpuBudget=createLoadingBudget();
    if (!['Walk', 'Idle', 'Run', 'PivotLeft','PivotRight','Jump', 'JumpWalk', 'JumpRun',...DODGE_NAMES,'Attack1','Attack2','Attack3','Attack4','RunAttack','AirAttack'].every(name => asset.actions[name])) throw new Error('模型缺少基础动画');
    mixer = asset.mixer;
    actions = asset.actions;
    faceActions = asset.faceActions;
    attackMotion = asset.attackMotion;
    attackMotion.CounterWave=attackMotion.Attack4;
    dodgeMotion = asset.dodgeMotion;
    switchAction('Idle');
    mixer.update(0);
    asset.model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(asset.model, true);
    const scale = CHARACTER_HEIGHT / (bounds.max.y - bounds.min.y);
    attackScale = scale;
    const center = bounds.getCenter(new THREE.Vector3());
    asset.model.scale.setScalar(scale);
    asset.model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    // Blender's front (-Y) exports to +Z. W must follow the model's face.
    modelPivot.add(asset.model);
    player.updateMatrixWorld(true);
    floorProbe=createFloorProbe(asset.model,{fullBody:true});
    rightHand=modelPivot.getObjectByName('handR');
    throwGrip=createThrowGrip(asset.model,player);
    journey=createJourneyStage(document.getElementById('app'),asset);
    await journey.ready;
    if(coop)companion=createCompanion(scene,asset,bounds);
    professionAppearance=createProfessionAppearance(asset.model,bounds);
    playerEffects.bind({
      model:asset.model,pivot:modelPivot,actions,rightHand,
      clips:asset.animations??Object.values(actions).map(action=>action.getClip()),
    });
    // Rage eyes replace the baked head material. Apply face changes to the final materials.
    const applyFace=createFaceEditor(asset.model);
    const animationActions=[...new Set([...Object.values(actions),...Object.values(faceActions)])];
    for(let i=0;i<animationActions.length;i++){
      mixer.stopAllAction();
      const action=animationActions[i];
      action.reset().play();
      action.time=action.getClip().duration*.45;
      mixer.update(0);
      showStartupProgress(31+8*(i+1)/animationActions.length,'正在准备角色和动画…');
      await cpuBudget.checkpoint();
    }
    mixer.stopAllAction();bodyBlend.reset();currentAction=undefined;switchAction('Idle');mixer.update(0);
    let encountersReady=0;
    for(const encounter of ENCOUNTERS.values()){
      battle.reset(encounter.id);for(let i=0;i<battle.enemies.length;i++){const view=enemyViews[i]??(enemyViews[i]=createEnemyView(scene));view.update(battle.enemies.length===1?battle:battle.viewOf(battle.enemies[i]),camera,0,[]);}
      showStartupProgress(39+8*++encountersReady/ENCOUNTERS.size,'正在准备敌人和特效…');
      await cpuBudget.checkpoint();
    }
    battle.reset('practice');for(const view of enemyViews)view.group.visible=false;
    showStartupProgress(47,'正在加载技能特效…');
    await playerEffects.preload(renderer,cpuBudget);
    playerEffects.prime(heading);
    battle.player.counterReady=true;battle.player.counterUntil=5;
    battle.beginCounterCharge();battle.time=1;waveView.update(battle,rightHand,heading);
    showStartupProgress(48,'正在生成环境反射…');
    await yieldStartup();
    updateCamera();
    showStartupProgress(52,'正在准备场景遮挡…');
    cameraOcclusion.prepare();
    mirrorReflections.register();
    mirrorReflections.update();
    showStartupProgress(53,'正在上传 GPU 资源…');
    await yieldStartup();
    await warmScene(renderer,scene,camera,()=>renderer.render(scene,camera),(stage,fraction)=>{
      if(stage==='upload')showStartupProgress(53+9*fraction,'正在上传 GPU 资源…');
      else showStartupProgress(62+19*fraction,'正在编译着色器…');
    },new Set([arenaView.boiler.root]),!!window.couch);
    cameraOcclusion.clear();playerEffects.clear();battle.reset('practice');waveView.update(battle);mixer.stopAllAction();bodyBlend.reset();currentAction=undefined;switchAction('Idle');mixer.update(0);
    // Two independent renderers share one GPU. Defer unused boss arenas until selected.
    if(!window.couch)await warmBossArenas();
    async function warmBossArenas(){
      showStartupProgress(82,'正在预热镜盾反射…');
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      const originalPosition=player.position.clone(),originalHeading=heading,originalYaw=orbit.yaw;
      const placeWarmupPlayer=mode=>{
        battle.reset(mode);
        arenaView.setMode(mode);
        const spawn=battle.enemyStats.playerSpawn??{x:0,z:0,heading:0};
        player.position.set(spawn.x,0,spawn.z);
        player.rotation.y=heading=spawn.heading??0;
        orbit.yaw=heading;
        updateCamera();
        enemyView.update(battle,camera,0,[]);
      };
      try{
        for(const mode of ['mirrorGuard','samurai']){
          placeWarmupPlayer(mode);
          mirrorReflections.update(camera);
          if(mode==='mirrorGuard'){
            await mirrorReflections.compileWarmup(camera,fraction=>{
              showStartupProgress(82+fraction,'正在预热镜盾反射…');
            });
          }else showStartupProgress(84,'正在预热武士竞技场…');
          renderer.render(scene,camera);
          await cpuBudget.checkpoint(true);
        }
        showStartupProgress(84.5,'正在预热石台水流…');
        placeWarmupPlayer('stonekeeper');
        const terrace=arenaView.stonePlatform.userData;
        try{
          for(const heading of [0,Math.PI/2])terrace.openFault({x:0,z:0,heading,length:23.3,impactOffset:0,at:0});
          terrace.update(10);
          enemyView.warmRupture(()=>renderer.render(scene,camera));
        }finally{terrace.clearFaults();terrace.update(0);}
        await cpuBudget.checkpoint(true);
        showStartupProgress(86,'正在预热锅炉房画面…');
        placeWarmupPlayer('cinderWarden');
        arenaView.boiler.update(battle,player.position,settings.values.bindings,camera);
        const unusedInFoundry=new Set([arenaView.group,arenaView.stonePlatform,arenaView.reedField.root,arenaView.court.root,ground,grid,
          ...enemyViews.slice(1).map(view=>view.group)]);
        for(const entry of Object.values(enemyView.monsterVisuals.entries)){
          if(!entry.root.visible)unusedInFoundry.add(entry.root);
        }
        await arenaView.boiler.warmup(async wet=>{
          showStartupProgress(wet?94:86,wet?'正在绘制水流预览…':'正在预热锅炉房画面…');
          await yieldStartup();
          if(!wet){
            await compileSceneInBatches(renderer,scene,camera,fraction=>{
              showStartupProgress(86+6*fraction,'正在预热锅炉房画面…');
            },{excludedRoots:unusedInFoundry,onBatch:foundryCompileBatches&& (batch=>foundryCompileBatches.push(batch))});
            showStartupProgress(92.5,'正在绘制锅炉房预览…');
            await yieldStartup();
          }
          // Bind the flame, vapour and foot spray programs during the loading
          // preview. The first contact in an actual fight must not compile them.
          const restored=[];
          if(wet)for(const name of ['boiler_breath_flow','boiler_fire_ring','boiler_fire_ring_ground','boiler_flame_cone','quench-steam','foot-spray','player-burn']){
            const fx=scene.getObjectByName(name);
            if(!fx||fx.visible)continue;
            restored.push(fx);fx.visible=true;
          }
          try{renderer.render(scene,camera);}finally{for(const fx of restored)fx.visible=false;}
          foundryPreviewPasses?.push({wet,pass:'direct'});
        },()=>showStartupProgress(93,'正在预热冷却水流…'));
      }finally{
        enemyView.group.visible=false;
        mirrorReflections.update(camera);
        battle.reset('practice');
        arenaView.setMode('practice');
        player.position.copy(originalPosition);
        player.rotation.y=heading=originalHeading;
        orbit.yaw=originalYaw;
        updateCamera();
      }
    }
    showStartupProgress(96,'正在等待 GPU 完成预热…');
    await yieldStartup();
    renderer.render(scene,camera);
    await waitForStartupGpu(renderer);
    showStartupProgress(100,'加载完成');
    wardrobe=createWardrobe(document,window,renderer,asset.model,professionAppearance,gameAudio.playerSound,applyFace,settings);
    loaded = true;
    coop?.ready();
    document.getElementById('startup-loading')?.remove();if(homeScreen)homeScreen.hidden=false;
    if(practiceButton){practiceButton.disabled=false;practiceButton.textContent='练习场';}
    updateHomeRunButtons();
    arenaMenu.setReady();document.getElementById('developer-jump-go').disabled=false;document.getElementById('developer-equipment-get').disabled=false;
    if(!inPractice){orbit.yaw=Math.PI;updateCamera();}
    if(new URLSearchParams(location.search).get('arena')==='surge'&&!coop?.active)arenaMenu.entries.find(x=>x.id==='surge')?.button.click();
    mixer.addEventListener('finished', event => {
      if (event.action === actions.Blink) {
        return;
      }
      if (activeJump && event.action === activeJump.action) {
        completeJump();
        // Keep held keys and velocity: landing must immediately resume locomotion.
        return;
      }
      if (!activeGesture || event.action !== activeGesture.action) return;
      const now = performance.now()/1000;
      if (activeDodge && event.action === activeDodge.action) {
        completeDodge(now);
        return;
      }
      if (combo.stage && isAttack(activeGesture.name)) {
        completeAttack(now);
        return;
      }
      // The clip reaching its final guard pose must not release a held button,
      // even when an attack or dodge has already been buffered.
      if(activeGesture.name==='Block' && blockHeldAt!==null) {
        return;
      }
      if (!activeGesture.persistent || commandBuffer.has(activeGesture.name)) finishCommand(activeGesture.name,now);
    });
    updateCamera();
  } catch (error) {
    stopProgress?.();stopProgress=null;
    console.error('奶娃加载失败', error);
    if(startupStatus)startupStatus.textContent='加载失败 · '+String(error?.message??'资源不可用').slice(0,100)+' · 请刷新重试';
    if(practiceButton)practiceButton.textContent='加载失败 · 请重新启动';
  }
}
// Reuse the last shadow atlas between updates. The camera, movement, hit
// tests and telegraphs still update at the full render rate.
let nextShadow=0,shadowMode;
function renderArena(time){
  const shadows=renderer.shadowMap;
  if(!coop?.fighting||!settings.values.adaptiveArena||settings.values.resolution!=='native'||!shadows.enabled||!shadows.autoUpdate){
    nextShadow=0;renderer.render(scene,camera);return;
  }
  if(shadowMode!==battle.mode||time>=nextShadow){
    shadowMode=battle.mode;nextShadow=time+(arenaPixels.scale<.8?49:32);
    renderer.render(scene,camera);return;
  }
  shadows.autoUpdate=false;
  try{renderer.render(scene,camera);}finally{shadows.autoUpdate=true;}
}
function sampleTeamFrame(time){
  coop.renderFrame(time);
  if(arenaPixels.sample(coop.side<0?'duo-host':'duo-guest',time,settings.values,window.innerHeight*Math.min(window.devicePixelRatio||1,2)))resize(settings.values);
}
let previousTime = performance.now();
let nextFrameAt=previousTime;
let padFlickReady=true,padFlickTime=-Infinity;
const padScreens=['run-class-screen','rest-screen','home-screen','run-screen'].map(id=>document.getElementById(id));
function padScene(){
  // 2P does not own keyboard focus. The modal backdrop belongs to the top dialog,
  // including wardrobe above profession details and the map above a shop.
  const dialogs=document.querySelectorAll('dialog[open]');
  const front=dialogs.length>1?document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('dialog[open]'):null;
  const top=front??document.activeElement?.closest('dialog[open]')??dialogs[dialogs.length-1];
  if(top)return top.id==='equipment-dialog'&&!document.getElementById('equipment-picker').hidden?document.getElementById('equipment-picker'):top;
  const screen=padScreens.find(s=>s&&!s.hidden);
  if(screen)return screen;
  return journey?.state?'journey':inPractice?'fight':document.body;
}
xbox=createXbox({
  scene:padScene,reset:clearInput,pause:reason=>{
    if(reason==='disconnect'&&coop?.fighting)coop.setPadLost(true);
    settings.open();
  },equipment:equipmentMenu,
  lesson(taps,bound,screen){
    if(taps.length&&!taps.includes(9)&&guide.advance())return true;
    if(window.couchSeat===2&&taps.includes(9)&&typeof screen!=='string'){
      const accept=screen.querySelector('#equipment-start:enabled,#wardrobe-save:enabled,#run-class-detail-confirm:enabled');
      if(accept){accept.click();return true;}
    }
    if(coop?.active&&!coop.fighting&&!bound.has(14)&&taps.includes(14)&&(typeof screen==='string'||screen.id==='duo-card')){
      coop.toggleCard();return true;
    }
    return false;
  },
  send(key,down,consumed){
    const interact=key==='Laugh';
    const action=interact&&journey?.state?'KeyE':key;
    dispatchBinding({pad:true,action,consumed,repeat:false,preventDefault(){}},down,interact?'KeyE':key==='KeyM'?key:'Xbox'+key);
  },
  look(stick,dt,invert,time){
    if(guide.frozen)return;
    if(Math.abs(stick.x)<.3)padFlickReady=true;
    if(!stick.r)return;
    exitActiveLaugh();
    if(targetLock.target){
      if(!settings.values.manualLock&&padFlickReady&&Math.abs(stick.x)>.65&&time-padFlickTime>=180){
        const next=targetLock.switchDirection(Math.sign(stick.x),battle.enemies,player.position,orbit);
        if(next)battle.focusEnemy(next);
        padFlickReady=false;padFlickTime=time;
      }
    }else{
      const step=dt*Math.PI/180*stick.r**.7;
      orbit.yaw-=stick.x*240*step;
      orbit.pitch=THREE.MathUtils.clamp(orbit.pitch+stick.y*(invert?-1:1)*145*step,.12,1.1);
    }
  }
});
renderer.setAnimationLoop(time => {
  if(loaded){const wasPad=xbox.active;xbox.poll(time);if(!wasPad&&xbox.active)gameAudio.unlock();}
  profile?.raf(time);
  if(loaded)coop?.tick(time);
  if(loaded)gameAudio.frame(battle,inPractice,runGame?.run,journey?.state?.type,settings.opened,equipmentMenu.opened);
  if(loaded&&!inPractice&&!(coop?.active&&journey?.state)&&arenaPixels.scale!==1){
    arenaPixels.reset();resize(settings.values);
  }
  if(!combatPointerActive()){
    if(pointerRetryTimer!==undefined)cancelPointerRetry();
    if(document.pointerLockElement===canvas){
      pointerReleasedByMenu=true;
      document.exitPointerLock?.();
    }
  }
  const guidePaused=guide.tick(time);
  // When just one player opens settings, the combat clock still advances.
  if(coop?.paused&&coop.fighting)resumeMenuTimers(Math.max(0,(time-previousTime)/1000));
  if(guidePaused||coop?.paused||settings.opened&&!coop?.fighting||equipmentMenu.opened){journey?.pause();previousTime=time;nextFrameAt=time;return;}
  if(journey?.state){
    const step=document.hidden||document.querySelector('dialog[open]')?0:Math.max(0,(time-previousTime)/1000);
    previousTime=nextFrameAt=time;
    if(!step){journey.pause();return;}
    if(coop?.active)sampleTeamFrame(time);
    professionAppearance.set(journey.state.ultimate??battle.professionId);
    const moving=journey.update(step,camera.aspect,xbox.move,xbox.active?xbox.bindings(settings.values.bindings).Laugh:undefined);
    gameAudio.walk(moving?3:0,step);
    if(!journey.state)return;
    if(!journey.state.seated)switchAction(moving?'Walk':'Idle');
    bodyBlend.update(Math.min(step,.1));mixer.update(Math.min(step,.1));
    if(coop?.active)coop.drawScene(step,journey.scene);
    renderer.render(journey.scene,journey.camera);return;
  }
  professionAppearance?.set(battle.professionId);
  if(!inPractice){
    previousTime=time;nextFrameAt=time;
    return;
  }
  const frameLimit=Number(settings.values.fps);
  if(frameLimit>0){if(time<nextFrameAt-.1)return;const interval=1000/frameLimit;nextFrameAt=Math.max(nextFrameAt+interval,time-interval*.5);}else nextFrameAt=time;
  const quality=settings.values;
  if(coop?.active&&!document.hidden)sampleTeamFrame(time);
  else if(loaded&&!document.hidden&&arenaPixels.sample(battle.mode,time,quality,window.innerHeight*Math.min(window.devicePixelRatio||1,2))){
    resize(quality);
  }
  const dt = Math.min(Math.max((time - previousTime) / 1000, 0), 0.05)*guide.scale;
  previousTime = time;
  profile?.begin(time);
  const combatStart = profile && performance.now();
  impactFeedback.update(dt);
  guardImpactFeedback.update(dt);
  impactRingView.update(dt);
  let battleEvents=[];
  if (loaded) {
    playerEffects.preparePose(throwGrip?.prepare);
    battle.debugHitboxes=Boolean(settings.values.hitboxes);
    const attackSpeed=battle.attackSpeedMultiplier;
    battleFrameTime=battle.enemyTime+dt;
    const earthControlled=Boolean(battle.earthRoll||battle.earthExit);
    if(!earthControlled)updateControlState(time/1000);
    if(runGame?.run?.aftermath&&document.querySelector('dialog[open]'))keys.clear();
    const input = currentMovement(time);
    if(earthControlled)updateEarthControl(dt,input);else updateLocomotion(input,dt);
    if (!earthControlled&&activeGesture?.name !== 'Laugh') {
      blinkCountdown -= dt;
      if (blinkCountdown <= 0) triggerGesture(gestures.find(spec => spec.name === 'Blink'));
    }
    if(activeAirAttack) {
      let left=dt;
      for(let i=0;i<8&&left>1e-9;i++){
        const timeline=activeAirAttack.timeline,t=activeAirAttack.elapsed;
        // Charge/fall follow attack speed; impact and get-up retain their own authored timing.
        const boundary=t<timeline.charge-1e-9?timeline.charge:t<timeline.landTime-1e-9?timeline.landTime:timeline.duration;
        const rate=airSlamRate(t,timeline,attackSpeed)/(t>=timeline.landTime-1e-9?battle.meleeIntervalScale:1);
        const step=Math.min(left,Math.max(0,boundary-t)/rate);
        if(step<=1e-9)break;activeAirAttack.elapsed+=step*rate;left-=step;
      }
      activeAirAttack.sample=activeAirAttack.timeline.sample(activeAirAttack.elapsed);
      const {origin,direction,distance,sample}=activeAirAttack;
      player.position.x=origin.x+direction.x*distance*sample.drift;
      player.position.z=origin.z+direction.z*distance*sample.drift;
      activeGesture.action.time=activeAirAttack.sample.clipTime;
      if(sample.landed && !activeAirAttack.impacted) {
        activeAirAttack.impacted=true;
        impactFeedback.trigger();
        impactRingView.trigger(player.position.x,player.position.z);
      }
    } else if(activeGesture && isAttack(activeGesture.name)) {
      const intervalScale=battle.attackIntervalMultiplier;
      activeGesture.action.setEffectiveTimeScale(attackRate(activeGesture.name,activeGesture.action.time,attackSpeed,intervalScale,battle.chargeTimeScale));
      activeGesture.action.time=advanceAttackTime(activeGesture.name,activeGesture.action.time,dt,attackSpeed,intervalScale,battle.chargeTimeScale);
    }
    const wasLocked=!characterState.isFree;
    for(const mobility of [activeJump,activeDodge]) {
      if(!mobility)continue;
      mobility.elapsed+=dt;
      mobility.sample=mobilityTime(mobility.name,mobility.elapsed,mobility.action.getClip().duration);
      mobility.action.time=mobility.sample.time;
    }
    if(runAttackRecovery()){
      activeGesture.action.time=.5+.25*Math.min(1,(battle.time-activeGesture.recoveryStartedAt)/activeGesture.recoveryDuration);
      if(commandBuffer.pending?.name==='Dodge'&&commandBuffer.has('RunAttack'))readyCommand=commandBuffer.take('RunAttack');
    }
    if(battle.counterCharge&&activeGesture?.name==='Charge'){activeGesture.action.paused=true;activeGesture.action.time=Math.min(PALM_RELEASE_CLIP_TIME,battle.counterChargeElapsed*1.75);}
    bodyBlend.update(dt);
    mixer.update(dt);
    if(activeJump) {
      const desired=jumpClearance(activeJump.name,activeJump.elapsed,activeJump.action.getClip().duration);
      // Move the common model root so every mesh and bone follows the same height.
      modelPivot.position.y+=desired-(floorProbe()-player.position.y);
      activeJump.height=desired;
      player.updateMatrixWorld(true);
    }
    if(activeJump?.sample?.finished) {
      completeJump();
      if(!readyCommand)updateLocomotion(currentMovement(time),0);
    }
    if(activeDodge?.sample?.finished)completeDodge(time/1000);
    if(activeAirAttack) {
      const desired=activeAirAttack.sample.height;
      modelPivot.position.y+=desired-(floorProbe()-player.position.y);
      player.updateMatrixWorld(true);
    }
    if(activeGesture && isAttack(activeGesture.name) && attackCanFinish(activeGesture.name,activeGesture.action.time,commandBuffer.has(activeGesture.name),battle.attackIntervalMultiplier)) {
      completeAttack(time/1000);
    }
    if(canDodgeFromHit()&&commandBuffer.pending?.name==='Dodge')readyCommand=commandBuffer.take('Hit');
    if (readyCommand) {
      const command = readyCommand;
      readyCommand = undefined;
      if(command.name==='Absorb')startEnergyAbsorption();
      else triggerGesture(gestures.find(spec => spec.name === command.name),command.aim);
      mixer.update(0);
    }
    if(wasLocked && characterState.isFree && !activeJump) {
      updateLocomotion(currentMovement(time),dt);
      mixer.update(0);
    }
    if (activeDodge) applyDodgeTravel(activeDodge.action.time);
    if (combo.stage && isAttack(activeGesture?.name ?? '')) {
      applyAttackTravel(activeGesture.action.time);
      battle.resolveAttack(activeGesture.action.time,battlePose());
    }
    battleEvents=updateBattle(dt);
    if(battle.counterChargeAutoRelease)releaseCounterCharge();
    guide.observe(battleEvents);
    playerEffects.applyPose(battle,dt,battleEvents,activeGesture?.name==='Block');
    modelPivot.visible=!battle.earthRoll;
    battleFrameTime=undefined;
  }
  profile?.mark('combatMs', performance.now() - combatStart);
  orbit.distance=advanceZoom(orbit.distance,targetDistance,dt);
  updateCamera(dt);
  coop?.draw(dt);
  const run=runGame?.run;
  if(coop?.active&&run?.aftermath){
   victoryScene.update(player.position,coop.route,dt,'after/'+run.selected.id,
    id=>runGame.leaveAftermath(run.available().find(n=>n.id===id)));
  }else victoryScene.update(player.position);
  playerEffects.updateSkills(battle,camera,battleEvents,activeGesture,currentAction,!activeGesture&&!activeDodge&&!activeJump,dt);
  battleHUD.updateTarget(battle,camera,settings.values.ui!=='none',player.position);
  for(let i=0;i<battle.enemies.length;i++){
    const view=enemyViews[i]??(enemyViews[i]=createEnemyView(scene));
    if(runGame?.run?.aftermath&&battle.enemies[i].elapsed>=.7){view.group.visible=false;continue;}
    view.update(battle.enemies.length===1?battle:battle.viewOf(battle.enemies[i]),camera,dt,i===0?battleEvents:[]);
    if(settings.values.ui==='none')view.health.visible=false;
  }
  for(let i=battle.enemies.length;i<enemyViews.length;i++)enemyViews[i].group.visible=false;
  waveView.update(battle,rightHand,heading);enemyProjectileView.update(battle);hitboxView.update(battle,battleEvents,Boolean(settings.values.hitboxes));
  const occlusionStart = profile && performance.now();
  cameraOcclusion.update(camera,player.position,dt,combatCamera.blockers);
  profile?.mark('cameraOcclusionMs', performance.now() - occlusionStart);

  const waterStart = profile && performance.now();
  profile?.beginPass('gpuWaterMs');
  const interact=xbox.active?xbox.bindings(settings.values.bindings).Laugh:guide.active?keyLabel(settings.values.bindings.Laugh):'E';
  const mirrorText='按 '+interact+' 旋转镜子';
  if(mirrorPrompt.textContent!==mirrorText)mirrorPrompt.textContent=mirrorText;
  const victoryKey=document.querySelector('#victory-interaction kbd');
  if(victoryKey&&victoryKey.textContent!==interact)victoryKey.textContent=interact;
  mirrorPrompt.hidden=!(inPractice&&arenaView.court.root.visible&&nearestMirror(battle.enemy,player.position)&&!settings.opened&&!equipmentMenu.opened);
  arenaView.basin.update(battle,player.position,camera.position);
  if(arenaView.court.root.visible)arenaView.court.update(battle.enemy,battle.enemyTime);
  if(arenaView.stonePlatform.visible)arenaView.stonePlatform.userData.update(battle.enemyTime);
  arenaView.reedField.update(battle.enemyTime,arenaView.reedField.root.visible?battlePose():null,battle.enemy);
  const waterSteps = arenaView.boiler.root.visible?arenaView.boiler.update(battle,battlePose(),quenchSound):0;
  profile?.endPass('gpuWaterMs');
  profile?.mark('waterMs', performance.now() - waterStart);
  profile?.mark('waterSteps', waterSteps ?? 0);
  playerEffects.updateGuard(battle,battleEvents,heading,dt);
  mirrorReflections.update(camera);
  const renderStart = profile && performance.now();
  profile?.beginPass('gpuRenderMs');
  const guardKick=settings.values.shake?guardImpactFeedback.sample():null;
  if(guardKick&&(guardKick.pitch||guardKick.roll)){
    cameraBeforeGuardKick.copy(camera.quaternion);
    camera.rotateX(guardKick.pitch);
    camera.rotateZ(guardKick.roll);
    camera.updateMatrixWorld(true);
    try{renderArena(time);}
    finally{
      camera.quaternion.copy(cameraBeforeGuardKick);
      camera.updateMatrixWorld(true);
    }
  }else renderArena(time);
  profile?.endPass('gpuRenderMs');
  profile?.mark('renderMs', performance.now() - renderStart);
  runGame?.tick(battle);
  if(coop?.arena&&battle.coop?.finished){
   coop.retire();clearInput();inPractice=false;settings.close();
   document.getElementById('run-result-title').textContent=battle.player.health>0?'双人挑战成功':'双人挑战失败';
   document.getElementById('run-result-next').textContent='返回原房间';
   document.getElementById('run-result').showModal();
  }
  profile?.end();
});
updateCamera();
loadPlayer();
