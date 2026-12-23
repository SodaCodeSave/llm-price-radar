import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../enrich-meta.mjs', import.meta.url));
const defaultConfig = JSON.parse(readFileSync(new URL('../ai-meta.config.json', import.meta.url), 'utf8'));
const mock = `
import { appendFileSync } from 'node:fs';
let llmCalls = 0;
function logged(service) { appendFileSync(process.env.FIXTURE_LOG, service + '\\n'); }
function json(body, status = 200) { return new Response(JSON.stringify(body), { status }); }
globalThis.fetch = async (url, options) => {
  options.signal?.throwIfAborted();
  if (url.startsWith('https://fixture-search.invalid/')) {
    logged('search');
    if (process.env.FIXTURE_MODE === 'budget') {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 5000);
        options.signal.addEventListener('abort', () => {
          clearTimeout(timer); reject(options.signal.reason);
        }, { once: true });
      });
    }
    return json({results:[{title:'Fixture',url:'https://example.invalid/model',content:'Test model'}]});
  }
  if (!url.startsWith('https://fixture-llm.invalid/')) throw Error('Unexpected network URL');
  logged('llm');
  llmCalls++;
  const mode = process.env.FIXTURE_MODE;
  if (mode === '503' || (mode === 'partial' && llmCalls > 1)) return json({error:{code:'model_not_found'}}, 503);
  if (mode === '432') return json({error:{code:'quota'}}, 432);
  if (mode === 'generic' || mode === 'retry-budget') return json({error:{code:'internal_error',message:'PRIVATE_FIXTURE_BODY'}}, 500);
  return json({choices:[{message:{content:JSON.stringify({summary:'Verified fixture'})}}]});
};
`;

function run(mode, { concurrency = 3, budget = 0, retryDelayMs = 1 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'radar-meta-test-'));
  try {
    const pricing = join(dir, 'pricing.json');
    const cache = join(dir, 'meta.json');
    const config = join(dir, 'config.json');
    const log = join(dir, 'fetch.log');
    const mockFile = join(dir, 'mock.mjs');
    const models = Array.from({length: 30}, (_, i) => ({name:`model-${i}`, vendorId:'fixture', tags:['原标签']}));
    models.push({name:'cached-model', vendorId:'fixture', tags:['原标签']});
    const old = { aiMeta: {summary:'Existing cache'}, tags:[] };
    writeFileSync(pricing, JSON.stringify({models}));
    writeFileSync(cache, JSON.stringify({schemaVersion:1, generatedAt:null, entries:{'cached-model':old}}));
    writeFileSync(config, JSON.stringify({...defaultConfig,
      runtime:{...defaultConfig.runtime, concurrency, retryDelayMs, timeoutMs:10000},
      search:{...defaultConfig.search, provider:'tavily'},
    }));
    writeFileSync(mockFile, mock);
    writeFileSync(log, '');
    const env = {...process.env,
      PRICING_TARGET:pricing, AI_META_CACHE:cache, AI_META_CONFIG:config,
      SEARCH_PROVIDER:'tavily', TAVILY_BASE_URL:'https://fixture-search.invalid',
      TAVILY_API_KEY:'fixture', LLM_BASE_URL:'https://fixture-llm.invalid',
      LLM_API_KEY:'fixture', LLM_MODEL:'fixture', FIXTURE_MODE:mode, FIXTURE_LOG:log,
    };
    // The preload replaces all fetches; never touch a configured account.
    const result = spawnSync(process.execPath, ['--import', mockFile, script,
      ...(budget ? ['--budget-ms', String(budget)] : []),
    ], {env, encoding:'utf8', timeout:15000});
    assert.equal(result.status, 0, result.stderr || result.stdout || String(result.error));
    const calls = readFileSync(log, 'utf8').split('\n');
    const saved = JSON.parse(readFileSync(cache, 'utf8')).entries;
    const updated = JSON.parse(readFileSync(pricing, 'utf8'));
    assert.deepEqual(saved['cached-model'], old);
    assert.equal(updated.models.at(-1).aiMeta.summary, 'Existing cache');
    assert.deepEqual(updated.models.at(-1).tags, ['原标签']);
    return {calls, saved, updated, output:result.stdout+result.stderr};
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
}

for (const mode of ['503','432']) {
  test(`fatal ${mode} stops without retrying every model`, () => {
    const r = run(mode);
    const calls = r.calls.filter(x => x === 'llm').length;
    assert.ok(calls > 0 && calls <= 3, r.output);
    assert.equal(Object.keys(r.saved).length, 1);
    assert.match(r.output, /提前停止/);
  });
}
test('transient failures stop after six consecutive failures', () => {
  const r = run('generic');
  assert.ok(r.calls.filter(x => x === 'llm').length <= 24, r.output);
  assert.match(r.output, /连续 6 个模型增强失败/);
  assert.equal(Object.keys(r.saved).length, 1);
  assert.doesNotMatch(r.output, /PRIVATE_FIXTURE_BODY/);
});
test('successful entries survive an afterwards fatal error', () => {
  const r = run('partial', {concurrency:1});
  assert.equal(Object.keys(r.saved).length, 2);
  assert.equal(r.updated.models[0].aiMeta.summary, 'Verified fixture');
  assert.equal(r.updated.models[1].aiMeta, undefined);
});
test('budget aborts pending network operations and retains existing cache', () => {
  const r = run('budget', {budget:50});
  assert.match(r.output, /达到时间预算/);
  assert.ok(r.calls.filter(x => x === 'search').length <= 3);
  assert.equal(r.calls.filter(x => x === 'llm').length, 0);
  assert.equal(Object.keys(r.saved).length, 1);
});
test('healthy provider completes and applies all metadata', () => {
  const r = run('healthy');
  assert.equal(Object.keys(r.saved).length, 31);
  assert.equal(r.updated.models[29].aiMeta.summary, 'Verified fixture');
});

test('budget interrupts a pending retry backoff instead of waiting for it', () => {
  const started = Date.now();
  const r = run('retry-budget', {budget:100, retryDelayMs:5000, concurrency:1});
  assert.match(r.output, /达到时间预算/);
  assert.equal(r.calls.filter(x => x === 'llm').length, 1);
  assert.ok(Date.now() - started < 4000, r.output);
  assert.equal(Object.keys(r.saved).length, 1);
});
