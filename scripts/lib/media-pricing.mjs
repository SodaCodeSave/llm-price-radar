// Media prices deliberately remain separate from token-priced models.
import { parseTables, stripTags } from './html-table.mjs';

export const ALIYUN_URL = 'https://help.aliyun.com/zh/model-studio/model-pricing';
export const MINIMAX_URL = 'https://platform.minimax.cn/docs/pricing/overview';

const unitNames = {
  张: 'image', 秒: 'second', 分钟: 'minute', 小时: 'hour',
  千字符: '1k_characters', 万字符: '10k_characters',
  次: 'call', 个视频: 'video', 个音色: 'voice', 首: 'song', 视频: 'video', 音色: 'voice',
};
const units = new Set(Object.values(unitNames));
const categories = new Set(['image', 'video', 'tts', 'asr', 'audio']);
const charges = new Set(['input', 'output', 'combined', 'service']);
const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const pricePattern = /^(\d+(?:\.\d+)?)\s*元(?:\s*\/\s*(张|秒|分钟|小时|千字符|万字符|次|个视频|个音色|首|视频|音色))?$/;
const headerUnit = s => String(s).match(/(?:每|元\s*\/\s*)(张|秒|分钟|小时|千字符|万字符|次|个视频|个音色|首|视频|音色)(?=[）)\s]|$)/)?.[1];
const idOf = (vendor, model, category, charge, unit, condition) =>
  [vendor, model, category, charge, unit, condition].map(encodeURIComponent).join(':');

function quote({ vendorId, modelId, category, charge, unit, price, condition, sourceUrl, checkedAt }) {
  if (!units.has(unit) || !categories.has(category) || !charges.has(charge) || !Number.isFinite(price) || price < 0) {
    throw new Error('invalid media quote');
  }
  return { id: idOf(vendorId, modelId, category, charge, unit, condition), vendorId, modelId, category, charge, unit, price, condition, sourceUrl, checkedAt };
}

function tablesWithHeadings(html) {
  const visible = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  let headings = [];
  const tables = [];
  for (const match of visible.matchAll(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1>|<table[\s\S]*?<\/table>/gi)) {
    if (match[1]) {
      const level = Number(match[1]);
      headings = headings.filter(h => h.level < level);
      headings.push({ level, title: stripTags(match[2]) });
    } else {
      tables.push({ headings: [...headings], rows: parseTables(match[0])[0]?.rows ?? [] });
    }
  }
  return tables;
}

function categoryFrom(s) {
  if (/^图像生成/.test(s)) return 'image';
  if (/^视频生成/.test(s)) return 'video';
  if (/^语音合成/.test(s)) return 'tts';
  if (/^语音识别/.test(s)) return 'asr';
  if (/^音频生成/.test(s)) return 'audio';
  return null;
}

/** Only use explicitly Beijing-region tables, avoiding international prices and trial allowances.
 * Each charge is separate: e.g. reference-image input vs generated image output.
 * Complex / promotional cells are omitted rather than guessed.
 */
export function parseAliyun(html, checkedAt) {
  const found = [];
  for (const { headings, rows } of tablesWithHeadings(html)) {
    const category = categoryFrom(headings.find(h => h.level === 2)?.title ?? '');
    if (!category || !headings.some(h => /^(华北\s*2\s*[（(]北京[）)])$/.test(h.title))) continue;
    const header = rows[0] ?? [];
    const modelCol = header.findIndex(x => /^(模型 ID|模型名称)/.test(x));
    if (modelCol < 0) continue;
    const priceCols = header.map((h, i) => ({ h, i, charge:
      /^输入和输出(?:视频)?单价/.test(h) ? 'combined' :
      /^输入单价/.test(h) ? 'input' :
      /^输出单价/.test(h) ? 'output' :
      /^语音合成单价|^单价(?:（每秒）|（每万字符）)?$/.test(h) ? 'service' : null
    })).filter(x => x.charge);
    const conditionCols = header.map((h,i)=>({h,i})).filter(x=>/^(输出.*(?:规格|分辨率|类型|模式)|输入参考类型|输入素材类型|长图长度|计费项|模式|档位)$/.test(x.h));
    for (const row of rows.slice(1)) {
      const modelId = clean(row[modelCol]);
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_./-]{1,150}$/.test(modelId) || row.length !== header.length) continue;
      const descriptors = conditionCols.map(({h,i})=>row[i] ? h + '：' + row[i] : '').filter(Boolean);
      for (const {h,i,charge} of priceCols) {
        const raw = clean(row[i]);
        const match = raw.match(pricePattern);
        if (!match) continue;
        const unit = unitNames[match[2] ?? headerUnit(h)];
        if (!unit) continue;
        const condition = ['华北2（北京）', ...descriptors].join(' · ');
        found.push(quote({ vendorId:'aliyun', modelId, category, charge, unit, price:Number(match[1]), condition, sourceUrl:ALIYUN_URL, checkedAt }));
      }
    }
  }
  return dedupeQuotes(found);
}

