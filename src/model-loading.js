import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FileLoader, LoaderUtils} from 'three';
import {startupParallelism} from './loading-budget.js';

const loader = new GLTFLoader();
// A GLB job includes decoding its embedded images and building its scene.
// Bound this work across character, enemy and environment callers.
const maxActiveModels = startupParallelism(2);
const queue = [];
let active = 0, head = 0;

// A few scenery requests can start before main.js subscribes.
const transfers=new Map();
let report=null;
export function watchModelLoading(callback){
  report=callback;
  if(callback)callback(transfers);
  return ()=>{report=null;transfers.clear();};
}
function notify(url,loaded,total,done=false){
  transfers.set(url,{loaded,total,done});
  report?.(transfers);
}

async function loadWithFingerprint(url,onProgress) {
  if (!globalThis.crypto?.subtle) return loader.loadAsync(url,onProgress);
  const file = new FileLoader(loader.manager).setResponseType('arraybuffer');
  const bytes = await file.loadAsync(url,onProgress);
  const [gltf,digest] = await Promise.all([
    loader.parseAsync(bytes, LoaderUtils.extractUrlBase(url)),
    crypto.subtle.digest('SHA-256',bytes).catch(() => null),
  ]);
  if (digest) gltf.sourceHash = Array.from(new Uint8Array(digest), value=>value.toString(16).padStart(2,'0')).join('');
  return gltf;
}

function schedule() {
  while (active < maxActiveModels && head < queue.length) {
    const {url, fingerprint, resolve, reject} = queue[head];
    queue[head++] = null;
    active++;
    const onProgress=e=>notify(url,e.loaded,e.total);
    const loading = fingerprint ? loadWithFingerprint(url,onProgress) : loader.loadAsync(url,onProgress);
    loading.then(model=>{
      const previous=transfers.get(url);
      notify(url,previous?.loaded??0,previous?.total??0,true);
      resolve(model);
    },error=>reject(new Error('无法加载 '+url.split('?')[0],{cause:error}))).finally(() => {
      setTimeout(() => {
        active--;
        schedule();
      }, 16);
    });
  }
  if (head === queue.length) {
    queue.length = 0;
    head = 0;
  }
}

export function loadModel(url, {fingerprint = false} = {}) {
  return new Promise((resolve, reject) => {
    queue.push({url, fingerprint, resolve, reject});
    schedule();
  });
}
