import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { FilledButton, FilterChip, OutlinedTextField } from '../ui/controls';
import { formatDateTime, holidayRuleRange, hasHolidayRule, THEME_LABEL } from '../lib/pricing';
import type { AppSettings } from '../lib/storage';
import type { DisplayUnit, ThemeMode } from '../types';

interface SettingsPageProps {
  settings: AppSettings;
  modelCount: number;
  vendorCount: number;
  datasetGeneratedAt: string;
  overseasVendorNames: string[];
  aaModelCount: number;
  aaFetchedAt: string;
  onPatch: (patch: Partial<AppSettings>) => void;
  onClear: () => void;
  onToast: (message: string) => void;
}

/** 公测版：数据随站点一起发布，由 GitHub Actions 定时抓取，本地不再发起任何请求 */
export function SettingsPage({
  settings,
  modelCount,
  vendorCount,
  datasetGeneratedAt,
  overseasVendorNames,
  aaModelCount,
  aaFetchedAt,
  onPatch,
  onClear,
  onToast,
}: SettingsPageProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const holidayRange = holidayRuleRange();
  const holidayCovered = hasHolidayRule();
  const currentYear = new Date().getFullYear();

  /* 汇率输入保留用户正在键入的原文，允许中途出现「7.」这类未完成的值 */
  const [rateDraft, setRateDraft] = useState(() => String(settings.usdCnyRate));
  const pushedRate = useRef(settings.usdCnyRate);
  useEffect(() => {
    if (settings.usdCnyRate === pushedRate.current) return;
    pushedRate.current = settings.usdCnyRate;
    setRateDraft(String(settings.usdCnyRate));
  }, [settings.usdCnyRate]);

  const changeRate = (raw: string) => {
    setRateDraft(raw);
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return;
    pushedRate.current = value;
    onPatch({ usdCnyRate: value });
  };

  return (
    <div>
      <div className="page-head">
        <p>
          显示偏好与数据说明。本页不涉及任何账号或密钥：价格数据由仓库的 GitHub Actions 定时抓取后随站点发布，
          打开即用，不会向第三方发起请求。
        </p>
      </div>

      {/* 外观 */}
      <section className="settings-group">
        <div className="settings-group__title">
          <Icon name="tune" size={16} className="ic--sm" />
          外观与显示
        </div>
        <div className="setting-block">
          <div className="setting-block__label">主题模式</div>
          <div className="segmented-row">
            {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
              <FilterChip
                key={mode}
                label={THEME_LABEL[mode]}
                selected={settings.theme === mode}
                onClick={() => onPatch({ theme: mode })}
              />
            ))}
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__label">价格计量单位</div>
          <div className="segmented-row">
            {(
              [
                { value: 'per_1m_tokens', label: '元 / 百万 tokens' },
                { value: 'per_1k_tokens', label: '元 / 千 tokens' },
              ] as { value: DisplayUnit; label: string }[]
            ).map((item) => (
              <FilterChip
                key={item.value}
                label={item.label}
                selected={settings.displayUnit === item.value}
                onClick={() => onPatch({ displayUnit: item.value })}
              />
            ))}
          </div>
          <div className="setting-block__hint">
            各家官方定价单位不一致，这里统一换算后展示；切换单位不会改动原始数据。
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__label">隐藏海外平台</div>
          <div className="segmented-row">
            <FilterChip
              label="显示"
              selected={!settings.hideOverseas}
              onClick={() => onPatch({ hideOverseas: false })}
            />
            <FilterChip
              label="隐藏"
              selected={settings.hideOverseas}
              onClick={() => onPatch({ hideOverseas: true })}
            />
          </div>
          <div className="setting-block__hint">
            {overseasVendorNames.length
              ? `将隐藏「${overseasVendorNames.join('」「')}」`
              : '当前数据没有标记为海外平台的厂商。'}
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__label">看板娘立绘</div>
          <div className="segmented-row">
            <FilterChip
              label="关闭"
              selected={!settings.moeCards}
              onClick={() => onPatch({ moeCards: false })}
            />
            <FilterChip
              label="开启"
              selected={settings.moeCards}
              onClick={() => onPatch({ moeCards: true })}
            />
          </div>
          <div className="setting-block__hint">
            开启后鼠标悬停价格卡片，右侧会淡出该模型对应的 AI 娘，头部留在卡片右上、身体被卡边裁切。
            立绘不预加载，首次悬停才开始下载（单张约 1MB）；触屏设备没有悬停，不显示。
          </div>
        </div>
      </section>

      {/* 币种换算 */}
      <section className="settings-group">
        <div className="settings-group__title">
          <Icon name="pricing" size={16} className="ic--sm" />
          币种换算
        </div>
        <div className="setting-block">
          <div className="setting-block__label">美元汇率</div>
          <OutlinedTextField
            type="number"
            value={rateDraft}
            onInput={(event: Event) => changeRate((event.target as HTMLInputElement).value)}
            label="1 美元 = 人民币"
            supportingText="排行榜与套餐页共用此汇率，只换算展示，不改动原始数据"
            style={{ width: 220 }}
          />
        </div>
        <div className="setting-block">
          <div className="setting-block__label">套餐页显示</div>
          <div className="segmented-row">
            <FilterChip
              label="保留原币种"
              selected={!settings.plansShowCny}
              onClick={() => onPatch({ plansShowCny: false })}
            />
            <FilterChip
              label="全部显示人民币"
              selected={settings.plansShowCny}
              onClick={() => onPatch({ plansShowCny: true })}
            />
          </div>
          <div className="setting-block__hint">
            开启后美元套餐按上方汇率折算成人民币，价格档位也统一按人民币筛选；支付方式筛选仍按原价币种。
          </div>
        </div>
      </section>

      {/* 数据来源 */}
      <section className="settings-group">
        <div className="settings-group__title">
          <Icon name="cloud" size={16} className="ic--sm" />
          数据来源与更新
        </div>
        <div className="setting-row">
          <div className="setting-row__text">
            <strong>
              {modelCount} 条模型价格 · {vendorCount} 家平台
            </strong>
            <span>
              当前读取站点内置数据
              {datasetGeneratedAt ? ` · 数据集生成于 ${formatDateTime(datasetGeneratedAt)}` : ''}
            </span>
            <span>
              GitHub Actions 每周一 03:00（UTC+8）抓取官方定价页与 AA 排行榜，提交后自动重新部署；页面本身是纯静态站点。
            </span>
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__hint" style={{ marginTop: 0 }}>
            想立刻更新？在仓库 Actions 页手动运行 <code>update-data</code> 工作流，或本地执行
            <code> npm run data:siliconflow</code> / <code>npm run data:aa</code> 后提交 JSON 变更。
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__label">时段价节假日规则</div>
          <div className="setting-block__hint" style={{ marginTop: 0 }}>
            已收录 {holidayRange.years.join(' / ')} 年（截至 {holidayRange.updatedAt}）。
            {holidayCovered
              ? '当前年份的法定节假日与调休安排已覆盖，峰谷价判定按官方安排执行。'
              : `当前年份（${currentYear}）的安排尚未收录，峰谷价只按周末判定，节假日档可能偏差。`}
          </div>
        </div>
      </section>

      {/* 排行榜口径 */}
      <section className="settings-group">
        <div className="settings-group__title">
          <Icon name="pricing" size={16} className="ic--sm" />
          Artificial Analysis 排行榜
        </div>
        <div className="setting-row">
          <div className="setting-row__text">
            <strong>{aaModelCount} 个模型 · 内置快照</strong>
            <span>快照抓取于 {formatDateTime(aaFetchedAt)}</span>
            <span>
              排行榜数据与价格库同批抓取，随站点发布；不提供在线 Key 配置，避免公网分发密钥。
            </span>
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__label">性价比排名口径</div>
          <div className="setting-block__hint" style={{ marginTop: 0 }}>
            性价比 = <code>智能指数 ÷ 综合价</code>。一张卡片有输入、输出两个价格，综合价按 3:1 加权折算成单一数值；
            默认排序即该比值从高到低的名次，没有 AA 数据的模型排在后面、按价格升序。
          </div>
        </div>
      </section>

      {/* 关于 */}
      <section className="settings-group">
        <div className="settings-group__title">
          <Icon name="info" size={16} className="ic--sm" />
          关于与扩展
        </div>
        <div className="setting-block">
          <div className="setting-block__label">新增厂商</div>
          <div className="setting-block__hint" style={{ marginTop: 0 }}>
            编辑 <code>src/data/pricing.json</code>：在 <code>vendors</code> 里追加厂商（<code>icon</code> 填 LobeHub
            Icons 图标名），再在 <code>models</code> 里追加模型条目，界面、筛选与搜索会自动收录，无需改代码。
          </div>
        </div>
        <div className="setting-block">
          <div className="setting-block__label">看板娘立绘</div>
          <div className="setting-block__hint" style={{ marginTop: 0 }}>
            卡片上的 AI 娘立绘来源于{' '}
            <a href="https://xn--pssy23gqgbz2d718b.com/" target="_blank" rel="noreferrer noopener">
              蓝色大肥鱼
            </a>
            ，角色设计：
            <a
              href="https://space.bilibili.com/4456176"
              target="_blank"
              rel="noreferrer noopener"
            >
              上善无形
            </a>
            {' '}与{' '}
            <a
              href="https://space.bilibili.com/4168597"
              target="_blank"
              rel="noreferrer noopener"
            >
              ZipZipPipe
            </a>
            。版权归原作者所有，本项目仅作外链引用。
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-row__text">
            <strong>版本</strong>
            <span>LLM Price Radar v0.4.0 · 公测静态版 · Material Design 3</span>
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-row__text">
            <strong>价格仅供参考</strong>
            <span>实际计费以厂商官方账单为准；发现调价欢迎提 Issue 或直接改数据集。</span>
          </div>
        </div>
        <div className="setting-row">
          <div className="setting-row__text">
            <strong>清空本地数据</strong>
            <span>删除本地缓存的价格数据与显示偏好，下次打开会重新读取站点内置数据。</span>
          </div>
          <FilledButton
            className="btn--danger"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                onToast('再次点击确认清空本地数据');
                return;
              }
              onClear();
              setConfirmClear(false);
            }}
          >
            <Icon slot="icon" name="trash" size={18} className="ic--18" />
            {confirmClear ? '确认清空' : '清空'}
          </FilledButton>
        </div>
      </section>
    </div>
  );
}