// Duplicate rendered tab content is harmless; conflicting identical keys abort instead of picking arbitrary prices.
export function dedupeQuotes(rows) {
  const map = new Map();
  const conflicts = new Set();
  for (const row of rows) {
    if (map.has(row.id) && map.get(row.id).price !== row.price) conflicts.add(row.id);
    map.set(row.id,row);
  }
  for (const id of conflicts) map.delete(id);
  return [...map.values()].sort((a,b)=>a.id.localeCompare(b.id));
}

export function validateMedia(data, vendorIds) {
  const errors = [];
  if (data.schemaVersion !== 1 || data.currency !== 'CNY' || !Array.isArray(data.quotes) || !data.quotes.length) return ['多模态数据格式不正确或为空'];
  const ids = new Set();
  for (const q of data.quotes) {
    if (ids.has(q.id)) errors.push('重复报价：'+q.id);
    ids.add(q.id);
    if (!vendorIds.has(q.vendorId) || !categories.has(q.category) || !charges.has(q.charge) || !units.has(q.unit) ||
        typeof q.price !== 'number' || !Number.isFinite(q.price) || q.price < 0 ||
        typeof q.modelId !== 'string' || !q.modelId || typeof q.condition !== 'string' ||
        !/^https:\/\//.test(q.sourceUrl) || !/^\d{4}-\d{2}-\d{2}$/.test(q.checkedAt) || !Number.isFinite(Date.parse(q.checkedAt)) ||
        q.id !== idOf(q.vendorId, q.modelId, q.category, q.charge, q.unit, q.condition)) errors.push('无效报价：'+q.id);
  }
  return errors;
}

/** MiniMax uses numeric RMB columns with a unit in the header; only explicit
 * pay-as-you-go tables are accepted. Reference estimates for token models are excluded. */
export function parseMinimax(html, checkedAt) {
  const found = [];
  for (const {rows} of tablesWithHeadings(html)) {
    const h = rows[0] ?? [];
    const modelCol = h.findIndex(x => x === '模型' || x === '模型/接口');
    if (modelCol < 0) continue;
    for (const row of rows.slice(1)) {
      if (row.length !== h.length) continue;
      const rawModel = clean(row[modelCol]);
      const add = (modelId, category, charge, priceCol, condition) => {
        const unit = unitNames[headerUnit(h[priceCol])];
        const amount = clean(row[priceCol]).match(/^¥?\s*(\d+(?:\.\d+)?)$/);
        if (!amount || !unit || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{1,150}$/.test(modelId)) return;
        found.push(quote({vendorId:'minimax', modelId, category, charge, unit, price:Number(amount[1]), condition, sourceUrl:MINIMAX_URL, checkedAt}));
      };
      if (h.some(x=>/^输出视频 每秒$/.test(x))) {
        const modelId = rawModel.split(' ')[0];
        const spec = row[h.findIndex(x=>x==='输出分辨率'||x==='规格')];
        if (!spec || !/^MiniMax-H3/.test(modelId)) continue;
        h.forEach((col,i)=>{
          if (col==='输出视频 每秒') add(modelId,'video','output',i,spec);
          if (col==='输入视频 每秒') add(modelId,'video','input',i,spec);
          if (/^输入图片 每张/.test(col)) add(modelId,'video','input',i,spec+' · 超出免费额度的参考图');
        });
      } else if (h.includes('单价 元/视频') && h.includes('功能')) {
        rawModel.split(/\s*\/\s*/).forEach(id=>add(id,'video','output',h.indexOf('单价 元/视频'),row[h.indexOf('功能')]));
      } else if (h.includes('单价 元/张') && h.includes('接口说明') && /^image-/.test(rawModel)) {
        rawModel.split(/\s+/).forEach(id=>add(id,'image','output',h.indexOf('单价 元/张'),'生成图片'));
      } else if (h.includes('单价 元/万字符') && h.includes('计费项') && /语音合成/.test(row[0])) {
        rawModel.split(/\s*\/\s*/).forEach(id=>add(id,'tts','input',h.indexOf('单价 元/万字符'),row[0]));
      } else if (h.includes('单价 元/小时') && row[0]==='语音识别') {
        add(rawModel,'asr','input',h.indexOf('单价 元/小时'),'音频时长');
      } else if (h.includes('单价 元/首') && /^Music-[\d.]+$/.test(rawModel)) {
        add(rawModel,'audio','output',h.indexOf('单价 元/首'),'生成音乐');
      }
    }
  }
  return dedupeQuotes(found);
}

