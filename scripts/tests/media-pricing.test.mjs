import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAliyun,parseMinimax,parseDoubao,validateMedia,dedupeQuotes } from '../lib/media-pricing.mjs';
import { readFileSync } from 'node:fs';
const date='2026-12-24';
const table=(head,rows)=>'<table><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</table>';
const region='<h2>图像生成</h2><h3>千问</h3><h4>华北 2（北京）</h4>';
test('Beijing only, never parse hidden script or international rows',()=>{
 const t=table(['模型 ID','输出单价','免费额度'],[['wan2.7-image','0.2 元/张','50 张']]);
 const q=parseAliyun('<script>'+region+t+'</script>'+region+t+'<h4>新加坡</h4>'+table(['模型 ID','输出单价'],[['foreign-model','0.01 元/张']]),date);
 assert.equal(q.length,1);assert.equal(q[0].price,.2);assert.equal(q[0].unit,'image');assert.equal(q[0].charge,'output');
});
test('rowspan keeps model, input price and resolution associated',()=>{
 const t='<table><tr><th>模型 ID</th><th>输出图像分辨率</th><th>输入单价</th><th>输出单价</th></tr><tr><td rowspan="2">qwen-image</td><td>1K</td><td rowspan="2">0.02 元/张</td><td>0.2 元/张</td></tr><tr><td>2K</td><td>0.4 元/张</td></tr></table>';
 const q=parseAliyun(region+t,date);
 assert.equal(q.length,4);assert.deepEqual(q.filter(x=>x.charge==='output').map(x=>x.price),[.2,.4]);assert.equal(q.filter(x=>x.charge==='input').length,2);
});
test('skip tokens, bundled promotional values, missing values and free trial quantities',()=>{
 const t=table(['模型 ID','输出单价','免费额度'],[['token-model','2 元/百万 Token','10'],['promo','原价0.3元/张（限时7折）','0'],['mixed','0.1 元/张 0.2 元/张','无'],['free-trial','—','100 张'],['bad-model','0.5','无']]);
 assert.equal(parseAliyun(region+t,date).length,0);
});
test('header-defined character unit is not mistaken for price per character',()=>{
 const q=parseAliyun('<h2>语音合成</h2><h4>华北2（北京）</h4>'+table(['模型 ID','输入单价（每万字符）'],[['cosyvoice-v3.5-flash','0.8 元']]),date);
 assert.equal(q[0].unit,'10k_characters');assert.equal(q[0].price,.8);
});
test('MiniMax native video tier, reference charge and fixed clips',()=>{
 const h=table(['模型','输出分辨率','输出视频 每秒','输入视频 每秒','输入图片 每张 超出免费额度后'],[['MiniMax-H3 说明','768P','¥0.50','¥0.50','¥0.20']])+table(['模型','功能','单价 元/视频'],[['MiniMax-Hailuo-2.3','720P 6s','2.00']]);
 const q=parseMinimax(h,date);assert.equal(q.length,4);assert.equal(q.find(x=>x.unit==='image').charge,'input');assert.equal(q.find(x=>x.unit==='video').price,2);
});
test('MiniMax TTS separate modes, ASR hourly, and excludes token reference example',()=>{
 const h=table(['计费项','模型','单价 元/万字符'],[['同步语音合成','speech-2.8-hd','3.5'],['异步长文本语音合成','speech-2.8-hd','3.5']])+table(['计费项','模型','单价 元/小时'],[['语音识别','asr-1.0','2.5']])+table(['场景','输入图片规格（每张）','输出图片规格','参考任务总费用 元/张'],[['文生图','无','1K','0.143']]);
 const q=parseMinimax(h,date);assert.equal(q.length,3);assert.equal(q.find(x=>x.category==='asr').unit,'hour');
});
test('duplicates collapse; inconsistent overlapping pricing never chooses arbitrary value',()=>{
 const [q]=parseAliyun(region+table(['模型 ID','输出单价'],[['wan-image','0.2 元/张']]),date);
 assert.equal(dedupeQuotes([q,q]).length,1);assert.equal(dedupeQuotes([q,{...q,price:99}]).length,0);
});
test('committed data validates, every model keeps its own unit and source',()=>{
 const data=JSON.parse(readFileSync(new URL('../../src/data/media-pricing.json',import.meta.url)));
 const vendors=JSON.parse(readFileSync(new URL('../../src/data/pricing.json',import.meta.url))).vendors;
 assert.deepEqual(validateMedia(data,new Set(vendors.map(v=>v.id))),[]);
 assert.ok(data.quotes.length>=100);
 assert.ok(data.quotes.every(q=>q.unit!=='per_1m_tokens'));
 assert.ok(data.quotes.some(q=>q.category==='image')&&data.quotes.some(q=>q.category==='tts')&&data.quotes.some(q=>q.category==='video'));
 assert.notEqual(validateMedia({...data,quotes:[{...data.quotes[0],unit:'per_1m_tokens'}]},new Set(vendors.map(v=>v.id))).length,0);
});

test('Ark image pixel tiers and audio minute prices with continuation rows',()=>{
 const md=[
  '## 图片生成模型','|模型名称 |输入图单价<br>元/张 |输出图单价<br>元/张 |','|---|---|---|',
  '|Doubao-Seedream-5.5 |0.05 |P ≤ 2.61M：0.13<br>2.61M < P ≤ 4.63M：0.23 |',
  '|Doubao-Seedream-5.0-pro |首张免费<br>第 2 张起：0.02 |**单图生成场景：**<br>P ≤ 2.61M：0.30<br>**图层拆分场景：**<br>P ≤ 2.61M：0.15 |',
  '## 音频生成模型','|模型名称 |任务类型 |输出单价<br>元/分钟 |','|---|---|---|',
  '|Doubao-Seed-Audio-1.5 |文生音频 |1.00 |','||音频分轨 |0.35 |',
  '## 视频生成模型','|模型名称 |输入图单价<br>元/张 |输出图单价<br>元/张 |','|Doubao-Seedream-FAKE |1 |2 |',
 ].join('\n');
 const q=parseDoubao(md,date,'https://www.volcengine.com/docs/82379/1544106');
 assert.equal(q.length,9);
 assert.equal(q.find(x=>x.modelId==='Doubao-Seedream-5.5'&&x.condition.includes('4.63M')).price,.23);
 assert.equal(q.find(x=>x.condition.includes('第2张')).price,.02);
 assert.ok(q.find(x=>x.condition.includes('音轨计费时长')).unit==='minute');
 assert.ok(!q.find(x=>x.modelId.includes('FAKE')));
});
