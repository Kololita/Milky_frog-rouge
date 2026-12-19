const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

/** Hidden native-window smoke test, using the same packaged page and preload. */
async function verifyRenderer(win,version,errors){
 const evaluate=script=>win.webContents.executeJavaScript(script);
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const until=async(script,timeout=45000)=>{
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){if(await evaluate(script))return;await wait(100);}
  throw new Error(`Desktop check timed out: ${script}, ${await evaluate("document.getElementById('startup-loading')?.textContent?.trim()")}, ${errors.join(', ')}`);
 };
 // Cold GPU shader compilation can outlast the interaction timeout.
 await until('!document.getElementById("home-practice").disabled',150000);
 const title=await evaluate('document.title');assert(title.includes(version));
 await evaluate("document.getElementById('home-coop').click();document.getElementById('duo-host').click()");
 await until("document.getElementById('duo-room-code').textContent.match(/[0-9]{6}/)!==null",10000);
 const port=await evaluate("window.naiwaWindow.startLan()");
 const page=await fetch('http://127.0.0.1:'+port+'/');
 assert(page.ok&&(await page.text()).includes('home-coop'));
 assert(await evaluate("document.getElementById('duo-direct').value.startsWith('NW1-')"));
 await evaluate("document.getElementById('duo-lobby').dispatchEvent(new Event('cancel',{cancelable:true}))");
 await until("document.getElementById('settings-dialog').open&&!document.getElementById('return-home').hidden");
 await evaluate("document.getElementById('return-home').click()");
 await until("!document.getElementById('duo-lobby').open&&!document.getElementById('settings-dialog').open");
 const interactions=process.argv.includes('--verify-wardrobe')
  ?await verifyWardrobe(evaluate)
  :await require('./verify-interactions.cjs').verifyInteractions(win);
 await evaluate('document.getElementById("home-practice").click()');
 await until('document.getElementById("home-screen").hidden');
 // The hidden window may still be compositing its first WebGL frame.
 const reportArg=process.argv.find(x=>x.startsWith('--report='));
 const colors=new Set(),deadline=Date.now()+15000;
 let frame;
 await wait(900);
 do{
  frame=await win.webContents.capturePage();
  const pixels=frame.toBitmap();
  colors.clear();
  for(let i=0;i+4<=pixels.length;i+=4096)colors.add(pixels.readUInt32LE(i));
  if(colors.size>20)break;
  await wait(250);
 }while(Date.now()<deadline);
 if(reportArg)await fs.writeFile(path.join(path.dirname(reportArg.slice(9)),`desktop-${version}-practice.png`),frame.toPNG());
 assert(colors.size>20,'Practice rendered a blank frame');
 await evaluate('document.getElementById("settings-open").click();document.getElementById("return-home").click()');
 await until('!document.getElementById("home-screen").hidden');
 await evaluate('document.getElementById("home-arena").click();document.getElementById("home-samurai").click()');
 await until('document.getElementById("equipment-dialog").open');
 await evaluate('document.getElementById("equipment-start").click()');
 await until('document.getElementById("home-screen").hidden&&!document.getElementById("equipment-dialog").open');
 await wait(900);
 await until('!document.getElementById("boss-hud").hidden && document.getElementById("boss-name").textContent==="武士"');
 assert.equal(await evaluate('Boolean(document.querySelector(".title-card"))'),false);
 const bossFrame=await win.webContents.capturePage();
 if(reportArg)await fs.writeFile(path.join(path.dirname(reportArg.slice(9)),`desktop-${version}-samurai.png`),bossFrame.toPNG());
 assert.deepEqual(errors,[],'Renderer reported errors');
 return {version,title,lanRoomCreated:true,lanGameServed:true,interactions,modelsAndTexturesLoaded:true,practiceRendered:true,frameColors:colors.size,arenaEquipmentAndSamuraiLoaded:true,rendererErrors:errors};
}
// Run twice with the same disposable --verify-data-dir to test a new desktop origin.
async function verifyWardrobe(evaluate){
 assert(process.argv.some(arg=>arg.startsWith('--verify-data-dir=')&&arg.length>18));
 const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
 const saved=await evaluate("window.naiwaSettings.getItem('milk-heroes-looks-v1')");
 await click('#home-wardrobe');
 if(!saved){
  assert.equal(await evaluate("window.naiwaSettings.getItem('milk-heroes-outfits-v1')"),null);
  await click('#look-slots button:nth-child(2)');
  await click('#skin-colors button:nth-child(4)');
  await click('#edit-clothes');
  await click('#wardrobe-items [data-id="plum"]');
  await click('#outfit-slots > div:last-child button:last-child');
  await click('#wardrobe-save');
  await click('#character-reveal button');
  await click('#home-wardrobe');
 }
 assert.equal(await evaluate("document.querySelector('#look-slots button:nth-child(2)').getAttribute('aria-pressed')"),'true');
 assert.equal(await evaluate("document.querySelector('#skin-colors [aria-pressed=true]').title"),'青梅');
 await click('#edit-clothes');
 assert.equal(await evaluate("document.querySelector('#outfit-slots > div:last-child button').disabled"),false);
 await click('#outfit-slots > div:last-child button');
 assert.equal(await evaluate("document.getElementById('wardrobe-name').textContent"),'绯梅');
 await click('#wardrobe-cancel');
 return [saved?'restored saved face and outfit':'saved face and outfit'];
}
module.exports={verifyRenderer};