/** Ark exposes billing tables as Markdown. Only the explicitly non-Token
 * sections are selected, preserving resolution tiers and output task type. */
export function parseDoubao(markdown, checkedAt, sourceUrl) {
  const found=[];
  let category=null, header=null, currentModel=null;
  const cleanCell=s=>clean(s.replace(/<br\s*\/?\s*>/gi,' ').replace(/\\([<>-])/g,'$1').replace(/\*\*/g,''));
  for (const line of markdown.split(/\r?\n/)) {
    if (/^##\s+/.test(line)) {
      category = line.trim()==='## 图片生成模型'?'image':line.trim()==='## 音频生成模型'?'audio':null;
      header=null;currentModel=null;
      continue;
    }
    if (!category||!line.startsWith('|')) { header=null; currentModel=null; continue; }
    const cells=line.trim().replace(/^\||\|$/g,'').split('|');
    if(cells.every(c=>/^\s*[-:]+\s*$/.test(c))) continue;
    const normalized=cells.map(cleanCell);
    if(normalized[0]==='模型名称') {header=normalized;currentModel=null;continue;}
    if(!header||cells.length!==header.length)continue;
    if(normalized[0])currentModel=normalized[0];
    const modelId=currentModel;
    if(!modelId||!/^Doubao-[a-zA-Z0-9.-]+$/.test(modelId))continue;
    const add=(charge,unit,price,condition)=>{
      if(!Number.isFinite(price)||price<0)return;
      found.push(quote({vendorId:'doubao',modelId,category,charge,unit,price,condition,sourceUrl,checkedAt}));
    };
    if(category==='image' && /^Doubao-Seedream-/.test(modelId) && header[1]==='输入图单价 元/张' && header[2]==='输出图单价 元/张') {
      const inp=normalized[1];
      if(inp==='免费')add('input','image',0,'输入图片');
      else if(/^\d+(?:\.\d+)?$/.test(inp))add('input','image',Number(inp),'输入图片');
      else {const m=inp.match(/^首张免费 第\s*2\s*张起[：:]\s*(\d+(?:\.\d+)?)$/);if(m){add('input','image',0,'首张输入图');add('input','image',Number(m[1]),'第2张起的输入图');}}
      let scenario='输出图片';
      for(const part of cells[2].split(/<br\s*\/?\s*>/gi).map(cleanCell).filter(Boolean)){
        if(/^(单图生成场景|图层拆分场景)[：:]$/.test(part)){scenario=part.replace(/[：:]$/,'');continue;}
        const tier=part.match(/^([0-9.MPp ≤<>≥]+)[：:]\s*(\d+(?:\.\d+)?)$/);
        if(tier)add('output','image',Number(tier[2]),scenario+' · '+tier[1].trim()+'（像素数）');
        else if(/^\d+(?:\.\d+)?$/.test(part))add('output','image',Number(part),scenario);
      }
    } else if(category==='audio' && header[1]==='任务类型' && header[2]==='输出单价 元/分钟' && /^\d+(?:\.\d+)?$/.test(normalized[2]) && normalized[1]){
      add('output','minute',Number(normalized[2]),normalized[1]+(normalized[1]==='音频分轨'?' · 各音轨计费时长之和':''));
    }
  }
  return dedupeQuotes(found);
}
