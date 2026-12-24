import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { mergeVendorModels } from '../lib/idempotent.mjs';

const header = ['模型','输入价格 元/百万 tokens','输出价格 元/百万 tokens','缓存读取 元/百万 tokens'];
test('MiniMax peak and off-peak rows share one stable ID, even with reversed rows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'minimax-'));
  try {
    const cache = join(dir,'tables.json'), target = join(dir,'pricing.json');
    writeFileSync(cache, JSON.stringify({tables:[
      [header,['MiniMax-M4','5.00','20.00','0.30'],['MiniMax-M3.1-Flash','1','4','0.10']],
      [header,['DeepSeek-Flash （空闲）','1.00','4.00','0.02'],['DeepSeek-Flash （高峰）','2.00','8.00','0.04']],
      [header,['MiniMax-M3 ≤ 512k 输入 tokens 永久五折','4.20 2.10','16.80 8.40','0.84 0.42'],['MiniMax-M3 > 512k 输入 tokens* 永久五折','8.40 4.20','33.60 16.80','1.68 0.84']],
      [header,['MiniMax-M3 ≤ 512k 输入 tokens 永久五折','6.30 3.15','25.20 12.60','1.26 0.63']]
    ]}));
    writeFileSync(target, JSON.stringify({generatedAt:'2026-12-23',models:[]}));
    const env = {...process.env,MINIMAX_TABLES:cache,PRICING_TARGET:target};
    execFileSync(process.execPath,['scripts/builders/build-minimax.mjs'],{env});
    const data = JSON.parse(readFileSync(target,'utf8'));
    const model = data.models.find(m=>m.id==='minimax-deepseek-flash');
    assert.equal(data.models.length, new Set(data.models.map(m=>m.id)).size);
    assert.deepEqual([model.input,model.cachedInput,model.output],[2,.04,8]);
    assert.deepEqual([model.tiers[0].input,model.tiers[0].cachedInput,model.tiers[0].output],[1,.02,4]);
    assert.match(model.tiers[0].condition,/北京时间.*09:00.*18:00.*节假日/);
    assert.equal(data.models.find(m=>m.id==='minimax-m3').input,2.1);
    const before=readFileSync(target,'utf8');
    execFileSync(process.execPath,['scripts/builders/build-minimax.mjs'],{env});
    assert.equal(readFileSync(target,'utf8'),before);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test('duplicate provider models fail before mutating any old price records', () => {
  const dataset={models:[{id:'other-a',vendorId:'other'},{id:'v-a',vendorId:'v'}]};
  const before=JSON.stringify(dataset);
  assert.throws(()=>mergeVendorModels(dataset,'v',[{id:'v-b'},{id:'v-b'}]),/重复模型 ID/);
  assert.equal(JSON.stringify(dataset),before);
  assert.throws(()=>mergeVendorModels(dataset,'v',[{id:'other-a'}]),/重复模型 ID/);
  assert.equal(JSON.stringify(dataset),before);
});
