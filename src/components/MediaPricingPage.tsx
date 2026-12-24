import { useMemo, useState } from 'react';
import data from '../data/media-pricing.json';
import { MEDIA_CATEGORIES, MEDIA_CHARGES, MEDIA_UNITS, mediaCost, mediaMoney, type MediaCategory, type MediaQuote, type MediaUnit, type MediaCharge } from '../lib/media';
import type { Vendor } from '../types';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { TextButton } from '../ui/controls';
import './media-pricing.css';

const allQuotes = data.quotes as MediaQuote[];
const pageSize = 30;
type Sort = 'model'|'price-asc'|'price-desc';

export function MediaPricingPage({vendors,hideOverseas}:{vendors:Vendor[];hideOverseas:boolean}) {
  const [category,setCategory] = useState<MediaCategory>('image');
  const [search,setSearch] = useState('');
  const [vendor,setVendor] = useState('all');
  const [unit,setUnit] = useState<MediaUnit|'all'>('all');
  const [charge,setCharge] = useState<MediaCharge|'all'>('all');
  const [sort,setSort] = useState<Sort>('model');
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [limit,setLimit] = useState(pageSize);
  const [selected,setSelected] = useState<MediaQuote|null>(null);
  const [quantity,setQuantity] = useState('');
  const vendorMap=useMemo(()=>new Map(vendors.map(v=>[v.id,v])),[vendors]);
  // Vendor metadata may be loaded asynchronously; the public quote remains visible.
  const visible=useMemo(()=>allQuotes.filter(q=>!hideOverseas||vendorMap.get(q.vendorId)?.region!=='overseas'),[hideOverseas,vendorMap]);
  const inCategory=visible.filter(q=>q.category===category);
  const availableUnits=[...new Set(inCategory.map(q=>q.unit))];
  const availableVendors=[...new Set(inCategory.map(q=>q.vendorId))];
  const availableCharges=[...new Set(inCategory.map(q=>q.charge))];
  const matches=useMemo(()=>{
    const terms=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return inCategory.filter(q=>(vendor==='all'||q.vendorId===vendor)&&(unit==='all'||q.unit===unit)&&(charge==='all'||q.charge===charge)&&terms.every(term=>[q.modelId,q.condition,vendorMap.get(q.vendorId)?.name??q.vendorId,MEDIA_CHARGES[q.charge]].join(' ').toLowerCase().includes(term))).sort((a,b)=>{
      if(sort!=='model' && unit!=='all' && charge!=='all') return (sort==='price-asc'?a.price-b.price:b.price-a.price)||a.modelId.localeCompare(b.modelId);
      return a.modelId.localeCompare(b.modelId)||a.vendorId.localeCompare(b.vendorId)||a.condition.localeCompare(b.condition)||a.charge.localeCompare(b.charge);
    });
  },[inCategory,search,vendor,unit,charge,sort,vendorMap]);
  const selectCategory=(id:MediaCategory)=>{
    setCategory(id);setSearch('');setVendor('all');setUnit('all');setCharge('all');setSort('model');setLimit(pageSize);setSelected(null);
  };
  const choose=(quote:MediaQuote)=>{setSelected(quote);setQuantity(String(MEDIA_UNITS[quote.unit].initial));if(window.matchMedia('(max-width: 1150px)').matches)requestAnimationFrame(()=>document.querySelector('.media-calculator')?.scrollIntoView({block:'center'}));};
  const filterCount = Number(vendor!=='all')+Number(unit!=='all')+Number(charge!=='all')+Number(sort!=='model');
  const selectedCost=selected?mediaCost(selected,quantity):null;
  const checkedAt=visible.reduce((latest,q)=>q.checkedAt>latest?q.checkedAt:latest,'');
  return <main className="media-page">
    <div className="page-head"><h2>多模态模型价格库</h2><p>查看图像、视频、语音与音频的官方按量报价。不同计价单位与计费项独立展示，不参加 Token 性价比排名。</p></div>
    <div className="media-overview">
      <div><strong>{new Set(visible.map(q=>q.vendorId+':'+q.modelId)).size}</strong><span>模型 · 按平台区分</span></div>
      <div><strong>{visible.length}</strong><span>报价档位</span></div>
      <div><strong>{new Set(visible.map(q=>q.vendorId)).size}</strong><span>数据平台</span></div>
      <div><strong className="media-date">{checkedAt||'—'}</strong><span>最近核对日期</span></div>
    </div>
    <div className="media-categories" role="group" aria-label="多模态类型">
      {MEDIA_CATEGORIES.filter(c=>visible.some(q=>q.category===c.id)).map(c=><button key={c.id} className={'media-category'+(c.id===category?' selected':'')} aria-pressed={c.id===category} onClick={()=>selectCategory(c.id)}><span><Icon name={c.id==='image'?'media':c.id==='video'?'apps':c.id==='tts'?'sparkle':c.id==='asr'?'search':'pricing'} size={20}/><strong>{c.label}</strong></span><small><span className="media-category-hint">{c.hint} · </span>{visible.filter(q=>q.category===c.id).length} 档</small></button>)}
    </div>
    <section className="media-filters" aria-label="筛选报价">
      <div className="media-search-row"><label className="media-search"><Icon name="search" size={20}/><input aria-label="搜索模型" value={search} onChange={e=>{setSearch(e.target.value);setLimit(pageSize);}} placeholder="搜索模型、分辨率、平台…"/></label><button type="button" className="media-filter-toggle" aria-expanded={filtersOpen} aria-controls="media-advanced-filters" onClick={()=>setFiltersOpen(open=>!open)}><Icon name="tune" size={20}/>筛选{filterCount>0?` (${filterCount})`:''}</button></div>
      <div id="media-advanced-filters" className={'media-selects'+(filtersOpen?' is-open':'')}>
        <label>平台<select aria-label="平台" value={vendor} onChange={e=>{setVendor(e.target.value);setLimit(pageSize);}}><option value="all">全部平台</option>{availableVendors.map(id=><option key={id} value={id}>{vendorMap.get(id)?.name??id}</option>)}</select></label>
        <label>计价单位<select aria-label="计价单位" value={unit} onChange={e=>{setUnit(e.target.value as MediaUnit|'all');setSort('model');setLimit(pageSize);}}><option value="all">全部单位</option>{availableUnits.map(id=><option key={id} value={id}>元 / {MEDIA_UNITS[id].label}</option>)}</select></label>
        <label>计费项<select aria-label="计费项" value={charge} onChange={e=>{setCharge(e.target.value as MediaCharge|'all');setSort('model');setLimit(pageSize);}}><option value="all">全部计费项</option>{availableCharges.map(id=><option key={id} value={id}>{MEDIA_CHARGES[id]}</option>)}</select></label>
        <label>排序<select aria-label="排序" value={sort} onChange={e=>{setSort(e.target.value as Sort);setLimit(pageSize);}}><option value="model">模型名称</option><option value="price-asc" disabled={unit==='all'||charge==='all'}>单价从低到高</option><option value="price-desc" disabled={unit==='all'||charge==='all'}>单价从高到低</option></select></label>
      </div>
      <div className="media-filter-foot"><span>{matches.length} 个报价 · {! (unit!=='all'&&charge!=='all')?'选择相同计价单位与计费项后可按价格排序':'仍需核对各报价规格与使用条件'}</span><TextButton onClick={()=>selectCategory(category)}>重置筛选</TextButton></div>
    </section>
    <div className="media-body">
      <section className="media-results" aria-label="模型报价">
        {matches.length===0?<div className="empty"><Icon name="search" size={34}/><h3>没有匹配的报价</h3><p>试试其他模型名或重置筛选。</p></div>:<>
          <div className="media-table-head"><span>模型 / 平台</span><span>计费规格</span><span>官方单价</span><span>操作</span></div>
          {matches.slice(0,limit).map(q=><article className={'media-quote'+(selected?.id===q.id?' selected':'')} key={q.id}>
            <div className="media-quote-model"><BrandIcon name={q.modelId} vendorIcon={vendorMap.get(q.vendorId)?.icon} vendorName={vendorMap.get(q.vendorId)?.name} size={28}/><div><strong>{q.modelId}</strong><small>{vendorMap.get(q.vendorId)?.name??q.vendorId}</small></div></div>
            <div className="media-spec"><span className="media-charge">{MEDIA_CHARGES[q.charge]}</span><span>{q.condition}</span><a href={q.sourceUrl} target="_blank" rel="noreferrer">官方来源 ↗ · {q.checkedAt}</a></div>
            <div className="media-price"><strong>¥{mediaMoney(q.price)}</strong><small> / {MEDIA_UNITS[q.unit].label}</small></div>
            <div className="media-actions"><button type="button" className="media-estimate" aria-pressed={selected?.id===q.id} onClick={()=>choose(q)}>估算</button></div>
          </article>)}
          {limit<matches.length&&<button className="media-more" onClick={()=>setLimit(n=>n+pageSize)}>加载更多 · {Math.min(limit,matches.length)} / {matches.length}</button>}
        </>}
      </section>
      <aside className={'media-calculator'+(selected?' is-active':'')} aria-label="成本估算">
        <div className="media-calc-title"><Icon name="pricing" size={22}/><h3>成本估算</h3></div>
        {selected?<><div className="media-calc-model"><strong>{selected.modelId}</strong><small>{vendorMap.get(selected.vendorId)?.name??selected.vendorId} · {MEDIA_CHARGES[selected.charge]}</small><small>{selected.condition}</small></div>
          <label>{MEDIA_UNITS[selected.unit].quantity}<input type="number" min="0" max="1000000000000" step={MEDIA_UNITS[selected.unit].whole?'1':'any'} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
          <div className="media-total" aria-live="polite"><span>此计费项预计费用</span><strong>{selectedCost===null?'—':'¥'+mediaMoney(selectedCost)}</strong><small>{selectedCost===null?'请输入有效用量':'¥'+mediaMoney(selected.price)+' / '+MEDIA_UNITS[selected.unit].label}</small></div>
          <p>按实际计费量计算，未含其他输入、输出费用、套餐折扣、最低计费量或平台取整。字符数以供应商规则统计。</p>
          <a href={selected.sourceUrl} target="_blank" rel="noreferrer">核对官方计费规则 ↗</a><TextButton onClick={()=>setSelected(null)}>清空估算</TextButton>
        </>:<div className="media-calc-empty"><Icon name="table" size={34}/><p>点击任意报价的「估算」，输入预计用量即可计算该计费项费用。</p></div>}
      </aside>
    </div>
    <p className="media-note">当前收录可明确核验的按量报价；复杂条件、促销价和 Token 计费的多模态模型不强行换算。数据按来源独立刷新，核对日期保留在每条报价中。</p>
  </main>;
}
