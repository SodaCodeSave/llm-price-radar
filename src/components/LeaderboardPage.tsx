import { useMemo, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilterChip, IconButton, OutlinedTextField } from '../ui/controls';
import { AA_DOC_URL, formatUsd, normalizeName } from '../lib/aa';
import { SCORE_SOURCE_LABEL, isScoreStale } from '../lib/capabilities';
import { formatPrice, normalizeModelKey } from '../lib/pricing';
import agentSnapshot from '../data/aa-coding-agents.json';
import type {
  AAEntry,
  AAEntryMatch,
  AADataset,
  CodingAgentDataset,
  CodingAgentRow,
  LMArenaDataset,
  LMArenaEntry,
  LeaderboardSort,
  ModelView,
} from '../types';

/** AA Coding Agent 快照：随站点发布，运行时不做远程请求 */
const CODING_AGENTS = agentSnapshot as unknown as CodingAgentDataset;

interface LeaderboardPageProps {
  aa: AADataset;
  lmarena: LMArenaDataset;
  /** AA 条目 -> 本地在售条目 */
  matches: Map<string, AAEntryMatch>;
  /** 归一化模型键 -> 本地在售条目，用于 LMArena 行跳转 */
  localByKey: Map<string, ModelView>;
  onOpenModel: (model: ModelView) => void;
}

type ScoreSourceView = 'aa' | 'lmarena' | 'agents';

/** Coding Agent 榜自己的排序键，与另外两榜不共用 */
type AgentSort = 'index' | 'cost' | 'speed';

const AGENT_SORTS: { key: AgentSort; label: string }[] = [
  { key: 'index', label: 'Coding Agent 指数' },
  { key: 'cost', label: '单任务成本' },
  { key: 'speed', label: 'Agent 用时' },
];

const AA_SORT_LABEL: Record<LeaderboardSort, string> = {
  intelligence: '智能指数',
  overall: '综合分',
  value: '性价比',
  price: '输入价格',
  context: '上下文',
  coding: 'Agent 编程',
  math: '科学推理',
  speed: '输出速度',
  ttft: '首字延迟',
};

const AA_SORTS: LeaderboardSort[] = [
  'intelligence',
  'value',
  'coding',
  'math',
  'speed',
  'ttft',
  'price',
  'context',
];

const ARENA_SORTS: LeaderboardSort[] = ['overall', 'coding', 'math', 'price'];

/** LMArena 只有竞技分与本地价格，沿用 AA 的标签会误导读者的量纲 */
const ARENA_SORT_LABEL: Partial<Record<LeaderboardSort, string>> = {
  overall: '综合分',
  coding: '编程',
  math: '数学',
  price: '本地价格',
};

/** AA 页面没有单独的编程 / 数学指数，用最接近的分项原始分代替 */
const BENCH_CODING = 'terminalbench-hard';
const BENCH_SCIENCE = 'gpqa-diamond';
const BENCH_TITLE: Record<string, string> = {
  [BENCH_CODING]: 'Terminal-Bench Hard：终端环境下的代码 Agent 完成率',
  [BENCH_SCIENCE]: 'GPQA Diamond：研究生级科学问答',
};

