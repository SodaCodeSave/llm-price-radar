import { useMemo, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilterChip } from '../ui/controls';
import type { ModelGroup, ModelView } from '../types';

interface CostEstimatorProps {
  group: ModelGroup;
}

/** 常用规模预设，单位：万 tokens */
const PRESETS = [
  { label: '小量', input: 100, output: 30 },
  { label: '日常', input: 500, output: 150 },
  { label: '重度', input: 3000, output: 1000 },
];

/** 万元转成元，用于金额展示 */
function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 100000) return `¥${(value / 10000).toFixed(1)} 万`;
  if (value >= 1000) return `¥${value.toFixed(0)}`;
  if (value >= 1) return `¥${value.toFixed(2)}`;
  if (value > 0) return `¥${value.toFixed(3)}`;
  return '¥0';
}

function costOf(entry: ModelView, inputWan: number, outputWan: number): number | null {
  if (entry.free) return 0;
  const input = entry.inputPerM;
  const output = entry.outputPerM;
  if (input === null && output === null) return null;
  const inputTokens = Math.max(0, inputWan) * 10000;
  const outputTokens = Math.max(0, outputWan) * 10000;
  return ((inputTokens * (input ?? 0) + outputTokens * (output ?? 0)) / 1_000_000);
}

function parseWan(value: string): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/** 按每月 token 用量估算账单，并在同款跨平台条目中排出最省的一家 */
export function CostEstimator({ group }: CostEstimatorProps) {
  const [inputWan, setInputWan] = useState('500');
  const [outputWan, setOutputWan] = useState('150');
  const [open, setOpen] = useState(false);

  const inputValue = parseWan(inputWan);
  const outputValue = parseWan(outputWan);
  const tokens = inputValue + outputValue;

  const rows = useMemo(() => {
    return group.compareEntries
      .map((entry) => ({ entry, cost: costOf(entry, inputValue, outputValue) }))
      .filter((row): row is { entry: ModelView; cost: number } => row.cost !== null)
      .sort((a, b) => a.cost - b.cost);
  }, [group.compareEntries, inputValue, outputValue]);

  const cheapest = rows[0] ?? null;
  const current = rows.find((row) => row.entry.id === group.display.id) ?? null;
  const gap =
    current && cheapest && cheapest.cost > 0 && current.cost > cheapest.cost
      ? Math.round((current.cost / cheapest.cost - 1) * 100)
      : 0;

  return (
    <div className="cost">
      <button
        type="button"
        className="cost__head"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Icon name="pricing" size={16} className="ic--sm" />
        <span>按用量估算</span>
        <span className="cost__head-value">
          {tokens > 0 ? `每月 ${inputValue} 万输入 + ${outputValue} 万输出` : '填写月用量'}
        </span>
        <Icon name="chevron-down" size={16} className={`ic--sm cost__caret${open ? ' cost__caret--open' : ''}`} />
      </button>

      {open ? (
        <div className="cost__body">
          <div className="cost__inputs">
            <label className="cost__field">
              <span>每月输入</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={inputWan}
                onChange={(event) => setInputWan(event.target.value)}
              />
              <span className="cost__unit">万 tokens</span>
            </label>
            <label className="cost__field">
              <span>每月输出</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={outputWan}
                onChange={(event) => setOutputWan(event.target.value)}
              />
              <span className="cost__unit">万 tokens</span>
            </label>
          </div>

          <div className="cost__presets">
            {PRESETS.map((preset) => (
              <FilterChip
                key={preset.label}
                label={`${preset.label} ${preset.input}/${preset.output} 万`}
                selected={inputWan === String(preset.input) && outputWan === String(preset.output)}
                onClick={() => {
                  setInputWan(String(preset.input));
                  setOutputWan(String(preset.output));
                }}
              />
            ))}
          </div>

          {rows.length ? (
            <>
              <div className="cost__result">
                <div>
                  <span className="cost__result-label">按 {group.display.vendor.name} 现价估算</span>
                  <strong className="cost__result-value">
                    {current ? formatMoney(current.cost) : '—'}
                    <small>/ 月</small>
                  </strong>
                </div>
                {gap > 0 && cheapest ? (
                  <div className="cost__tip">
                    换到 {cheapest.entry.vendor.name} 每月省 {formatMoney(current!.cost - cheapest.cost)}
                  </div>
                ) : null}
              </div>

              {rows.length > 1 ? (
                <table className="detail-table cost__table">
                  <thead>
                    <tr>
                      <th>平台</th>
                      <th>月成本</th>
                      <th>对比</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 4).map((row) => {
                      const diff = current && current.cost > 0 ? row.cost / current.cost : null;
                      return (
                        <tr key={row.entry.id} className={row === cheapest ? 'is-lowest' : undefined}>
                          <td>
                            <span className="cost__vendor">
                              <BrandIcon
                                name={row.entry.vendor.name}
                                icon={row.entry.vendor.icon}
                                size={14}
                                fallbackColor={row.entry.vendor.color}
                                fallbackLabel={row.entry.vendor.shortName}
                              />
                              {row.entry.vendor.name}
                            </span>
                          </td>
                          <td>{formatMoney(row.cost)}</td>
                          <td>
                            {row === cheapest
                              ? '最低'
                              : diff !== null
                                ? `贵 ${Math.round((diff - 1) * 100)}%`
                                : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : null}

              <p className="cost__note">
                按当前时段单价线性折算，未计入阶梯折扣、缓存命中与免费额度；仅供预算参考。
              </p>
            </>
          ) : (
            <p className="cost__note">该条目没有可用的 token 单价，无法估算。</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
