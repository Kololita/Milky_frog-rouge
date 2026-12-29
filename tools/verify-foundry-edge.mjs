import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, rm, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';

const wait = ms => new Promise(done => setTimeout(done,ms));
const edge = process.env.NAIWA_EDGE_PATH ??
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = process.env.NAIWA_EDGE_URL ?? 'http://127.0.0.1:5265/?profile';
const output = process.env.NAIWA_EDGE_REPORT ?? 'output/foundry-edge.json';
// Fixed, isolated viewport for comparing the same work before and after an optimization.
const fixedFoundry=process.argv.includes('--fixed-foundry');
const viewport=process.argv.includes('--full-hd')?{width:1920,height:1080}:{width:1280,height:720};
const startupOnly = process.argv.includes('--startup-only');
const traceStartup = startupOnly && process.argv.includes('--trace-startup');
const checkProgress = process.argv.includes('--check-progress');
const checkEffects = process.argv.includes('--check-effects');
const checkPooledEffects = process.argv.includes('--check-pooled-effects');
const checkScenes = process.argv.includes('--check-scenes');
const checkMovement = process.argv.includes('--check-movement');
const checkStonekeeper = process.argv.includes('--check-stonekeeper');
const checkBattleEscape = process.argv.includes('--check-battle-escape');
const bakeReflections = process.argv.includes('--bake-reflections');
const checkReflections = process.argv.includes('--check-reflections');
const missingReflection = process.argv.includes('--missing-reflection');
const checkHitAnimations = process.argv.includes('--check-hit-animations');
const checkPostPixels = process.argv.includes('--check-post-pixels');
const missingHitAnimations = process.argv.includes('--missing-hit-animations');
const noParallelCompile = process.argv.includes('--no-parallel-compile');
const logicalCores = Number(process.env.NAIWA_VERIFY_CORES) || 0;
const profileRoot=resolve('output');
await mkdir(profileRoot,{recursive:true});
const profileDir=await mkdtemp(resolve(profileRoot,'edge-foundry-'));
const child = spawn(edge,['--headless=new','--remote-debugging-port=0','--no-first-run','--no-proxy-server',
  '--window-size=1280,800',`--user-data-dir=${profileDir}`,'about:blank'],
{windowsHide:true,stdio:'ignore'});
let launchError;
child.on('error',error=>{launchError=error;});
const errors = [];
let socket, readiness, traceStream;

async function until(check,timeout=60000) {
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    if(launchError)throw launchError;
    const result=await check();
    if(result)return result;
    await wait(200);
  }
  throw Error('Edge verification timed out');
}