/** 分项原始分（0~1）转百分比文本 */
function benchText(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)}%`;
}

/** 秒数转「1h 23m」或「42m」 */
function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

/** 空值恒排最后，不参与比较 */
function desc(a: number | null | undefined, b: number | null | undefined): number {
  return (b ?? -Infinity) - (a ?? -Infinity);
}

function asc(a: number | null | undefined, b: number | null | undefined): number {
  return (a ?? Infinity) - (b ?? Infinity);
}

function hasAaScore(entry: AAEntry): boolean {
  if (
    entry.intelligenceIndex !== null ||
    entry.codingIndex != null ||
    entry.mathIndex != null ||
    entry.outputSpeed != null ||
    entry.latencyFirstToken != null
  ) {
    return true;
  }
  const bench = entry.benchmarks;
  return Boolean(bench && Object.values(bench).some((value) => value !== null));
}

/** 榜内同源名次，跨榜单不比较原始分 */
function rankLabel(rank: number | null | undefined, total: number): string {
  return rank ? `同源第 ${rank} / ${total}` : '';
}

export function LeaderboardPage({
  aa,
  lmarena,
  matches,
  localByKey,
  onOpenModel,
}: LeaderboardPageProps) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<ScoreSourceView>('aa');
  const [sort, setSort] = useState<LeaderboardSort>('intelligence');
  const [agentSort, setAgentSort] = useState<AgentSort>('index');
  const [agentDedupe, setAgentDedupe] = useState(true);
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [reasoningOnly, setReasoningOnly] = useState(false);

  const q = normalizeName(query);

  const aaRows = useMemo(() => {
    const list = aa.models.filter((entry) => {
      if (!hasAaScore(entry) && entry.price1mInput === null) return false;
      if (matchedOnly && !matches.has(entry.id)) return false;
      if (openOnly && !entry.openWeights) return false;
      if (reasoningOnly && !entry.isReasoning) return false;
      if (!q) return true;
      return normalizeName(entry.name).includes(q) || normalizeName(entry.creator).includes(q);
    });
    return [...list].sort((a, b) => {
      if (sort === 'value') {
        const av = matches.get(a.id)?.valueIndex ?? -1;
        const bv = matches.get(b.id)?.valueIndex ?? -1;
        return bv - av || desc(a.intelligenceIndex, b.intelligenceIndex);
      }
      if (sort === 'price') return asc(a.price1mInput, b.price1mInput);
      if (sort === 'context') return desc(a.contextWindow, b.contextWindow);
      if (sort === 'coding') return desc(a.benchmarks?.[BENCH_CODING], b.benchmarks?.[BENCH_CODING]);
      if (sort === 'math') return desc(a.benchmarks?.[BENCH_SCIENCE], b.benchmarks?.[BENCH_SCIENCE]);
      if (sort === 'speed') return desc(a.outputSpeed, b.outputSpeed);
      if (sort === 'ttft') return asc(a.latencyFirstToken, b.latencyFirstToken);
      if (sort === 'overall') return desc(a.intelligenceIndex, b.intelligenceIndex);
      return desc(a.intelligenceIndex, b.intelligenceIndex);
    });
  }, [aa.models, q, sort, matchedOnly, openOnly, reasoningOnly, matches]);

  const arenaRows = useMemo(() => {
    const list = lmarena.models.filter((entry) => {
      if (!q) return true;
      return normalizeName(entry.name).includes(q) || normalizeName(entry.organization).includes(q);
    });
    return [...list].sort((a, b) => {
      if (sort === 'coding') return desc(a.coding, b.coding);
      if (sort === 'math') return desc(a.math, b.math);
      if (sort === 'price') {
        const av = localByKey.get(a.key)?.blendedPerM ?? null;
        const bv = localByKey.get(b.key)?.blendedPerM ?? null;
        return asc(av, bv);
      }
      return desc(a.overall, b.overall);
    });
  }, [lmarena.models, q, sort, localByKey]);

  const agentRows = useMemo(() => {
    const list = CODING_AGENTS.rows.filter((row) => {
      if (!q) return true;
      return (
        normalizeName(row.label ?? '').includes(q) ||
        normalizeName(row.model ?? '').includes(q) ||
        normalizeName(row.agentName ?? '').includes(q)
      );
    });
    // 同一模型被多个 harness 测过，默认只保留最高的那一条
    const picked = agentDedupe
      ? [...list.reduce((best, row) => {
          const key = normalizeModelKey(row.model ?? row.label ?? '');
          const current = best.get(key);
          if (!current || row.index > current.index) best.set(key, row);
          return best;
        }, new Map<string, CodingAgentRow>()).values()]
      : list;
    return [...picked].sort((a, b) => {
      if (agentSort === 'cost') return asc(a.costPerTask, b.costPerTask);
      if (agentSort === 'speed') return asc(a.agentSeconds, b.agentSeconds);
      return desc(a.index, b.index);
    });
  }, [q, agentSort, agentDedupe]);

  const rows = source === 'aa' ? aaRows : source === 'lmarena' ? arenaRows : agentRows;
  const visibleSorts = source === 'aa' ? AA_SORTS : ARENA_SORTS;
  const sortLabel = (key: LeaderboardSort) =>
    source === 'aa' ? AA_SORT_LABEL[key] : (ARENA_SORT_LABEL[key] ?? AA_SORT_LABEL[key]);

  const maxIntelligence = useMemo(
    () => Math.max(1, ...aa.models.map((entry) => entry.intelligenceIndex ?? 0)),
    [aa.models],
  );
  const maxArena = useMemo(
    () => Math.max(1, ...lmarena.models.map((entry) => entry.overall ?? 0)),
    [lmarena.models],
  );
  const maxAgentIndex = useMemo(
    () => Math.max(1, ...CODING_AGENTS.rows.map((row) => row.index)),
    [],
  );

  /** 名次分母用全榜条目数，快照只保留能匹配本地价格的那部分 */
  const arenaTotal = lmarena.totalModels && lmarena.totalModels > 0 ? lmarena.totalModels : lmarena.models.length;

  const scoredCount = aa.models.filter((entry) => entry.intelligenceIndex !== null).length;
  const matchedCount = matches.size;
  const agentMatchedCount = CODING_AGENTS.rows.filter((row) => localByKey.has(normalizeModelKey(row.model ?? ''))).length;
  // AA 每周都会重抓，但评测分数可能长期不变；日期用分数最近一次变化的时刻
  const sourceDate =
    source === 'aa'
      ? (aa.scoresUpdatedAt ?? aa.fetchedAt)
      : source === 'lmarena'
        ? lmarena.publishDate
        : CODING_AGENTS.fetchedAt;
  const sourceStale = isScoreStale(sourceDate);

  const switchSource = (next: ScoreSourceView) => {
    if (next === source) return;
    setSource(next);
    if (next !== 'agents') setSort(next === 'aa' ? 'intelligence' : 'overall');
  };

  return (
    <div>
      <div className="page-head">
        <h2>能力排行榜</h2>
        <p>
          AA 提供智能指数、速度与首字延迟；LMArena 提供盲测竞技分与编程 / 数学分类分；
          AA 编程 Agent 榜按「模型 × harness」给出 Coding Agent 指数与单任务成本。
          三套分数量纲不同，只在同一榜单内排序，不合成综合分。
        </p>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat__label">
            <Icon name="pricing" size={12} className="ic--sm" />
            {source === 'agents' ? '榜上组合' : '榜上模型'}
          </div>
          <div className="stat__value">
            {source === 'aa' ? aa.models.length : source === 'lmarena' ? lmarena.models.length : CODING_AGENTS.rows.length}
            <small>个</small>
          </div>
          <div className="stat__sub">
            {source === 'aa'
              ? `其中 ${scoredCount} 个有智能指数`
              : source === 'lmarena'
                ? `其中 ${lmarena.models.filter((m) => m.coding !== null).length} 个有编程分`
                : `${CODING_AGENTS.rows.filter((r) => !r.isRouter).length} 个单一模型，其余为路由组合`}
          </div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="grid" size={12} className="ic--sm" />
            已匹配本地价格
          </div>
          <div className="stat__value">
            {source === 'aa'
              ? matchedCount
              : source === 'lmarena'
                ? lmarena.models.filter((m) => localByKey.has(m.key)).length
                : agentMatchedCount}
            <small>个</small>
          </div>
          <div className="stat__sub">可点击跳转价格详情</div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="cloud" size={12} className="ic--sm" />
            数据来源
          </div>
          <div className="stat__value" style={{ fontSize: 18, lineHeight: '26px' }}>
            {source === 'agents' ? 'AA 编程 Agent' : SCORE_SOURCE_LABEL[source]}
          </div>
          <div className="stat__sub">
            {sourceDate
              ? `${new Date(sourceDate).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })} ${source === 'lmarena' ? '评测日期' : '评测更新'}`
              : '日期未知'}
          </div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="info" size={12} className="ic--sm" />
            同步状态
          </div>
          <div className="stat__value" style={{ fontSize: 14, lineHeight: '24px', fontWeight: 500 }}>
            {sourceStale ? '可能过期' : '随站点发布'}
          </div>
          <div className="stat__sub">{sourceStale ? `评测日期超过 90 天` : '快照随站点发布'}</div>
        </div>
      </div>

      <div className="search-region" style={{ marginTop: 8 }}>
        <OutlinedTextField
          className="search-field"
          value={query}
          placeholder="搜索模型或厂商"
          onInput={(event: Event) => setQuery((event.target as HTMLInputElement).value)}
          aria-label="搜索排行榜"
        >
          <span slot="leading-icon" className="search-icon">
            <Icon name="search" size={20} className="ic--20" />
          </span>
          {query ? (
            <IconButton slot="trailing-icon" aria-label="清空搜索" onClick={() => setQuery('')}>
              <Icon name="close" size={18} className="ic--18" />
            </IconButton>
          ) : null}
        </OutlinedTextField>

        <div className="filter-row">
          <FilterChip label="AA 评测" selected={source === 'aa'} onClick={() => switchSource('aa')} />
          <FilterChip label="LMArena 竞技场" selected={source === 'lmarena'} onClick={() => switchSource('lmarena')} />
          <FilterChip label="AA 编程 Agent" selected={source === 'agents'} onClick={() => switchSource('agents')} />
          <span className="filter-divider" />
          {source === 'agents'
            ? AGENT_SORTS.map((item) => (
                <FilterChip
                  key={item.key}
                  label={item.label}
                  selected={agentSort === item.key}
                  onClick={() => setAgentSort(item.key)}
                />
              ))
            : visibleSorts.map((key) => (
                <FilterChip key={key} label={sortLabel(key)} selected={sort === key} onClick={() => setSort(key)} />
              ))}
          {source === 'aa' ? (
            <>
              <span className="filter-divider" />
              <FilterChip label="仅在售于本地" selected={matchedOnly} onClick={() => setMatchedOnly((v) => !v)} />
              <FilterChip label="开源权重" selected={openOnly} onClick={() => setOpenOnly((v) => !v)} />
              <FilterChip label="推理模型" selected={reasoningOnly} onClick={() => setReasoningOnly((v) => !v)} />
            </>
          ) : null}
          {source === 'agents' ? (
            <>
              <span className="filter-divider" />
              <FilterChip
                label="每模型只留最佳"
                selected={agentDedupe}
                onClick={() => setAgentDedupe((v) => !v)}
              />
            </>
          ) : null}
        </div>
      </div>

      <div className="result-bar">
        <span className="result-bar__count">
          共 {rows.length} {source === 'agents' ? '个组合' : '个模型'}
        </span>
        <span className="result-bar__hint">
          {source === 'aa'
            ? 'AA 快照 · 价格单位美元 / 百万 tokens'
            : source === 'lmarena'
              ? `LMArena ${lmarena.scoreScale} · 全榜 ${arenaTotal} 个 · 同源名次，不跨榜比较`
              : 'Coding Agent 指数 = FrontierCode + SWE-Atlas + Terminal-Bench 等权合成 · 成本为单任务均值'}
        </span>
        <span className="result-bar__spacer" />
        <a
          className="result-bar__link"
          href={source === 'aa' ? AA_DOC_URL : source === 'lmarena' ? lmarena.sourceUrl : CODING_AGENTS.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
        >
          <Icon name="external" size={14} className="ic--sm" />
          {source === 'aa'
            ? 'artificialanalysis.ai'
            : source === 'lmarena'
              ? 'huggingface.co/datasets/lmarena-ai'
              : 'artificialanalysis.ai/agents/coding-agents'}
        </a>
      </div>

      <div className={`lb ${source === 'aa' ? 'lb--aa' : source === 'lmarena' ? 'lb--arena' : 'lb--agents'}`}>
        <div className="lb__head">
          <span title="按当前排序的序号">#</span>
          <span>模型</span>
          {source === 'agents' ? (
            <>
              <span className="lb__num">Coding Agent 指数</span>
              <span className="lb__num">单任务成本</span>
              <span className="lb__num lb__col--speed">Agent 用时</span>
              <span className="lb__num">本地价格</span>
            </>
          ) : (
            <>
              <span className="lb__num">{source === 'aa' ? '智能指数 (AA)' : '综合分 (LMArena)'}</span>
              <span className="lb__num">{source === 'aa' ? 'Agent 编程' : '编程 (LMArena)'}</span>
              <span className="lb__num lb__col--math">{source === 'aa' ? '科学推理' : '数学 (LMArena)'}</span>
              <span className="lb__num lb__col--speed">{source === 'aa' ? '输出速度' : '投票数'}</span>
              {source === 'aa' ? (
                <>
                  <span className="lb__num lb__col--ttft">首字延迟</span>
                  <span className="lb__num">上下文</span>
                  <span className="lb__num">输入 / 输出</span>
                </>
              ) : (
                <span className="lb__num">上下文</span>
              )}
              <span className="lb__num">本地价格</span>
            </>
          )}
        </div>
        {rows.length === 0 ? (
          <div className="empty">
            <div className="empty__art">
              <Icon name="pricing" size={36} />
            </div>
            <h3>没有匹配的模型</h3>
            <p>换个关键词，或关掉部分筛选条件。</p>
          </div>
        ) : source === 'aa' ? (
          aaRows.map((entry, index) => {
            const local = matches.get(entry.id);
            const unscored = !hasAaScore(entry);
            return (
              <div
                className={`lb__row ${local ? 'lb__row--linked' : ''}`}
                key={entry.id}
                onClick={() => (local ? onOpenModel(local.model) : undefined)}
                role={local ? 'button' : undefined}
                tabIndex={local ? 0 : undefined}
                aria-label={local ? `查看 ${entry.name} 的价格详情` : undefined}
                onKeyDown={(event) => {
                  if (local && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault();
                    onOpenModel(local.model);
                  }
                }}
              >
                <span className="lb__rank">{index + 1}</span>
                <span className="lb__model">
                  <BrandIcon
                    name={entry.name}
                    icon={local?.model.iconBrand}
                    vendorName={entry.creator}
                    vendorIcon={local?.model.vendor.icon}
                    size={22}
                    fallbackColor={local?.model.vendor.color}
                    fallbackLabel={entry.creator}
                  />
                  <span className="lb__model-text">
                    <span className="lb__name">
                      <span className="lb__name-text">{entry.name}</span>
                      {entry.openWeights ? <span className="tag">开源</span> : null}
                      {entry.isReasoning ? <span className="tag">推理</span> : null}
                      {unscored ? (
                        <span className="tag" title="该榜单未收录评测，不代表能力低">
                          暂无评测
                        </span>
                      ) : null}
                    </span>
                    <span className="lb__creator">{entry.creator}</span>
                  </span>
                </span>
                <span className="lb__num">
                  <span className="lb__score">
                    {entry.intelligenceIndex === null ? '—' : entry.intelligenceIndex.toFixed(1)}
                  </span>
                  <span className="lb__bar">
                    <i style={{ width: `${((entry.intelligenceIndex ?? 0) / maxIntelligence) * 100}%` }} />
                  </span>
                  {local?.valueRank ? (
                    <span
                      className="lb__rank-badge"
                      title={`只在本站已收录且能匹配到 AA 评分的 ${matchedCount} 个模型之间比较`}
                    >
                      本地性价比 #{local.valueRank}/{matchedCount}
                      {local.valueIndex ? ` · ${local.valueIndex.toFixed(1)} 分/美元` : ''}
                    </span>
                  ) : null}
                </span>
                <span className="lb__num" title={BENCH_TITLE[BENCH_CODING]}>
                  {benchText(entry.benchmarks?.[BENCH_CODING])}
                </span>
                <span className="lb__num lb__col--math" title={BENCH_TITLE[BENCH_SCIENCE]}>
                  {benchText(entry.benchmarks?.[BENCH_SCIENCE])}
                </span>
                <span className="lb__num lb__col--speed">
                  {entry.outputSpeed == null ? '—' : `${entry.outputSpeed.toFixed(1)} tok/s`}
                </span>
                <span className="lb__num lb__col--ttft">
                  {entry.latencyFirstToken == null ? '—' : `${entry.latencyFirstToken.toFixed(2)} s`}
                </span>
                <span className="lb__num">
                  {entry.contextWindow ? `${Math.round(entry.contextWindow / 1000)}K` : '—'}
                </span>
                <span className="lb__num">
                  {formatUsd(entry.price1mInput)} / {formatUsd(entry.price1mOutput)}
                </span>
                <span className="lb__num">
                  {local ? (
                    <>
                      <span className="lb__local">
                        {formatPrice(local.model.inputPerM)} / {formatPrice(local.model.outputPerM)}
                      </span>
                      <span className="lb__local-unit">元/M · {local.model.vendor.name}</span>
                    </>
                  ) : (
                    <span className="lb__local-unit">未收录</span>
                  )}
                </span>
              </div>
            );
          })
        ) : source === 'lmarena' ? (
          arenaRows.map((entry: LMArenaEntry, index) => {
            const local = localByKey.get(entry.key);
            return (
              <div
                className={`lb__row ${local ? 'lb__row--linked' : ''}`}
                key={entry.key}
                onClick={() => (local ? onOpenModel(local) : undefined)}
                role={local ? 'button' : undefined}
                tabIndex={local ? 0 : undefined}
                aria-label={local ? `查看 ${entry.name} 的价格详情` : undefined}
                onKeyDown={(event) => {
                  if (local && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault();
                    onOpenModel(local);
                  }
                }}
              >
                <span className="lb__rank" title="按当前排序的序号">
                  {index + 1}
                </span>
                <span className="lb__model">
                  <BrandIcon
                    name={entry.name}
                    vendorName={entry.organization}
                    size={22}
                    fallbackLabel={entry.organization}
                  />
                  <span className="lb__model-text">
                    <span className="lb__name">
                      <span className="lb__name-text">{entry.name}</span>
                    </span>
                    <span className="lb__creator">{SCORE_SOURCE_LABEL.lmarena} · {entry.organization}</span>
                  </span>
                </span>
                <span className="lb__num">
                  <span className="lb__score">{entry.overall == null ? '—' : entry.overall.toFixed(0)}</span>
                  <span className="lb__bar">
                    <i style={{ width: `${((entry.overall ?? 0) / maxArena) * 100}%` }} />
                  </span>
                  <span className="lb__rank-badge">{rankLabel(entry.overallRank, arenaTotal)}</span>
                </span>
                <span className="lb__num">
                  {entry.coding == null ? '—' : entry.coding.toFixed(0)}
                  <span className="lb__rank-badge">{rankLabel(entry.codingRank, arenaTotal)}</span>
                </span>
                <span className="lb__num lb__col--math">
                  {entry.math == null ? '—' : entry.math.toFixed(0)}
                  <span className="lb__rank-badge">{rankLabel(entry.mathRank, arenaTotal)}</span>
                </span>
                <span className="lb__num lb__col--speed">
                  {entry.votes == null ? '—' : `${entry.votes.toLocaleString('zh-CN')} 票`}
                </span>
                <span className="lb__num">
                  {local?.contextLength ? `${Math.round(local.contextLength / 1000)}K` : '—'}
                </span>
                <span className="lb__num">
                  {local ? (
                    <>
                      <span className="lb__local">
                        {formatPrice(local.inputPerM)} / {formatPrice(local.outputPerM)}
                      </span>
                      <span className="lb__local-unit">元/M · {local.vendor.name}</span>
                    </>
                  ) : (
                    <span className="lb__local-unit">未收录</span>
                  )}
                </span>
              </div>
            );
          })
        ) : (
          agentRows.map((row, index) => {
            const local = localByKey.get(normalizeModelKey(row.model ?? ''));
            const componentText = row.components
              ? Object.values(row.components)
                  .map((item) => `${item.label} ${item.reward == null ? '—' : (item.reward * 100).toFixed(0)}`)
                  .join(' · ')
              : '';
            return (
              <div
                className={`lb__row ${local ? 'lb__row--linked' : ''}`}
                key={row.id}
                onClick={() => (local ? onOpenModel(local) : undefined)}
                role={local ? 'button' : undefined}
                tabIndex={local ? 0 : undefined}
                aria-label={local ? `查看 ${row.model} 的价格详情` : undefined}
                onKeyDown={(event) => {
                  if (local && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault();
                    onOpenModel(local);
                  }
                }}
              >
                <span className="lb__rank" title="按当前排序的序号">
                  {index + 1}
                </span>
                <span className="lb__model">
                  <BrandIcon
                    name={row.model ?? row.label ?? ''}
                    icon={local?.iconBrand}
                    vendorName={row.provider ?? undefined}
                    vendorIcon={local?.vendor.icon}
                    size={22}
                    fallbackColor={local?.vendor.color}
                    fallbackLabel={row.agentName ?? row.provider ?? ''}
                  />
                  <span className="lb__model-text">
                    <span className="lb__name">
                      <span className="lb__name-text">{row.label ?? row.model}</span>
                      {row.isRouter ? (
                        <span className="tag" title="多模型路由组合，分数不代表单一模型">
                          路由
                        </span>
                      ) : null}
                    </span>
                    <span className="lb__creator">
                      {row.agentName ?? row.agent} · {row.provider ?? '未知厂商'}
                    </span>
                  </span>
                </span>
                <span className="lb__num" title={componentText}>
                  <span className="lb__score">{(row.index * 100).toFixed(1)}</span>
                  <span className="lb__bar">
                    <i style={{ width: `${(row.index / maxAgentIndex) * 100}%` }} />
                  </span>
                </span>
                <span className="lb__num">
                  {row.costPerTask == null ? '—' : `$${row.costPerTask.toFixed(2)}`}
                  <span className="lb__local-unit">单任务</span>
                </span>
                <span className="lb__num lb__col--speed">
                  {row.agentSeconds == null ? '—' : formatDuration(row.agentSeconds)}
                </span>
                <span className="lb__num">
                  {local ? (
                    <>
                      <span className="lb__local">
                        {formatPrice(local.inputPerM)} / {formatPrice(local.outputPerM)}
                      </span>
                      <span className="lb__local-unit">元/M · {local.vendor.name}</span>
                    </>
                  ) : (
                    <span className="lb__local-unit">未收录</span>
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
