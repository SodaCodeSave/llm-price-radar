import { readFile, writeFile, rename } from 'node:fs/promises';
import { fetchText } from './lib/html-table.mjs';
import { ALIYUN_URL, MINIMAX_URL, parseAliyun, parseMinimax, parseDoubao, validateMedia } from './lib/media-pricing.mjs';

const target = process.env.MEDIA_TARGET ?? 'src/data/media-pricing.json';
const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const old = await readFile(target,'utf8').then(JSON.parse).catch(e=>{ if(e.code==='ENOENT')return {quotes:[]}; throw e; });
const dataset = JSON.parse(await readFile('src/data/pricing.json','utf8'));
const vendors = new Set(dataset.vendors.map(v=>v.id));
async function getArkDoc() {
  const get=async id=>JSON.parse(await fetchText('https://www.volcengine.com/api/doc/getDocDetail?DocumentID='+id,{timeout:20000,retries:2}));
  let payload=await get('1099320');
  const redirect=payload?.Result?.RedirectInfo?.RedirectDocumentID;
  if(redirect) payload=await get(redirect);
  const r=payload?.Result;
  if(!r?.MDContent||!/^\d+$/.test(String(r.DocumentID)))throw new Error('火山方舟文档异常');
  return {markdown:r.MDContent,sourceUrl:'https://www.volcengine.com/docs/82379/'+r.DocumentID};
}
const sources = [
  {id:'aliyun', url:ALIYUN_URL, parse:parseAliyun, min:40, required:['image','video','tts','asr'], fixture:process.env.MEDIA_ALIYUN_HTML},
  {id:'doubao', min:8, required:['image','audio'], load:async()=>{const r=process.env.MEDIA_DOUBAO_JSON?JSON.parse(await readFile(process.env.MEDIA_DOUBAO_JSON,'utf8')):await getArkDoc();return parseDoubao(r.markdown,date,r.sourceUrl);}},
  {id:'minimax', url:MINIMAX_URL, parse:parseMinimax, min:15, required:['image','video','tts','asr'], fixture:process.env.MEDIA_MINIMAX_HTML},
];

let quotes = [...old.quotes];
let accepted = 0;
for (const source of sources) {
  try {
    const fresh = source.load ? await source.load() : source.parse(source.fixture ? await readFile(source.fixture,'utf8') : await fetchText(source.url,{timeout:20000,retries:2}),date);
    const prior = quotes.filter(q=>q.vendorId===source.id);
    if (fresh.length < Math.max(source.min, Math.ceil(prior.length * .65)) ||
       source.required.some(cat=>!fresh.some(q=>q.category===cat))) throw new Error('价格表条目或类别异常，保留上一版');
    const errors = validateMedia({schemaVersion:1,currency:'CNY',quotes:fresh},vendors);
    if(errors.length) throw new Error(errors.join('; '));
    quotes = [...quotes.filter(q=>q.vendorId!==source.id),...fresh];
    accepted++;
    console.log('[media]',source.id,fresh.length,'条报价');
  } catch (e) { console.warn('[media]',source.id,e.message,'；保留既有报价和原核对日期。'); }
}
if (!accepted) throw new Error('本次所有多模态数据源刷新失败，未覆盖数据');
quotes.sort((a,b)=>a.id.localeCompare(b.id));
const next = {schemaVersion:1,currency:'CNY',quotes};
const errors=validateMedia(next,vendors);
if(errors.length) throw new Error(errors.join('; '));
const serialized=JSON.stringify(next,null,2)+'\n';
const temp=target+'.tmp';
await writeFile(temp,serialized);
await rename(temp,target);
console.log('[media] 共',quotes.length,'条报价');
