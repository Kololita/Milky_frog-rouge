import assert from 'node:assert/strict';
import {createSettings} from '../src/settings.js';
import {gameFixture} from './game_fixture.mjs';

class Element {
  constructor(){this.listeners=new Map();this.dataset={};this.children=[];this.textContent='';this.attributes={};this.classes=new Set();this.classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};}
  setAttribute(name,value){this.attributes[name]=value;}
  addEventListener(name,fn){this.listeners.set(name,fn);}
  append(...children){this.children.push(...children);}
  querySelectorAll(){return [];}
  showModal(){this.visible=true;}
  close(){this.visible=false;}
}
const nodes=new Map(['settings-dialog','settings-form','key-bindings','binding-message','settings-open','settings-close','settings-reset','settings-fullscreen'].map(id=>[id,new Element()]));
let saved,opened=0,closed=0;
const win={...new Element(),addEventListener:Element.prototype.addEventListener,localStorage:{getItem:()=>saved,setItem:(key,value)=>saved=value}};
const doc={getElementById:id=>nodes.get(id),createElement:()=>new Element()};
const settings=createSettings(doc,win,{onOpen:()=>opened++,onClose:()=>closed++});
nodes.get('settings-open').listeners.get('click')();assert(settings.opened&&opened===1);
const rows=nodes.get('key-bindings').children;
rows[0].children[1].listeners.get('click')();
win.listeners.get('keydown')({code:'ArrowUp',preventDefault(){},stopImmediatePropagation(){}});
assert.equal(settings.resolve('ArrowUp'),'KeyW');assert.equal(settings.resolve('KeyW'),null);
assert.equal(JSON.parse(saved).bindings.KeyW,'ArrowUp');
const bind=(index,code)=>{
 rows[index].children[1].listeners.get('click')();
 win.listeners.get('keydown')({code,preventDefault(){},stopImmediatePropagation(){}});
};
bind(1,'ArrowUp');
assert.equal(settings.resolve('ArrowUp'),null);
assert.equal(JSON.parse(saved).bindings.KeyS,'ArrowUp');
assert(rows.slice(0,2).every(row=>row.children[1].classes.has('binding-conflict')));
bind(1,'KeyS');
assert(rows.slice(0,2).every(row=>!row.children[1].classes.has('binding-conflict')));
assert.equal(settings.resolve('KeyJ'),null);
nodes.get('settings-close').listeners.get('click')();assert(!settings.opened&&closed===1);
const restored=createSettings({getElementById:()=>null},win);assert.equal(restored.resolve('ArrowUp'),'KeyW');

const game=await gameFixture(120),{read,key,tick,reset}=game;game.freezeEnemy=true;
read('settings.values.bindings.KeyW="ArrowUp";battle.enemy.z=30');key('ArrowUp');tick(.3);key('ArrowUp',false);
assert(read('player.position.length()>.1'),'Remapped movement does not reach real controls');
reset();read('settings.values.bindings.Mouse0="KeyG";settings.values.bindings.KeyW="KeyG";battle.enemy.z=30');
key('KeyG');tick(.3);key('KeyG',false);
assert(read('player.position.length()<.1&&!activeGesture'),'Conflicting attack and movement must both be ignored');
key('KeyJ');tick(.1);key('KeyJ',false);assert(read('!activeGesture'),'Legacy attack key still works');
read('settings.values.bindings.Mouse0="KeyG";settings.values.bindings.KeyW="ArrowUp"');
key('KeyG');tick(.1);key('KeyG',false);assert.equal(read('activeGesture.name'),'Attack1');
read('settings.values.bindings.Mouse0="Mouse0"');
reset();read('settings.values.bindings.Mouse2="KeyG"');key('KeyG');assert(read('battlePose().guarding'));key('KeyG',false);tick(.1);assert(read('battlePose().guarding'));tick(.1);assert(!read('battlePose().guarding'));
assert(!game.canvasListeners.has('wheel'),'Wheel camera zoom is still registered');
reset();read('settings.values.fps="30";battle.enemy.z=30');key('ArrowUp');tick(1);key('ArrowUp',false);
assert(read('player.position.length()>.9'),'Frame cap slowed simulation speed');
console.log('SETTINGS_VERIFIED: menu lifecycle, persistence, keyboard/mouse remap, wheel removal, capped simulation');
