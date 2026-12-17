import fs from 'node:fs/promises';
import {SHAPE_CATALOG} from '../src/equipment-shape-data.js';
const lines=['# 占地形状池','','同品质的装甲、武器、护符共用形状池，各形状等概率。技能使用固定形状。占地不影响基础数值。','',
 '紫色、金色形状的宽或高达到 4 格且有可折叠点时，有 30% 概率随机获得一个拐点。图中 # 为占格，. 为空位，获得后以 * 标记拐点。',''];
for(const [grade,entries] of Object.entries(SHAPE_CATALOG)){
 lines.push('## '+grade,'');
 for(const [id,rows] of Object.entries(entries))lines.push('### '+id,'','```',...rows,'```','');
}
await fs.writeFile(new URL('../docs/equipment/占地形状池.md',import.meta.url),lines.join('\n'));
