const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');

app.whenReady().then(async()=>{
 const window=new BrowserWindow({width:1280,height:800,show:false,webPreferences:{backgroundThrottling:false,partition:'verify-web'}});
 const errors=[];
 window.webContents.on('did-fail-load',(_event,code,description,url,mainFrame)=>{
  if(mainFrame)errors.push(`${url}: ${description} (${code})`);
 });
 window.webContents.on('console-message',details=>{
  if(details.level==='error')errors.push(details.message);
 });
 const evaluate=script=>window.webContents.executeJavaScript(script);
 try{
  await window.loadURL(process.argv[2]??'http://127.0.0.1:5173/');
  const ready=await evaluate(`new Promise(resolve=>{
   const deadline=performance.now()+60000;
   const wait=setInterval(()=>{
    const ready=!document.querySelector('#startup-loading')&&!document.querySelector('#home-screen')?.hidden;
    if(ready||performance.now()>=deadline){clearInterval(wait);resolve(ready);}
   },100);
  })`);
  assert(ready,'Web startup did not complete');
  const result=await evaluate(`(()=>{try{
   const get=id=>document.getElementById(id),click=id=>get(id).click();
   click('home-new-game');click('home-random-game');
   document.querySelector('#run-class-roster [data-class] button').click();
   click('run-class-detail-confirm');click('run-boon-confirm');
   const seed=get('run-seed').textContent;
   click('run-map-zoom-in');
   const zoom=get('run-map-zoom-reset').textContent;
   const markers=get('run-map-tools').querySelectorAll(':scope > button[aria-label]').length;
   document.querySelector('#run-map-canvas .run-node:not(:disabled)').click();
   const equipment=get('equipment-dialog').open;
   const stats=[...get('equipment-effects').querySelectorAll('[data-effect]')].map(row=>row.dataset.effect);
   return {seed,zoom,markers,equipment,stats};
  }catch(error){return {error:error.stack};}})()`);
  assert(!result.error,result.error);
  assert.match(result.seed,/\d{9}/);
  assert.equal(result.zoom,'110%');assert.equal(result.markers,3);
  assert(result.equipment&&result.stats.includes('health')&&result.stats.includes('normal'));
  assert(!result.stats.some(id=>['attackInterval','element','ultimate'].includes(id)));
  assert.deepEqual(errors,[]);
  console.log('Web startup, class selection, map tools, room entry and character panel passed.');
 }catch(error){
  console.error(error,...errors);process.exitCode=1;
 }finally{app.exit(process.exitCode??0);}
});
