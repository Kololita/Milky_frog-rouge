import {SKILL_COOLDOWN} from './skills.js';
import {createGpuDamageLabel} from './gpu-damage-label.js';
import {ENERGY_STATS,RAGE_STATS} from './battle-values.js';
import {Vector3} from 'three';
import {createBuffStatus,setStatusGlyph} from './buff-status.js';
import {EQUIPMENT,equipmentIconUrl} from './equipment.js';
import {keyLabel} from './settings.js';
const integer=value=>Math.floor((Number(value)||0)+1e-8);
const shortcutItems=new Map(EQUIPMENT.filter(item=>item.slot==='skill'||item.slot==='ultimate').map(item=>[item.id,item]));
const shortcutBindings={gold:'Mouse1',skill:'KeyE',ultimate:'KeyF',potion:'KeyH'};
const goldIcon={name:'汲取金光'};

export function createBattleHUD(doc,scene=null) {
  const buffs=createBuffStatus(doc);
  const elements=new Map();const byId=id=>{if(!elements.has(id))elements.set(id,doc.getElementById?.(id));return elements.get(id);};
  const styles=new WeakMap();function style(element,key,value){if(!element)return;let cache=styles.get(element);if(!cache){cache=new Map();styles.set(element,cache);}if(cache.get(key)===value)return;cache.set(key,value);element.style.setProperty(key,value);}
  const hp=byId('player-health'),guard=byId('player-guard'),hpText=byId('health-value'),guardText=byId('guard-value');
  const enemyText=byId('enemy-value'),panel=byId('battle-hud');
  const energyText=byId('energy-value');
  const energyBar=byId('player-energy'),rageFilter=byId('rage-filter');let rageActive;
  const damageNumber=byId('combo-damage'),projected=new Vector3();
  const bossPanel=byId('boss-hud'),bossName=byId('boss-name'),bossFill=byId('boss-health-fill'),bossHint=byId('boss-hint');
  let damageTotal=0,lastDamageAt=-Infinity,lastTime=0,energyFull;
  const hitNumbers=new Map();
  const threatTags=[];
  function showThreat(battle,camera,visible){
    const duo=battle.coop;
    const actors=visible&&duo&&!duo.finished?battle.enemies:null;
    if(!actors&&!threatTags.length)return;
    for(let i=0;i<Math.max(threatTags.length,actors?.length??0);i++){
      const enemy=actors?.[i],target=enemy?.aggro?.id??enemy?.aim;
      let tag=threatTags[i];
      if(!enemy?.alive||target==null||enemy.state==='thrown'||enemy.state==='down'){
        if(tag)tag.hidden=true;
        continue;
      }
      const y=(enemy.uiHeight??1.76)+(enemy.field?enemy.height+.9:0)+(enemy.state==='dazed'?.29:0);
      projected.set(enemy.x,y,enemy.z).project(camera);
      if(Math.abs(projected.x)>1||Math.abs(projected.y)>1||Math.abs(projected.z)>1){
        if(tag)tag.hidden=true;
        continue;
      }
      if(!tag){
        tag=threatTags[i]=doc.createElement('span');tag.className='duo-aggro';
        doc.body.append(tag);
      }
      const mine=target===(duo.host?0:1);
      if(tag.dataset.target!==(mine?'self':'peer')){
        tag.dataset.target=mine?'self':'peer';
        tag.textContent=mine?'你':'队友';
        tag.setAttribute('aria-label','敌人目标为'+tag.textContent);
      }
      tag.hidden=false;
      tag.style.left=((projected.x+1)*50)+'%';
      tag.style.top=((1-projected.y)*50)+'%';
    }
  }
  // Keep a label in the scene during startup shader compilation and reuse it between fights.
  const freeLabels=scene&&damageNumber?[createGpuDamageLabel(scene,doc)]:[];
  function clearHitNumbers(){
    for(const record of hitNumbers.values()){
      if(record.label){
        record.label.mesh.visible=false;
        freeLabels.push(record.label);
      }
      if(record.node&&record.node!==damageNumber)record.node.remove?.();
    }
    hitNumbers.clear();
  }
  const meterValues=new WeakMap();let danger;
  function text(element,value){if(element&&element.textContent!==value)element.textContent=value;}
  function meter(element,value,max) {
    if(!element)return;
    if(meterValues.get(element)===`${value}/${max}`)return;
    meterValues.set(element,`${value}/${max}`);
    style(element,'--fill',`${100*value/max}%`);
    element.setAttribute('aria-valuenow',integer(value));
  }
  const slots=Object.fromEntries(['gold','skill','ultimate'].map(id=>{
    const node=byId(`${id}-shortcut`);
    return [id,{node,img:node?.querySelector?.('img'),key:node?.querySelector?.('kbd')}];
  }));
  const goldGlyph=slots.gold.node?.querySelector?.('span');
  if(goldGlyph)setStatusGlyph(goldGlyph,'gold');
  function renderShortcut(id,item,ready,key){
    const {node,img,key:keyNode}=slots[id];
    if(!node)return;
    const name=item?.name??(id==='skill'?'未装备技能':'未装备大招');
    if(node.title!==name){node.title=name;node.setAttribute('aria-label',name);}
    if(img){
      const src=item&&equipmentIconUrl(item.icon);
      if(src&&img.getAttribute('src')!==src)img.setAttribute('src',src);
      img.hidden=!src;
    }
    node.classList.toggle('unavailable',!ready);
    text(keyNode,key);
  }
  return {updateShortcuts(battle,bindings,ultimateReady){
    const bindingLabels={},validBindings={},keys=Object.values(bindings);
    for(const [id,action] of Object.entries(shortcutBindings)){
      const code=bindings[action];
      bindingLabels[id]=code?keyLabel(code):'';
      validBindings[id]=Boolean(code)&&keys.indexOf(code)===keys.lastIndexOf(code);
    }
    const busy=battle.earthRoll||battle.earthExit||battle.electricChain;
    text(byId('potion-key'),bindingLabels.potion);
    renderShortcut('gold',goldIcon,!busy&&validBindings.gold&&battle.canAbsorbGold,bindingLabels.gold);
    renderShortcut('skill',shortcutItems.get(battle.loadout.skill),!busy&&validBindings.skill&&battle.canUseSkill,bindingLabels.skill);
    const cooldown=battle.skillCooldownRemaining;
    const cooling=slots.skill.node;
    if(cooling&&battle.skillStats?.energyCost)cooling.title='消耗 '+battle.skillStats.energyCost+' 能量';
    if(slots.ultimate.node&&battle.ultimateCost!=null)slots.ultimate.node.title=battle.ultimateCost?'消耗 '+battle.ultimateCost+' 能量':'持续消耗能量';
    cooling?.classList.toggle('cooling',cooldown>0);
    if(cooldown>0){
      const angle=Math.floor(360*Math.max(0,1-cooldown/(battle.skillStats?.cooldown??SKILL_COOLDOWN)));
      style(cooling,'--ready-angle',`${angle}deg`);
      cooling?.classList.remove('unavailable');
    }
    renderShortcut('ultimate',shortcutItems.get(battle.loadout.ultimate),validBindings.ultimate&&ultimateReady,bindingLabels.ultimate);
  },clearEffects(){
    for(const tag of threatTags)tag.hidden=true;
    buffs.clear();rageActive=false;energyFull=false;
    panel?.classList.remove('raging');rageFilter?.classList.remove('active');energyBar?.classList.remove('full','draining-skill');
    damageTotal=0;lastDamageAt=-Infinity;clearHitNumbers();if(damageNumber)damageNumber.hidden=true;
  },get damageTotal(){return damageTotal;},updateTarget(battle,camera,visible=true,hero=null){
    if(bossHint){
      const s=battle.surge,actor=s?.active;
      let cue=s&&s.until>s.clock?s.hint:actor?.move?.label??'';
      if(actor&&hero&&s.phase>=2&&s.clock>=s.until&&actor.elapsed<actor.hitAt){
        const wet=s.water.wet(hero,s.clock),element=actor.move.element;
        if(element==='fire'&&s.water.history.length){
          if(wet)cue+=' · 脚下积水可挡火';
          else if(s.water.contact(hero,5.2,s.clock))cue+=' · 踏水避火';
        }
        if(element==='electric'&&wet)cue+=' · 离开积水';
      }
      if(actor&&hero&&s.phase===2){
        const dx=actor.x-hero.x,dz=actor.z-hero.z,m=camera.matrixWorld.elements;
        const a=Math.atan2(dx*m[0]+dz*m[2],-dx*m[8]-dz*m[10]);
        const dir=['前方','右前','右侧','右后','身后','左后','左侧','左前'][(Math.round(a*4/Math.PI)+8)%8];
        cue=dir+' · '+(actor.id?'雷':'火')+'　'+cue;
      }
      const cores=s&&battle.enemies.find(e=>e.cores)?.cores;
      if(cores)cue=(cores===2?'◆◆':'◆')+'  '+cue;
      text(bossHint,cue);
    }
    showThreat(battle,camera,visible);
    if(bossPanel)bossPanel.hidden=!visible||battle.encounter.kind!=='boss';
    if(!damageNumber)return;
    for(const [enemy,record] of hitNumbers){
      if(record.label){
        record.label.mesh.visible=visible&&battle.time-record.at<3;
        record.label.mesh.position.set(enemy.x,(enemy.uiHeight??1.76)+(enemy.state==='dazed'?.54:.25),enemy.z);
        continue;
      }
      projected.set(enemy.x,(enemy.uiHeight??1.76)+(enemy.state==='dazed'?.54:.25),enemy.z).project(camera);
      record.node.hidden=!visible||battle.time-record.at>=3||Math.abs(projected.x)>1||Math.abs(projected.y)>1||projected.z< -1||projected.z>1;
      record.node.style.left=`${(projected.x*.5+.5)*100}%`;record.node.style.top=`${(-projected.y*.5+.5)*100}%`;
    }
  },update(battle,events=[],locked=false) {
    buffs.update(battle);
    const p=battle.player,e=battle.enemy;
    text(byId('potion-count'),`${Math.floor(p.potions)} / ${battle.potionCapacity}`);const potionButton=byId('potion-use');if(potionButton)potionButton.disabled=!battle.canUsePotion;
    if(battle.time<lastTime){clearHitNumbers();damageTotal=0;lastDamageAt=-Infinity;}
    if(battle.time-lastDamageAt>=3-1e-9){damageTotal=0;lastDamageAt=-Infinity;}
    lastTime=battle.time;
    for(const event of events){
      if(['enemyRespawned','playerRespawned'].includes(event.type)){damageTotal=0;lastDamageAt=-Infinity;clearHitNumbers();}
      if(event.type==='enemyHit'&&event.damage>0){
        damageTotal=Math.round((damageTotal+event.damage)*100)/100;lastDamageAt=battle.time;
        const enemy=event.enemy??e;let record=hitNumbers.get(enemy);
        if(!record&&damageNumber&&scene){
          record={label:freeLabels.pop()??createGpuDamageLabel(scene,doc),total:0,at:-Infinity};hitNumbers.set(enemy,record);
        }else if(!record&&damageNumber){
          const node=hitNumbers.size===0?damageNumber:doc.createElement('div');node.className='combo-damage';
          if(node!==damageNumber)damageNumber.parentElement?.append(node);
          record={node,total:0,at:-Infinity};hitNumbers.set(enemy,record);
        }
        if(record){
          if(battle.time-record.at>=3)record.total=0;
          record.total+=event.damage;record.at=battle.time;
          const value=String(integer(record.total));
          if(record.label)record.label.setText(value);else text(record.node,value);
        }
      }
    }
    if(damageNumber&&damageTotal<=0)damageNumber.hidden=true;
    meter(hp,p.health,battle.maxHealth);
    const shield=p.shield??0;
    style(hp,'--shield-width',`${100*shield/battle.maxHealth}%`);
    hp?.classList.toggle('has-shield',shield>0);
    meter(guard,p.pose,battle.maxPose);
    text(hpText,`${integer(p.health)} / ${integer(battle.maxHealth)}`);
    text(guardText,`${Math.floor(p.pose)} / ${battle.maxPose}`);
    const raging=battle.isRaging(),rageLeft=Math.max(0,p.rageUntil-battle.time);
    text(energyText,raging?'愤怒 · 霸体 · 攻速 +20%':`能量 ${integer(p.energy)} / ${ENERGY_STATS.max}${battle.runTalents?.energyEdge?` · 伤害 +${integer((battle.energyTalentMultiplier-1)*100+1e-9)}%`:''}`);
    const previewEnergy=p.energy;
    meter(energyBar,raging?ENERGY_STATS.max*rageLeft/RAGE_STATS.duration:previewEnergy,ENERGY_STATS.max);
    const full=!raging&&p.energy>=ENERGY_STATS.max;
    if(energyFull!==full){energyFull=full;energyBar?.classList.toggle('full',full);}
    if(rageActive!==raging){rageActive=raging;panel?.classList.toggle('raging',raging);rageFilter?.classList.toggle('active',raging);energyBar?.setAttribute('aria-label',raging?'剩余怒气':'能量');}
    text(enemyText,e.health>0?`${locked?'锁定 · ':''}目标 ${integer(e.health)} / ${e.maxHealth}`:'目标已击败');
    if(battle.encounter.kind==='boss'){
      text(bossName,battle.enemyName);style(bossFill,'width',`${100*e.health/e.maxHealth}%`);
    }
    if(panel&&danger!==(p.health<=25)){danger=p.health<=25;panel.classList.toggle('danger',danger);}
  }};
}
