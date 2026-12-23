import {mkdirSync,existsSync,copyFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Some older checks read the model and write reports under output/.
mkdirSync(new URL('../output/animations/',import.meta.url),{recursive:true});
const fixture=new URL('../output/frog.glb',import.meta.url);
if(!existsSync(fixture))copyFileSync(new URL('../public/models/characters/frog.glb',import.meta.url),fixture);

// Each check runs with fresh tuning, storage and model state.
const groups={
 equipment:['assembly_progression','assembly_board','equipment_rolls','character_panel'],
 expedition:['run_guide','run_map','run_events','event_talents'],
 combat:['audio','enemy_steering','surge','defense','attack_combo','attack_warnings','command_buffer','character_state','hitbox_3d','buff_status','dummy_recovery','enemy_approach','boss_motion','monsters','samurai','samurai_phases','samurai_double_contact','samurai_evade'],
 controls:['movement','control_feel','dodge','shift_tap','locomotion_turn','direction_camera','target_lock','held_movement','pivot'],
 assets:['enemy_models','developer_settings','desktop_textures'],
};
let total=0,failed=0;
for(const [group,checks] of Object.entries(groups)){
 console.log(`\n[${group}]`);
 for(const name of checks){
  total++;
  const path=fileURLToPath(new URL(`./verify_${name}.mjs`,import.meta.url));
  const result=spawnSync(process.execPath,[path],{encoding:'utf8',timeout:60_000});
  if(result.status===0){console.log(`${name}: PASS`);continue;}
  failed++;
  console.error(`${name}: FAIL`,result.stderr||result.stdout||result.error||result.signal);
 }
}
console.log(`\n${total-failed}/${total} current checks passed.`);
process.exitCode=failed?1:0;
