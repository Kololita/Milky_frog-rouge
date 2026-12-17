// Run the real reward and assembly dialogs in the Edge harness's disposable profile.
if(typeof window==='undefined'){
 process.env.NAIWA_EDGE_REPORT??='output/reward-confirmation.json';
 process.argv.push('--check-reward-confirmation');
 await import('./verify-foundry-edge.mjs');
}

export async function checkRewardConfirmation(){
 const {RunProgress}=await import('../src/run-map.js');
 const {createRunUI}=await import('../src/run-ui.js');
 const {createEquipmentMenu}=await import('../src/equipment.js');
 const frame=document.createElement('iframe');
 document.body.append(frame);
 try{
  const doc=frame.contentDocument;
  doc.body.innerHTML=document.body.innerHTML;
  doc.querySelectorAll('iframe,script').forEach(el=>el.remove());
  const menu=createEquipmentMenu(doc,frame.contentWindow);
  let awards=0;
  const ui=createRunUI(doc,{
   onNew:(_,run)=>menu.startRun(run.startingAssembly,run.inventory),
   award:(item,roll,upgrade)=>{awards++;menu.grant(item.id,roll,upgrade);},
   openInventory:()=>menu.open()
  });
  const run=new RunProgress(42);
  run.select(run.available()[0].id);
  run.begin();
  run.finish(true,1,{aftermath:true});
  run.openAftermath();
  ui.resume({run:run.snapshot()});
  ui.tick({});
  const confirm=doc.getElementById('loot-confirm');
  const check=(value,label)=>{if(!value)throw Error(label);};
  const before=menu.ownedIds;
  check(doc.getElementById('loot-dialog').open&&confirm.disabled,'Unselected reward');
  doc.getElementById('loot-choices').firstElementChild.click();
  check(!confirm.disabled&&ui.run.status==='reward'&&!awards&&menu.ownedIds.length===before.length,'Early grant');
  doc.getElementById('run-view-inventory').click();
  check(menu.opened,'Nested inventory');
  menu.close();
  check(ui.run.status==='reward'&&!confirm.disabled,'Selection after inventory');
  const id=ui.run.lootChoices[0];
  confirm.click();
  check(ui.run.status==='victory'&&ui.run.aftermath.stage==='claimed','Reward completion');
  confirm.dispatchEvent(new MouseEvent('click'));
  check(awards===1&&menu.ownedIds.length===before.length+1&&menu.ownedIds.includes(id)&&ui.run.inventory.includes(id),'Single grant');
  return id;
 }finally{frame.remove();}
}
