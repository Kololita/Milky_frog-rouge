import {skipActorShadows} from './actor-shadows.js';
import {createPlayerHitClips,preparePlayerHitClips} from './player-hit-animation.js';
import {loadModel} from './model-loading.js';
import { AnimationMixer, AnimationClip, MathUtils, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { extractAttackRootMotion } from './attack-root-motion.js';
import {createBackThrowClip} from './back-throw.js';
import {fetchGzipAsset} from './gzip-asset.js';

const HIT_CLIP_NAMES = ['HitRecoil', 'HitSit', 'HitLaunch'];
export const FROG_HIT_ANIMATION_URL = '/animations/frog-hit-poses.json.gz';

async function loadBakedHitAnimations(url) {
  try {
    const response = await fetchGzipAsset(url);
    return await response.json();
  } catch {
    return null;
  }
}

export function readBakedHitAnimations(manifest, sourceHash) {
  if (!sourceHash || manifest?.modelSha256 !== sourceHash || manifest.version !== 1) return null;
  try {
    const clips = manifest.clips.map(clip => AnimationClip.parse(clip));
    return clips.length === HIT_CLIP_NAMES.length &&
      clips.every((clip, index) => clip.name === HIT_CLIP_NAMES[index] && clip.tracks.length && clip.validate())
      ? clips : null;
  } catch {
    return null;
  }
}

/** GLB uses meters and has feet at the origin. */
export async function loadAnimatedModel(url, hitAnimationUrl) {
  const useManifest = Boolean(hitAnimationUrl && globalThis.crypto?.subtle);
  const [gltf, manifest] = await Promise.all([
    loadModel(url, {fingerprint:useManifest}),
    useManifest ? loadBakedHitAnimations(hitAnimationUrl) : null,
  ]);
  verifyModelTextures(gltf.scene);
  gltf.scene.traverse(object => {
    if (object.isMesh) {
      // Thin facial surfaces should not cast a detached shadow on the face.
      const facialSurface = /^Frog_(?:eyelid|mouth|laugh)_/.test(object.name);
      object.castShadow = !facialSurface;
      object.receiveShadow = false;
      for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
        skipActorShadows(material);
        if (material.map) material.map.anisotropy = 4;
      }
    }
  });
  const mixer = new AnimationMixer(gltf.scene);
  const attackMotion = extractAttackRootMotion(gltf.animations, gltf.scene, /^(?:Attack[1-4]|RunAttack)$/);
  const dodgeMotion = extractAttackRootMotion(gltf.animations, gltf.scene, /^DodgeSide[LR]$/);
  const bakedHitClips = readBakedHitAnimations(manifest, gltf.sourceHash);
  const hitClips = bakedHitClips ?? await preparePlayerHitClips(gltf.animations, gltf.scene);
  const {actions, faceActions} = createModelActions(gltf.animations, mixer, hitClips);
  return {model:gltf.scene, mixer, actions, faceActions, attackMotion, dodgeMotion, bakedHitClips:Boolean(bakedHitClips)};
}

export function verifyModelTextures(model){
  const missing=new Set();
  model.traverse(object=>{if(!object.isMesh)return;for(const material of (Array.isArray(object.material)?object.material:[object.material])){
    if(['Original frog baked colors','Frog smooth hand colors'].includes(material.name)&&!material.map)missing.add(material.name);
  }});
  if(missing.size)throw new Error(`角色贴图未加载：${[...missing].join('、')}`);
}

// Keep the feet outside the belly through the recovery flip. Work in
// each thigh parent's space so root motion and the two action timelines
// can continue to come directly from the original clips.
function openRecoveryKnees(clip, model, times) {
  const [start, full, release, end] = times;
  const byName = new Map(clip.tracks.map(track => [track.name, track]));
  const replacements = new Map();
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    const thighName = 'thigh' + side + '.quaternion';
    const thigh = byName.get(thighName)?.createInterpolant();
    const shin = byName.get('shin' + side + '.quaternion')?.createInterpolant();
    const shinPosition = model.getObjectByName('shin' + side)?.position;
    const footPosition = model.getObjectByName('foot' + side)?.position;
    if (!thigh || !shin || !shinPosition || !footPosition) continue;

    const times = [], values = [];
    const thighRotation = new Quaternion(), shinRotation = new Quaternion();
    const from = new Vector3(), to = new Vector3(), adjustment = new Quaternion();
    const steps = Math.ceil(clip.duration * 60);
    for (let frame = 0; frame <= steps; frame++) {
      const time = frame * clip.duration / steps;
      const weight = MathUtils.smoothstep(time, start, full)
        * (1 - MathUtils.smoothstep(time, release, end));
      thighRotation.fromArray(thigh.evaluate(time));
      if (weight > 0) {
        shinRotation.fromArray(shin.evaluate(time));
        from.copy(footPosition).applyQuaternion(shinRotation).add(shinPosition)
          .applyQuaternion(thighRotation).normalize();
        to.copy(from);
        to.x += sign * .92 * weight;
        to.normalize();
        thighRotation.premultiply(adjustment.setFromUnitVectors(from, to)).normalize();
      }
      times.push(time);
      values.push(...thighRotation.toArray());
    }
    replacements.set(thighName, new QuaternionKeyframeTrack(thighName, times, values));
  }
  return new AnimationClip(clip.name, clip.duration,
    clip.tracks.map(track => replacements.get(track.name) ?? track));
}

export function createModelActions(clips, mixer, hitClips = createPlayerHitClips(clips, mixer.getRoot())) {
  const actions = {}, faceActions = {};
  const counter=clips.find(clip=>clip.name==='Attack4')?.clone();if(counter)counter.name='CounterWave';
  const backThrow=createBackThrowClip(clips);
  for (const sourceClip of [...clips,...hitClips,...(counter?[counter]:[]),...(backThrow?[backThrow]:[])]) {
    let clip = sourceClip;
    if (clip.name === 'AirAttack') clip = openRecoveryKnees(clip, mixer.getRoot(), [.73,.83,.99,1.19]);
    if (clip.name === 'BackThrow') clip = openRecoveryKnees(clip, mixer.getRoot(), [1.93,2.09,2.32,2.53]);
    const isFace = track => track.name.endsWith('.morphTargetInfluences') || track.name === 'jaw.position';
    // Keep corrective facial shapes and jaw motion at their authored weight.
    // Fading their weight directly cuts a straight chord through the eye.
    if (clip.name === 'Laugh') {
      faceActions.Laugh = mixer.clipAction(new AnimationClip('LaughFace', clip.duration, clip.tracks.filter(isFace)));
      actions.Laugh = mixer.clipAction(new AnimationClip('Laugh', clip.duration, clip.tracks.filter(track => !isFace(track))));
    } else {
      actions[clip.name] = mixer.clipAction(clip.name === 'Blink' ? clip : new AnimationClip(clip.name, clip.duration, clip.tracks.filter(track => track.name !== 'jaw.position')));
    }
  }
  return { actions, faceActions };
}