try {
  const port=await until(async()=>{
    try{return Number((await readFile(resolve(profileDir,'DevToolsActivePort'),'utf8')).split('\n')[0]);}
    catch{return 0;}
  },15000);
  const pages=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl);
  await new Promise((accept,reject)=>{
    socket.addEventListener('open',accept,{once:true});
    socket.addEventListener('error',reject,{once:true});
  });
  const pending=new Map();
  let requestId=0;
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    const request=pending.get(message.id);
    if(request){
      pending.delete(message.id);
      clearTimeout(request.timer);
      if(message.error)request.reject(Error(message.error.message));
      else request.accept(message.result);
    }else if(message.method==='Tracing.tracingComplete'){
      traceStream=message.params.stream;
    }else if(message.method==='Runtime.exceptionThrown'){
      errors.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);
    }else if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error'){
      errors.push(message.params.args.map(arg=>arg.value??arg.description).join(' '));
    }
  });
  function send(method,params={}){
    return new Promise((accept,reject)=>{
      const id=++requestId;
      const timer=setTimeout(()=>{
        pending.delete(id);
        reject(Error(method+' timed out'));
      },65000);
      pending.set(id,{accept,reject,timer});
      socket.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression){
    const response=await send('Runtime.evaluate',{expression,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    return response.result.value;
  }
  await send('Runtime.enable');
  await send('Performance.enable');
  if(startupOnly||missingReflection||missingHitAnimations||noParallelCompile||logicalCores)await send('Page.enable');
  if(logicalCores){
    await send('Page.addScriptToEvaluateOnNewDocument',{source:
      `Object.defineProperty(navigator,'hardwareConcurrency',{value:${logicalCores}})`});
  }
  if(noParallelCompile){
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`{
      const proto=WebGL2RenderingContext.prototype;
      const getExtension=proto.getExtension;
      proto.getExtension=function(name){
        return name==='KHR_parallel_shader_compile'?null:getExtension.call(this,name);
      };
    }`});
  }
  if(missingReflection||missingHitAnimations){
    const missingAsset=missingReflection?'/foundry/probe-':'/animations/frog-hit-poses.json.gz';
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`{
      const fetchAsset=window.fetch;
      window.fetch=(url,...args)=>typeof url==='string'&&url.includes(${JSON.stringify(missingAsset)})
        ? Promise.resolve(new Response(null,{status:404})) : fetchAsset(url,...args);
    }`});
  }
  if(startupOnly){
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`{
      performance.mark('naiwa-navigation-script');
      const tasks=[];
      const observer=new PerformanceObserver(list=>tasks.push(...list.getEntries()));
      observer.observe({type:'longtask',buffered:true});
      window.measureStartup=()=>{
        tasks.push(...observer.takeRecords());
        observer.disconnect();
        const gl=document.getElementById('scene').getContext('webgl2');
        return {
          adapter:window.naiwaProfile.snapshot().renderer,
          foundryReflection:window.naiwaProfile.foundryReflection(),
          foundryCompileBatches:window.naiwaProfile.foundryCompileBatches(),
          foundryPreviewPasses:window.naiwaProfile.foundryPreviewPasses(),
          bakedHitClips:window.naiwaProfile.bakedHitClips,
          parallelShaderCompile:Boolean(gl.getExtension('KHR_parallel_shader_compile')),
          logicalCores:navigator.hardwareConcurrency,
          longTasks:tasks.map(({startTime,duration})=>({startTime,duration})),
        };
      };
    }`});
  }
  if(traceStartup){
    await send('Tracing.start',{transferMode:'ReturnAsStream',traceConfig:{
      includedCategories:['devtools.timeline','blink.user_timing','toplevel','v8','gpu'],
    }});
  }
  if(fixedFoundry){
    await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:false});
  }
  if(process.argv.includes('--native-arenas')){
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
      localStorage.setItem('milk-heroes-settings',JSON.stringify({adaptiveArena:false,resolution:'native'}));
    `});
  }
  const navigation=await send('Page.navigate',{url});
  if(navigation.errorText)throw Error(navigation.errorText);
  await until(async()=>{
    readiness=await evaluate(`({url:location.href,title:document.title,state:document.readyState,
      status:document.getElementById('startup-status')?.textContent,
      ready:document.getElementById('home-practice')?.disabled===false})`);
    if(readiness?.status?.includes('失败'))throw Error(readiness.status);
    return readiness?.ready;
  },Number(process.env.NAIWA_EDGE_STARTUP_TIMEOUT)||90000);
  const startupMs=await evaluate('performance.now()');
  if(['--check-ascension','--check-looks','--check-characters'].some(flag=>process.argv.includes(flag))){
    await evaluate('window.naiwaGuide.off()');
  }
  const startupMetrics=Object.fromEntries((await send('Performance.getMetrics')).metrics
    .filter(({name})=>['TaskDuration','ScriptDuration','V8CompileDuration'].includes(name))
    .map(({name,value})=>[name,value]));
  const progress=checkProgress?await evaluate('window.naiwaProfile.startupProgress()'):undefined;
  const phases=checkProgress?await evaluate('window.naiwaProfile.startupPhases?.()'):undefined;
  if(checkProgress){
    assert.equal(progress[0],0);
    assert.equal(progress.at(-1),100);
    assert(progress.every((value,index)=>!index||value>=progress[index-1]));
    assert(new Set(progress).size>=10);
    assert.equal(await evaluate("document.getElementById('startup-loading')===null"),true);
  }
  if(traceStartup){
    await send('Tracing.end');
    const handle=await until(()=>traceStream,10000);
    const chunks=[];
    try{
      for(;;){
        const {data,base64Encoded,eof}=await send('IO.read',{handle});
        chunks.push(Buffer.from(data,base64Encoded?'base64':'utf8'));
        if(eof)break;
      }
    }finally{await send('IO.close',{handle});}
    await writeFile(output+'.trace.json.gz',gzipSync(Buffer.concat(chunks)));
  }
  if(process.argv.includes('--check-reward-confirmation')||process.argv.includes('--check-ascension')){
    const result=await send('Runtime.evaluate',{
      expression:"import('/tools/verify_reward_confirmation.mjs').then(m=>m.checkRewardConfirmation())",
      awaitPromise:true,returnByValue:true
    });
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description);
    assert(result.result.value);
    assert.deepEqual(errors,[]);
    console.log('Reward confirmation verified:',result.result.value);
    if(!process.argv.includes('--check-ascension'))await writeFile(output,JSON.stringify({reward:result.result.value,errors}));
  }
  if(process.argv.includes('--check-reward-confirmation')){
    // Reward-only run.
  }else if(process.argv.includes('--check-skill-sounds')){
    await evaluate(`{
      window.voiceLoops=[];
      const proto=AudioBufferSourceNode.prototype, start=proto.start, stop=proto.stop;
      proto.start=function(...args){
        if(this.loop&&!this.loopEnd)voiceLoops.push(this);
        return start.apply(this,args);
      };
      proto.stop=function(...args){this.testStopped=true;return stop.apply(this,args);};
      window.naiwaProfile.start('practice');
    }`);
    async function tap(code){
      for(const type of ['rawKeyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,code,key:code.slice(-1).toLowerCase(),windowsVirtualKeyCode:code.charCodeAt(3)});
    }
    for(const cancel of ['KeyE','KeyW']){
      const count=await evaluate('voiceLoops.length');
      await tap('KeyE');
      await until(()=>evaluate('voiceLoops.length>'+count),8000);
      await wait(400);
      assert.equal(await evaluate('voiceLoops.length'),count+1);
      assert(await evaluate('!voiceLoops.at(-1).testStopped'));
      await tap(cancel);
      await until(()=>evaluate('voiceLoops.at(-1).testStopped'),3000);
      await wait(200);
    }
    const voiceControl='document.querySelector("[data-setting=frogVoice]")';
    await evaluate("document.getElementById('settings-open').click()");
    assert(await evaluate(voiceControl+'.checked'));
    await evaluate(voiceControl+'.click()');
    assert.equal(await evaluate("JSON.parse(localStorage.getItem('milk-heroes-settings')).frogVoice"),false);
    await evaluate("document.getElementById('settings-close').click()");
    await tap('KeyE');await wait(450);
    assert.equal(await evaluate('voiceLoops.length'),2);
    await tap('KeyE');
    await evaluate("window.naiwaProfile.start('stonekeeper')");
    await wait(1600);
    const crossings=[['cross',''],['reverse','true'],['surge','false,true']];
    for(const angle of [15,30,45,60,75,120,150]){
      for(const reverse of [false,true]){
        crossings.push(['cross-'+angle+(reverse?'-reverse':''),[reverse,false,angle].join(',')]);
      }
    }
    crossings.push(['low','false,false,45,4,-3,true'],['crest','false,true,30,4,-3'],['offcenter','true,false,60,4,3']);
    for(const angle of [15,45,75,120,150]){
      crossings.push(['wave-'+angle,[false,true,angle,4,-3].join(',')]);
      crossings.push(['low-'+angle,[true,false,angle,4,-3,true].join(',')]);
    }
    for(const [name,args] of crossings){
      const image=await evaluate('window.naiwaProfile.junctionPreview('+args+')');
      await writeFile(output+'.'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'));
    }
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,errors,laughLoops:await evaluate('voiceLoops.length')}));
    console.log('Active laugh starts once, E and movement both stop playback.');
  }else if(process.argv.includes('--compare-arenas')){
    const rows={};
    const stress=process.argv.includes('--quench');
    for(const mode of (stress?['cinderWarden','one','four','burner']:['cinderWarden','one','four','stonekeeper','samurai','scythemoth'])){
      const wet=mode==='one'||mode==='four';
      if(mode==='burner')await evaluate("window.naiwaProfile.holdBurner()");
      else if(!wet)await evaluate("window.naiwaProfile.start("+JSON.stringify(mode)+")");
      else await evaluate("window.naiwaProfile.breakValves("+(mode==='one'?1:4)+");window.naiwaProfile.setValveDuration(60)");
      await wait(1350);
      const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:91,fromSurface:true});
      await writeFile(output+'.'+mode+'.jpg',Buffer.from(shot.data,'base64'));
      await evaluate('window.naiwaProfile.reset()');
      await wait(6000);
      const result=await evaluate('window.naiwaProfile.snapshot(true)');
      if(process.argv.includes('--native-arenas')){
       assert.equal(result.width,viewport.width);assert.equal(result.height,viewport.height);
      }
      const state=await evaluate('window.naiwaProfile.encounterState()');
      const water=stress?await evaluate("window.naiwaProfile.fluidSnapshot()"):null;
      rows[mode]={...result,state,water};
      if(stress&&mode!=='cinderWarden'){
        assert(water.live&&water.pool>0&&water.flow>0&&water.drains>0&&water.solid===0,JSON.stringify(water));
        if(mode==='burner')assert.equal(state.motion,'furnace-breath');
      }
      console.log(mode,result.renderer,result.width,result.height,result.count,result.summary.frameMs,result.summary.draws?.p50,result.summary.triangles?.p50);
      await writeFile(output,JSON.stringify({startupMs,rows,errors},null,2));
    }
    if(stress){
      await evaluate("document.querySelector('[data-setting=fluidDebug]').click()");
      await wait(260);
      const view=await send('Page.captureScreenshot',{format:'jpeg',quality:91,fromSurface:true});
      await writeFile(output+'.debug.jpg',Buffer.from(view.data,'base64'));
      await evaluate("document.querySelector('[data-setting=fluidDebug]').click();window.naiwaProfile.setValveDuration(0)");
      await wait(4600);
      const dry=await evaluate("window.naiwaProfile.fluidSnapshot()");
      assert(!dry.live&&dry.steps===0,JSON.stringify(dry));
      await evaluate("window.naiwaProfile.start('cinderWarden')");
      await wait(400);
      assert(!(await evaluate("window.naiwaProfile.fluidSnapshot()")).live);
      const frame=await evaluate('window.naiwaProfile.cruciblePreview()');
      await writeFile(output+'.molten.jpg',Buffer.from(frame.split(',')[1],'base64'));
      console.log('Flow readback, drainage, shutdown and restart verified');
    }
    assert.deepEqual(errors,[]);
  }else if(bakeReflections){
    const results=[];
    for(const tier of ['low','medium','high']){
      const response=await send('Runtime.evaluate',{expression:`(async()=>{
        const half=await window.naiwaProfile.bakeFoundryReflection('${tier}');
        const bytes=new Uint8Array(half.buffer);
        let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        return btoa(binary);
      })()`,awaitPromise:true,returnByValue:true});
      if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
      const data=Buffer.from(response.result.value,'base64');
      assert.equal(data.length,256*256*6*8);
      const faceLength=data.length/6;
      for(let offset=0;offset<data.length;offset+=faceLength){
        const face=data.subarray(offset,offset+faceLength);
        assert(new Set(new Uint16Array(face.buffer,face.byteOffset,face.byteLength/2)).size>32);
      }
      const compressed=gzipSync(data);
      const path=`output/foundry-probe-${tier}.bin.gz`;
      await writeFile(path,compressed);
      results.push({tier,path,bytes:compressed.length});
    }
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,results,errors},null,2));
  }else if(checkPostPixels){
    const response=await send('Runtime.evaluate',{expression:`(async()=>{
      const T=await import('/node_modules/three/build/three.module.js');
      const {createFoundryPost}=await import('/src/foundry-post.js');
      const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true});
      renderer.setSize(96,96,false);
      renderer.toneMapping=T.ACESFilmicToneMapping;
      const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,4);
      camera.position.z=2;
      const light=new T.Mesh(new T.PlaneGeometry(.34,.34),new T.MeshBasicMaterial({color:new T.Color(8,4,3)}));
      scene.add(light);
      const post=createFoundryPost(renderer,scene,camera);
      if(!post.preparePost)throw Error('HDR is required for the postprocessing pixel check');
      const gl=renderer.getContext();
      function image(){
        post.render(true);
        const pixels=new Uint8Array(96*96*4);
        gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      }
      try{
        const cold=image();
        await post.preparePost();
        const warm=image();
        post.setBloomEnabled(false);
        const plain=image();
        let changed=0,bloomPixels=0;
        for(let i=0;i<warm.length;i++){
          if(warm[i]!==cold[i])changed++;
          if(i%4===0&&warm[i]>plain[i])bloomPixels++;
        }
        return {changed,bloomPixels,pixels:96*96};
      }finally{
        post.dispose();light.geometry.dispose();light.material.dispose();renderer.dispose();
      }
    })()`,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    const postPixels=response.result.value;
    assert.equal(postPixels.changed,0);
    assert(postPixels.bloomPixels>100);
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,postPixels,errors},null,2));
  }else if(checkHitAnimations){
    const response=await send('Runtime.evaluate',{expression:`(async()=>{
      const {FROG_HIT_ANIMATION_URL,loadAnimatedModel}=await import('/src/assets.js');
      const url='/models/characters/frog.glb?v=welded-lip-2';
      const fresh=await loadAnimatedModel(url);
      const baked=await loadAnimatedModel(url,FROG_HIT_ANIMATION_URL);
      const clips=[];
      for(const name of ['HitRecoil','HitSit','HitLaunch']){
        const a=fresh.actions[name].getClip(),b=baked.actions[name].getClip();
        let maxDelta=0, samples=0;
        if(a.duration!==b.duration||a.tracks.length!==b.tracks.length)throw Error(name+' has different tracks or duration');
        for(let i=0;i<a.tracks.length;i++){
          const x=a.tracks[i],y=b.tracks[i];
          if(x.name!==y.name||x.getInterpolation()!==y.getInterpolation()||x.times.length!==y.times.length||x.values.length!==y.values.length)
            throw Error(name+' has a different track layout');
          for(let j=0;j<x.times.length;j++)if(x.times[j]!==y.times[j])throw Error(name+' changed a keyframe time');
          for(let j=0;j<x.values.length;j++)maxDelta=Math.max(maxDelta,Math.abs(x.values[j]-y.values[j]));
          samples+=x.values.length;
        }
        clips.push({name, tracks:a.tracks.length, samples, maxDelta});
      }
      return {fresh:fresh.bakedHitClips,baked:baked.bakedHitClips,clips};
    })()`,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    const hitAnimations=response.result.value;
    assert.equal(hitAnimations.fresh,false);
    assert.equal(hitAnimations.baked,true);
    assert(hitAnimations.clips.every(clip=>clip.maxDelta<1e-6));
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,hitAnimations,errors},null,2));
  }else if(checkReflections){
    const response=await send('Runtime.evaluate',{expression:`(async()=>{
      const profile=window.naiwaProfile;
      const change=(key,value)=>{
        const control=document.querySelector('[data-setting='+key+']');
        control.value=value;
        control.dispatchEvent(new Event('change',{bubbles:true}));
      };
      const select=async(lighting,quality,size)=>{
        change('lightingQuality',lighting);
        change('reflectionQuality',quality);
        const deadline=performance.now()+15000;
        while(profile.foundryReflection().key!==lighting+':'+size){
          if(performance.now()>deadline)throw Error('Reflection setting did not take effect');
          await new Promise(requestAnimationFrame);
        }
        const info=profile.foundryReflection();
        const pixels=await profile.readFoundryReflection();
        const colors=new Set();
        for(let i=0;i<pixels.length;i+=64)colors.add(pixels[i]);
        return {...info,values:pixels.length,colors:colors.size,textures:profile.snapshot().summary.textures.p50};
      };
      const actual=await profile.readFoundryReflection();
      const raw=await fetch('/textures/foundry/probe-high.bin.gz');
      const buffer=raw.headers.get('Content-Encoding')?.includes('gzip')?await raw.arrayBuffer()
        :await new Response(raw.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const expected=new Uint16Array(buffer);
      let differences=0,maxDifference=0;
      for(let i=0;i<expected.length;i++){
        const distance=Math.abs(actual[i]-expected[i]);
        if(distance>0)differences++;
        maxDifference=Math.max(maxDifference,distance);
      }
      profile.start('cinderWarden');
      const settings=[];
      for(const [lighting,quality,size] of [['low','low',64],['medium','medium',128],['high','high',256],
        ['low','high',256],['high','low',64],['high','high',256]]){
        profile.reset();
        settings.push(await select(lighting,quality,size));
      }
      return {settings,values:actual.length,differences,maxDifference};
    })()`,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    const reflections=response.result.value;
    assert.equal(reflections.values,256*256*6*4);
    assert(reflections.maxDifference<=1);
    assert(reflections.settings.every(report=>report.source==='baked'&&report.filtered&&report.colors>32));
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,reflections,errors},null,2));
  }else if(startupOnly){
    const warmup=await evaluate("document.querySelector('#scene').dataset.warmup");
    const startup=await evaluate('window.measureStartup()');
    if(missingReflection)assert.equal(startup.foundryReflection.source,'capture');
    if(missingHitAnimations)assert.equal(startup.bakedHitClips,false);
    if(noParallelCompile)assert.equal(startup.parallelShaderCompile,false);
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({url,startupMs,startupMetrics,warmup,progress,phases,...startup,errors},null,2));
  }else if(checkMovement){
    const response=await send('Runtime.evaluate',{expression:`(async()=>{
      const profile=window.naiwaProfile;
      const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
      const after=async ms=>{
        const end=performance.now()+ms;
        do{await new Promise(requestAnimationFrame);}while(performance.now()<end);
        return profile.movementState();
      };
      profile.start('practice');
      key('KeyW',true);await after(235);
      key('ShiftLeft',true);
      const early=await after(40),late=await after(75),full=await after(125);
      key('ShiftLeft',false);
      const longRelease=profile.movementState();
      profile.start('practice');
      key('KeyW',true);await after(235);
      key('ShiftLeft',true);await after(95);key('ShiftLeft',false);
      const movingTap=profile.movementState();
      profile.start('practice');
      key('KeyW',true);key('ShiftRight',true);
      const startupRamp=await after(239);
      key('ShiftRight',false);
      const startupTap=profile.movementState();
      profile.start('practice');
      key('ShiftRight',true);const stationary=await after(90);key('ShiftRight',false);
      const stationaryTap=profile.movementState();
      profile.start('cinderWarden');
      const spawn=profile.movementState();
      await after(40);
      return {early,late,full,longRelease,movingTap,startupRamp,startupTap,stationary,stationaryTap,spawn};
    })()`,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    const result=response.result.value;
    assert(result.early.velocity>1.2&&result.early.velocity<result.late.velocity);
    assert(result.late.velocity<2.8);
    assert(Math.abs(result.full.velocity-2.8)<1e-6);
    assert.equal(result.full.action,'Run');
    assert(!result.longRelease.dodge);
    assert(result.movingTap.dodge&&result.startupTap.dodge&&result.stationaryTap.dodge);
    assert(result.startupRamp.velocity>1.2&&result.startupRamp.velocity<2.8);
    assert.equal(result.startupRamp.action,'Walk');
    assert.equal(result.stationary.velocity,0);
    assert.deepEqual(result.spawn.player,{x:7,z:-3});
    assert.equal(result.spawn.enemy.x,0);
    assert.equal(result.spawn.enemy.z,0);
    assert.equal(result.spawn.yaw,result.spawn.heading);
    assert(Math.abs(result.spawn.heading-Math.atan2(-7,3))<1e-9);
    assert(Math.abs(result.spawn.enemy.heading-Math.atan2(7,-3))<1e-9);
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,movement:result,errors},null,2));
  }else if(process.argv.includes('--check-ascension')){
    const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
    const shot=async name=>{
      await wait(320);
      const image=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
      await writeFile(output+'-'+name+'.jpg',Buffer.from(image.data,'base64'));
    };
    await click('#home-new-game');await click('#home-random-game');
    const rank=()=>evaluate("document.querySelector('#rank-number').textContent");
    assert(await evaluate("document.querySelector('#rank-dialog').open && document.querySelector('#run-class-screen').hidden"));
    assert.equal(await rank(),'0');
    await shot('zero');
    assert.equal(await evaluate("document.querySelectorAll('#rank-list li').length"),6);
    assert(!await evaluate("document.querySelector('#rank-list').textContent.includes('休息')"));
    for(let i=1;i<=5;i++){
      await click('#rank-dialog .rank-next');
      assert.equal(await rank(),String(i));
      assert.equal(await evaluate("document.querySelector('#rank-health').textContent"),'+'+i*20+'%');
    }
    await shot('rules');
    await click('#rank-confirm');
    assert(await evaluate("JSON.parse(localStorage.getItem('milk-heroes-settings')).ascension===5"));
    await click('.run-class-card button');
    await shot('class');
    await click('#run-class-detail-close');
    await evaluate("document.querySelector('#run-class-back').focus()");
    const escape=async()=>{
      for(const type of ['rawKeyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    };
    await escape();
    assert(await evaluate("document.querySelector('#rank-dialog').open && !document.querySelector('#settings-dialog').open"));
    await click('#rank-close');await click('#new-game-cancel');
    await click('#home-new-game');await click('#home-custom-game');
    await evaluate("document.querySelector('#custom-game-seed').value='012345678';document.querySelector('#custom-game-form').requestSubmit()");
    assert(await evaluate("document.querySelector('#rank-dialog').open"));
    await click('#rank-close');await click('#new-game-cancel');
    await click('#home-arena');await click('#home-samurai');
    assert(await evaluate("!document.querySelector('#arena-rank').hidden&&document.querySelector('#arena-rank .rank-next').disabled"));
    await click('#arena-rank .rank-prev');await shot('arena');
    assert(await evaluate("document.querySelector('.assembly-surface').getBoundingClientRect().bottom<=document.querySelector('.equipment-layout').getBoundingClientRect().bottom+1"));
    assert.equal(await evaluate("document.querySelector('#arena-rank .rank-rule').innerText"),'商店涨价，事件变差，战利品更差');
    for(let i=0;i<4;i++)await click('#arena-rank .rank-prev');
    await click('#equipment-stats');
    assert(await evaluate("document.querySelector('#equipment-detail').open&&document.querySelector('#equipment-detail-list').textContent.includes('8 / 8')"));
    await shot('stats');
    await click('#equipment-detail-close');
    await click('#equipment-talents');
    assert(await evaluate("document.querySelector('#equipment-detail').open&&document.querySelector('#equipment-detail-list').textContent.includes('暂无天赋')"));
    await click('#equipment-detail-close');
    for(let i=0;i<4;i++)await click('#arena-rank .rank-next');
    await click('#equipment-stats');
    assert(await evaluate("document.querySelector('#equipment-detail-list').textContent.includes('4 / 4')"));
    await click('#equipment-detail-close');
    await click('#equipment-start');
    await wait(950);await click('#settings-open');
    assert.equal(await evaluate("document.querySelector('#settings-rank').textContent"),'进阶 4');
    await click('#settings-rank');await shot('settings');
    await click('#rank-list li:nth-child(2) button');await escape();
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('dialog[open]'),d=>d.id)"),['settings-dialog']);
    await click('#settings-rank');assert.equal(await rank(),'4');
    await click('#rank-list li:nth-child(3) button');await click('#rank-confirm');
    assert(await evaluate("document.querySelector('#settings-rank').textContent.includes('下局 2')"));
    await click('#return-home');
    await click('#home-settings');await click('#settings-rank');
    assert.equal(await rank(),'2');
    await click('#rank-list li:nth-child(5) button');await click('#rank-confirm');
    await click('#settings-close');
    const oldPage=await evaluate('performance.timeOrigin');
    await send('Page.reload');
    await until(async()=>{
      try{return await evaluate("performance.timeOrigin!=="+oldPage+"&&document.querySelector('#home-practice')?.disabled===false");}
      catch(error){if(!/context|navigat/i.test(error.message))throw error;return false;}
    },150000);
    await click('#home-new-game');await click('#home-random-game');
    assert.equal(await rank(),'4');
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,errors,ascension:true},null,2));
  }else if(process.argv.includes('--check-rooms')){
    const click=s=>evaluate('document.querySelector('+JSON.stringify(s)+').click()');
    const shot=async suffix=>{
      await wait(220);
      const picture=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
      await writeFile(output+'-'+suffix+'.png',Buffer.from(picture.data,'base64'));
    };
    await click('#home-wardrobe');
    const draftName=()=>evaluate("document.getElementById('look-nickname').value");
    assert.equal(await draftName(),'奶蛙');
    await shot('nickname');
    await evaluate("document.getElementById('look-nickname').value='取消改名'");
    await click('#wardrobe-cancel');
    await click('#home-wardrobe');
    assert.equal(await draftName(),'奶蛙');
    await evaluate("document.getElementById('look-nickname').value='  试衣蛙  '");
    await click('#wardrobe-save');
    await click('#character-reveal button');
    assert(await evaluate("['home-nickname','run-nickname'].every(id=>document.getElementById(id).textContent==='试衣蛙')&&document.getElementById('player-nickname').value==='试衣蛙'"));
    await click('#home-wardrobe');
    assert.equal(await draftName(),'试衣蛙');
    await evaluate("document.getElementById('look-nickname').value='  '");
    await click('#wardrobe-save');
    await click('#character-reveal button');
    assert.equal(await evaluate("JSON.parse(localStorage.getItem('milk-heroes-settings')).nickname"),'奶蛙');
    await click('#home-wardrobe');await click('#edit-clothes');
    for(const [i,name] of ['plum','water','rage'].entries()){
      await click('#wardrobe-items [data-id="'+name+'"]');
      await click('#outfit-slots>div:nth-child('+(i+1)+') button:last-child');
    }
    await click('#wardrobe-cancel');
    await click('#home-wardrobe');await click('#look-slots button:nth-child(2)');
    await click('#skin-colors button:nth-child(4)');await click('#edit-clothes');
    await click('#outfit-slots>div:first-child button:first-child');
    assert.equal(await evaluate("document.querySelector('#skin-colors [aria-pressed=true]').title"),'青梅');
    assert.equal(await evaluate("document.querySelector('#wardrobe-name').textContent"),'绯梅');
    await shot('outfits');
    assert(await evaluate("document.getElementById('wardrobe-save').getBoundingClientRect().bottom<=document.getElementById('wardrobe').getBoundingClientRect().bottom"));
    await click('#wardrobe-cancel');
    await click('#home-settings');await click('#developer-mode>summary');await click('#developer-enabled');
    await click('#developer-controls details summary');await click('#developer-jump summary');
    await click('#settings-close');await wait(180);await click('#home-settings');
    assert(await evaluate("!document.querySelector('.developer-field[open],.developer-field details[open],#developer-enabled:checked')"));
    await click('#developer-mode summary');await click('#developer-jump summary');
    await evaluate(`(()=>{
      const jumps=document.getElementById('developer-jump-target');
      jumps.value=[...jumps.options].find(o=>o.textContent==='巡山人的遗图').value;
      document.getElementById('developer-jump-go').click();
    })()`);
    const key=(c,type)=>send('Input.dispatchKeyEvent',{type,code:'Key'+c,key:c.toLowerCase(),windowsVirtualKeyCode:c.charCodeAt(0)});
    const press=async c=>{await key(c,'rawKeyDown');await key(c,'keyUp');};
    const visible=()=>evaluate("document.querySelector('#victory-minimap').getBoundingClientRect().width>0&&!!document.querySelector('#victory-minimap .room-current')");
    await until(visible,5000);
    await key('W','rawKeyDown');
    await until(()=>evaluate("document.querySelector('.journey-hud .interaction-prompt')?.textContent.includes('查看事件')"),10000);
    await key('W','keyUp');await press('E');
    await until(()=>evaluate("document.querySelector('#run-event-dialog').open"),5000);
    assert(await visible());
    assert.equal(await evaluate("document.querySelectorAll('#run-event-dialog .guided').length"),4);
    await shot('event');
    await press('M');assert(await evaluate("document.querySelector('.run-map-preview').open"));
    await press('M');assert(await visible());
    await click('.run-event-options button:nth-child(2)');
    await click('.run-event-confirm');
    assert(await visible());await shot('gates');
    await click('#victory-minimap');await click('#run-view-map');assert(await visible());
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({errors,wardrobe:true,survey:true,exit:true},null,2));
  }else if(process.argv.includes('--check-looks')){
    const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
    const shot=async name=>{
      await wait(320);
      const picture=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
      await writeFile(output+'-'+name+'.png',Buffer.from(picture.data,'base64'));
    };
    const ui=()=>evaluate(`({
      open:document.getElementById('wardrobe').open,
      eye:document.getElementById('face-eyes').value,
      skin:document.querySelector('#skin-colors [aria-pressed=true]').title,
      look:document.querySelector('#look-slots [aria-pressed=true]').textContent,
      reveal:document.getElementById('character-reveal').open
    })`);
    await click('#home-wardrobe');
    await shot('before');
    await click('#look-slots button:nth-child(2)');
    await click('#skin-colors button:nth-child(5)');
    await click('#blush-colors button:nth-child(2)');
    await evaluate(`(()=>{
      for(const [key,value] of Object.entries({eyes:85,spacing:-43,mouth:64,width:52})){
        const field=document.getElementById('face-'+key);
        field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));
      }
    })()`);
    await shot('after');
    await click('#edit-clothes');
    await click('#wardrobe-items [data-id="plum"]');
    await shot('clothes');
    await click('#wardrobe-save');
    assert((await ui()).reveal);
    await click('#character-reveal button');
    await click('#home-wardrobe');
    const saved=await ui();
    assert.equal(saved.eye,'85');assert.equal(saved.skin,'薄荷');
    await click('#look-slots button:first-child');
    assert.equal((await ui()).eye,'0');
    await click('#face-reset');
    await click('#wardrobe-cancel');
    await click('#home-new-game');await click('#home-random-game');await click('#rank-confirm');
    await click('.run-class-card button');
    await shot('class');
    await click('#run-class-detail-confirm');
    assert.deepEqual(await ui(),saved);
    assert(await evaluate("document.querySelector('#wardrobe-cancel').hidden && document.querySelector('#wardrobe-save').textContent==='开始战斗'"));
    await evaluate("document.querySelector('#wardrobe').close()");
    assert(await evaluate("document.getElementById('run-class-detail').open"));
    await click('#run-class-detail-close');await click('#run-class-back');await click('#rank-close');await click('#new-game-cancel');
    await click('#home-arena');
    await evaluate("[...document.querySelectorAll('#arena-encounters button')].find(el=>el.textContent==='镰足螳').click()");
    await click('#arena-customize');assert.deepEqual(await ui(),saved);
    await click('#wardrobe-cancel');await click('#equipment-start');
    await shot('arena');
    const data=await evaluate("JSON.parse(localStorage.getItem('milk-heroes-looks-v1'))");
    assert.equal(data.active,1);assert.equal(data.profiles[1].clothes.head,'plum');
    assert(await evaluate("document.getElementById('home-screen').hidden"));
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({saved,data,errors},null,2));
  }else if(process.argv.includes('--check-mooncave')){
    await evaluate(`(()=>{
      document.getElementById('home-arena').click();
      const options=[...document.querySelectorAll('#arena-encounters button')];
      options.find(el=>el.textContent==='镰足螳').click();
      document.getElementById('equipment-start').click();
      window.naiwaProfile.reset();
    })()`);
    await until(()=>evaluate("document.getElementById('home-screen').hidden"),5000);
    await wait(340);
    const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    await writeFile(output+'.png',Buffer.from(shot.data,'base64'));
    await wait(5500);
    const report=await evaluate('window.naiwaProfile.snapshot()');
    await writeFile(output,JSON.stringify({report,errors},null,2));
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--check-characters')){
    // Isolated browser profile, fresh game only. Don't touch a real save.
    const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
    const opened=()=>evaluate("document.querySelector('#character-reveal').open");
    const snap=async label=>{
      const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
      await writeFile('output/character-'+label+'.png',Buffer.from(shot.data,'base64'));
    };
    await send('Input.dispatchKeyEvent',{type:'rawKeyDown',code:'Space',key:' ',windowsVirtualKeyCode:32});
    await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Space',key:' ',windowsVirtualKeyCode:32});
    await click('#home-new-game');await click('#home-random-game');await click('#rank-confirm');
    const ids=await evaluate("Array.from(document.querySelectorAll('.run-class-card'),e=>e.dataset.class)");
    assert.equal(ids.length,9);
    for(const id of ids){
      await click('[data-class="'+id+'"] button');
      await wait(130);
      await click('#run-class-detail-confirm');
      assert(await evaluate("document.querySelector('#wardrobe').open && document.querySelector('#profession-outfit').ariaPressed==='true'"));
      if(id===ids[0]){
        assert.equal(await evaluate("document.querySelector('#look-nickname').value"),'奶蛙');
        await evaluate("document.querySelector('#look-nickname').value='雷池小蛙'");
        await snap('edit');
        await click('#edit-clothes');
        await click('#wardrobe-items [data-id="plum"]');
        assert(await evaluate("document.querySelector('#profession-outfit').ariaPressed==='false'"));
        await click('#profession-outfit');
        await wait(220);await snap('outfit');
      }
      // Time the dialog itself. A slow GPU screenshot may finish after it closes.
      await evaluate(`(()=>{
        const dialog=document.querySelector('#character-reveal');
        window.revealDuration=0;
        const start=performance.now();
        dialog.addEventListener('close',()=>{window.revealDuration=performance.now()-start;},{once:true});
      })()`);
      await click('#wardrobe-save');
      assert(await evaluate("JSON.parse(localStorage.getItem('milk-heroes-looks-v1')).profiles[0].clothes===null"));
      assert.equal(await evaluate("document.querySelector('#home-nickname').textContent"),'雷池小蛙');
      assert(await opened(),id+' did not open');
      await until(()=>evaluate("document.querySelector('#character-reveal strong').style.opacity==='1'"),5000);
      assert(await evaluate("document.querySelector('#character-reveal strong').textContent===document.querySelector('#run-class-detail-title').textContent"));
      if(id==='metal'){
        await wait(240);await snap('back');
        await wait(620);await snap('glow');
      }else if(id==='rage'){
        await wait(250);await click('#character-reveal button');
      }else{
        await wait(1150);await snap(id);
      }
      await until(async()=>!(await opened()),5000);
      if(id!=='rage')assert(await until(()=>evaluate('window.revealDuration'),2000)>=1490,id+' ended early');
      assert(await evaluate("document.querySelector('#app').classList.contains('on-journey')"));
      await click('.journey-hud button');
    }
    await click('#run-class-back');await click('#rank-close');await click('#new-game-cancel');
    await click('#home-wardrobe');await click('#edit-clothes');await click('#wardrobe-items [data-id="plum"]');
    await click('#wardrobe-save');
    assert(await opened());
    await wait(1640);await snap('wardrobe');
    await until(async()=>!(await opened()),5000);
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({ids,errors},null,2));
  }else if(checkBattleEscape){
    await evaluate(`(()=>{
      window.scoreEvents=[];
      window.gainTargets=[];
      const ramp=AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime=function(value){
        window.gainTargets.push({param:this,value});
        return ramp.apply(this,arguments);
      };
      for(const op of ['start','stop']){
        const proto=AudioBufferSourceNode.prototype,original=proto[op];
        proto[op]=function(at,offset,...rest){
          if(this.loop&&this.loopEnd>0)window.scoreEvents.push({op,at,offset,now:this.context.currentTime});
          return original.apply(this,arguments);
        };
      }
    })()`);
    await send('Page.bringToFront');
    await evaluate("window.naiwaProfile.start('practice')");
    const state=()=>evaluate(`({locked:document.pointerLockElement===document.getElementById('scene'),
      menu:document.getElementById('settings-dialog').open,time:window.naiwaProfile.encounterState().time})`);
    const pressEscape=async()=>{
      const key={key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27};
      await send('Input.dispatchKeyEvent',{...key,type:'rawKeyDown'});
      await send('Input.dispatchKeyEvent',{...key,type:'keyUp'});
    };
    const lockMouse=async()=>{
      const click={x:210,y:360,button:'left',clickCount:1};
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:click.x,y:click.y});
      await send('Input.dispatchMouseEvent',{...click,type:'mousePressed',buttons:1});
      await send('Input.dispatchMouseEvent',{...click,type:'mouseReleased',buttons:0});
      await until(()=>evaluate("document.pointerLockElement===document.getElementById('scene')&&document.body.classList.contains('combat-pointer-locked')&&document.hasFocus()"),8000);
    };
    await lockMouse();
    await until(()=>evaluate('window.scoreEvents.some(e=>e.op==="start")'),5000);
    await wait(300);
    await pressEscape();
    const first=await until(async()=>{const s=await state();return s.menu&&!s.locked&&s;},5000);
    const nickname=await evaluate(`(()=>{
      const field=document.getElementById('player-nickname');
      field.focus();field.value='  雷谷旅人  ';
      field.dispatchEvent(new Event('change',{bubbles:true}));
      return [document.getElementById('home-nickname').textContent,document.getElementById('run-nickname').textContent,
        JSON.parse(localStorage.getItem('milk-heroes-settings')).nickname];
    })()`);
    assert.deepEqual(nickname,['雷谷旅人','雷谷旅人','雷谷旅人']);
    const preview=await evaluate(`(()=>{
      const field=document.querySelector('[data-setting="musicVolume"]');
      field.value=.37;
      for(const event of ['input','change'])field.dispatchEvent(new Event(event,{bubbles:true}));
      const duck=window.gainTargets.find(e=>e.value===.065).param;
      return window.gainTargets.filter(e=>e.param===duck).at(-1).value;
    })()`);
    assert.equal(preview,1);
    await wait(1700);
    assert.equal((await state()).time,first.time,'Battle still advanced while paused');
    await pressEscape();
    await until(async()=>!(await state()).menu,5000);
    await until(async()=>(await state()).time>first.time,5000);
    await wait(1200);
    const music=await evaluate('window.scoreEvents');
    assert.deepEqual(music.map(e=>e.op),['start']);
    const gains=await evaluate(`(()=>{
      const duck=window.gainTargets.find(e=>e.value===.065);
      return window.gainTargets.filter(e=>e.param===duck?.param).map(e=>e.value);
    })()`);
    assert.deepEqual(gains.slice(-4),[.065,1,.065,1]);
    await lockMouse();
    // Exercise the path where the browser swallows the Escape key event.
    await evaluate('document.exitPointerLock()');
    const nativeRelease=await until(async()=>{const s=await state();return s.menu&&!s.locked&&s;},5000);
    await evaluate("document.getElementById('settings-close').click()");
    await until(async()=>!(await state()).menu,5000);
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({first,nativeRelease,music,gains,errors},null,2));
  }else if(checkStonekeeper){
    await evaluate(`(()=>{
      document.getElementById('home-settings').click();
      const select=document.getElementById('developer-jump-target');
      select.value=[...select.options].find(option=>option.textContent==='石槌守卫').value;
      document.getElementById('developer-jump-go').click();
      const start=document.getElementById('equipment-start');
      if(start.hidden||start.disabled)throw Error('Stonekeeper equipment confirmation unavailable');
      start.click();
    })()`);
    const status=()=>evaluate('window.naiwaProfile.encounterState()');
    const intro=await until(async()=>{const s=await status();return s.mode==='stonekeeper'&&s.rigged&&s;});
    assert(intro.stonePlatform&&!intro.foundry&&!intro.standard);
    const windup=await until(async()=>{const s=await status();return s.state==='windup'&&s.motion==='sweep'&&s.elapsed>.45&&s.elapsed<1.2&&s;});
    const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    await writeFile('output/stonekeeper-arena.png',Buffer.from(shot.data,'base64'));
    const smash=await until(async()=>{const s=await status();return s.state==='windup'&&s.motion==='smash'&&s.elapsed>.65&&s.elapsed<1.2&&s;});
    const hammerShot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    await writeFile('output/stonekeeper-smash.png',Buffer.from(hammerShot.data,'base64'));
    const stun=await until(async()=>{const s=await status();return s.motion==='smash'&&s.hitResolved&&s.playerAction==='HitRecoil'&&s;},5000);
    assert(Math.abs(stun.hitDuration-1)<1e-9);
    const quake=await until(async()=>{const s=await status();return s.motion==='quake'&&s.hitResolved&&s;});
    await evaluate("window.naiwaProfile.start('practice')");
    const practice=await status();
    assert.equal(practice.mode,'practice');
    assert(!practice.stonePlatform);
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,intro,windup,smash,stun,quake,practice,errors},null,2));
  }else if(checkScenes){
    const response=await send('Runtime.evaluate',{expression:`(async()=>{
      const p=window.naiwaProfile,reports={};
      const frames=async count=>{for(let i=0;i<count;i++)await new Promise(requestAnimationFrame);};
      for(const mode of ['practice','mirrorGuard','samurai','cinderWarden','stonekeeper']){
        p.start(mode);p.reset();await frames(90);
        reports[mode]=p.snapshot(true);
        const state=p.encounterState();
        if(state.sunShadows!==(mode!=='cinderWarden'))throw Error('Unexpected sun shadow state in '+mode);
      }
      return reports;
    })()`,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    const scenes=response.result.value;
    assert(Object.values(scenes).every(report=>report.count>=60));
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,startupMetrics,progress,phases,scenes,errors},null,2));
  }else if(checkPooledEffects){
    const response=await send('Runtime.evaluate',{expression:`(async()=>{
      const p=window.naiwaProfile;
      const frames=async count=>{for(let i=0;i<count;i++)await new Promise(requestAnimationFrame);};
      p.start('spitter');
      await frames(10);p.reset();await frames(4);
      const launched=p.launchProjectile();
      await frames(4);
      const projectileRendered=p.effectState().projectileVisible;
      await frames(30);
      const projectile=p.snapshot(true);
      p.start('practice');
      await frames(10);p.reset();await frames(4);
      const accepted=p.drinkPotion();
      await frames(4);
      const duringDrink=p.effectState();
      for(let i=0;i<600&&p.effectState().drinking;i++)await frames(1);
      await frames(2);
      return {launched,projectileRendered,projectile,accepted,duringDrink,
        afterDrink:p.effectState(),drink:p.snapshot(true)};
    })()`,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description);
    const effects=response.result.value;
    assert(effects.launched&&effects.projectileRendered);
    assert(effects.accepted&&effects.duringDrink.potionVisible&&effects.duringDrink.drinking);
    assert(!effects.afterDrink.potionVisible&&!effects.afterDrink.drinking);
    assert(effects.afterDrink.health>effects.duringDrink.health);
    for(const sample of [effects.projectile,effects.drink]){
      const programs=sample.frames[0][sample.columns.indexOf('programs')];
      assert.equal(sample.summary.programs.max,programs,'Effect compiled a shader on first use');
    }
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,startupMetrics,effects,errors},null,2));
  }else if(checkEffects){
    const effects={};
    for(const mode of ['practice','cinderWarden']){
      await evaluate(`window.naiwaProfile.start('${mode}');window.naiwaProfile.reset()`);
      await until(async()=> (await evaluate('window.naiwaProfile.snapshot()')).count>=90);
      const timings=await send('Runtime.evaluate',{expression:`(async()=>{
        const p=window.naiwaProfile;
        const frames=async count=>{for(let i=0;i<count;i++)await new Promise(requestAnimationFrame);};
        p.reset();await frames(4);
        p.grantCounter();await frames(90);
        const guard=p.snapshot(true);
        p.reset();await frames(4);
        p.absorbCounter();await frames(150);
        return {guard,absorption:p.snapshot(true)};
      })()`,awaitPromise:true,returnByValue:true});
      if(timings.exceptionDetails)throw Error(timings.exceptionDetails.exception?.description);
      effects[mode]=timings.result.value;
    }
    assert.deepEqual(errors,[]);
    await writeFile(output,JSON.stringify({startupMs,startupMetrics,effects,errors},null,2));
  }else{
  await evaluate(`(() => {
    const supported = PerformanceObserver.supportedEntryTypes.includes('longtask');
    window.foundryLongTasks = {supported,entries:[]};
    if(supported) new PerformanceObserver(list => {
      for(const {startTime,duration} of list.getEntries()){
        const entries=window.foundryLongTasks.entries;
        if(entries.length<256)entries.push({startTime,duration});
      }
    }).observe({type:'longtask'});
  })()`);
  if(fixedFoundry){
    await evaluate(`{
      const select=document.querySelector('[data-setting="resolution"]');
      select.value='1280x720';
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }`);
  }
  async function sample(){
    if(fixedFoundry){
      await wait(1800);
      await evaluate('window.naiwaProfile.reset()');
      await wait(6000);
      const report=await evaluate('window.naiwaProfile.snapshot(true)');
      assert.equal(report.width,1280);assert.equal(report.height,720);
      const index=report.columns.indexOf('frameMs');
      const frames=report.frames.map(row=>row[index]).filter(Number.isFinite);
      assert(frames.length>0);
      report.meanFps=1000*frames.length/frames.reduce((a,b)=>a+b,0);
      console.log('FPS',report.meanFps.toFixed(1),'P95',report.summary.frameMs.p95.toFixed(2));
      return report;
    }
    return until(async()=>{
      const report=await evaluate('window.naiwaProfile.snapshot()');
      return report.count>=120&&report;
    });
  }
  await evaluate("window.naiwaProfile.start('cinderWarden');window.naiwaProfile.reset()");
  const dry=await sample();
  await evaluate('window.naiwaProfile.breakValves(4);window.naiwaProfile.setValveDuration(20);window.naiwaProfile.reset()');
  const wet=await sample();
  assert.equal(dry.summary.waterSteps.max,0);
  assert(wet.summary.waterSteps.max>0);
  if(process.argv.includes('--capture-flow')){
   const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
   await writeFile(fixedFoundry?output+'.png':'output/foundry-flow.png',Buffer.from(shot.data,'base64'));
  }
  assert.deepEqual(errors,[]);
  const longTasks=await evaluate('window.foundryLongTasks');
  await writeFile(output,JSON.stringify({startupMs,startupMetrics,progress,dry,wet,longTasks,errors},null,2));
  }
}catch(error){
  await writeFile(process.argv.includes('--quench')?output+'.failure.json':output,JSON.stringify({error:error.stack,readiness,errors},null,2));
  process.exitCode=1;
}finally{
  socket?.close();
  if(child.exitCode===null)child.kill();
  // Only discard this invocation's isolated Edge profile, never the report.
  if(!process.argv.includes('--keep-profile')){
    try{await rm(profileDir,{recursive:true,force:true,maxRetries:6,retryDelay:250});}
    catch(error){console.warn('Could not remove temporary Edge profile',profileDir,error.message);}
  }
}
