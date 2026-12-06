import { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icons';
import { TextButton } from '../ui/controls';
import { buildSnippets, type Snippets } from '../lib/snippets';
import type { ApiCompat, ModelView } from '../types';

interface IntegrationCardProps {
  model: ModelView;
  onCopy: (text: string, label: string) => void;
}

const COMPAT_LABEL: Record<ApiCompat, string> = {
  openai: 'OpenAI 格式',
  anthropic: 'Anthropic 格式',
  gemini: 'Gemini 格式',
  native: '原生协议',
};

const TAB_LABEL: Record<keyof Snippets, string> = {
  curl: 'cURL',
  python: 'Python',
  node: 'Node',
  anthropic: 'Anthropic',
};

function isStale(date: string | undefined): boolean {
  if (!date) return false;
  const checked = Date.parse(date);
  return Number.isFinite(checked) && Date.now() - checked > 180 * 24 * 60 * 60 * 1000;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** 详情页接入信息：默认折叠，展开后展示基址与代码示例 */
export function IntegrationCard({ model, onCopy }: IntegrationCardProps) {
  const vendor = model.vendor;
  const baseUrl = model.apiBase ?? vendor.apiBase;
  const snippets = useMemo(
    () =>
      baseUrl
        ? buildSnippets({
            modelId: model.modelId,
            vendor,
            baseUrl,
            chatPath: vendor.chatPath,
            anthropicBase: vendor.anthropicBase,
          })
        : null,
    [model.modelId, vendor, baseUrl],
  );
  const tabs = snippets ? (Object.keys(snippets) as (keyof Snippets)[]) : [];
  const [tab, setTab] = useState<keyof Snippets>('curl');
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setTab('curl');
    setExpanded(false);
  }, [model.modelId]);

  const active = (tabs.includes(tab) ? tab : 'curl') as keyof Snippets;
  const code = snippets?.[active] ?? '';

  return (
    <div className="integ-shell">
      <button
        type="button"
        className="integ-fold"
        aria-expanded={expanded}
        aria-label={expanded ? '收起接入信息' : '展开接入信息'}
        onClick={() => setExpanded((value) => !value)}
      >
        <Icon name="key" size={16} className="ic--sm" />
        <span className="integ-fold__title">接入</span>
        {baseUrl ? <code className="integ-fold__host">{hostOf(baseUrl)}</code> : null}
        <Icon name="chevron-down" size={16} className={`ic--sm integ-fold__chevron${expanded ? ' is-open' : ''}`} />
      </button>

      {expanded ? (
        <div className="integ">
          {!baseUrl || !snippets ? (
            <>
              <div className="integ__empty">该平台尚未收录 API 基址，请查看官方文档。</div>
              {vendor.docsUrl ? (
                <a className="integ__link" href={vendor.docsUrl} target="_blank" rel="noreferrer noopener">
                  接入文档
                  <Icon name="external" size={12} className="ic--sm" />
                </a>
              ) : null}
            </>
          ) : (
            <>
              <div className="integ__row">
                <span className="integ__label">API Base</span>
                <code className="integ__base">{baseUrl}</code>
                <TextButton
                  className="integ__copy"
                  aria-label="复制 API Base"
                  onClick={() => onCopy(baseUrl, 'API Base')}
                >
                  <Icon slot="icon" name="copy" size={14} className="ic--sm" />
                  复制
                </TextButton>
              </div>
              <div className="integ__meta">
                {(vendor.compat ?? []).map((item) => (
                  <span key={item} className="tag integ__tag">
                    {COMPAT_LABEL[item]}
                  </span>
                ))}
                {vendor.authScheme ? <span className="integ__auth">{vendor.authScheme}</span> : null}
                {vendor.apiVerifiedAt ? (
                  <span className={isStale(vendor.apiVerifiedAt) ? 'integ__stale' : 'integ__verified'}>
                    {isStale(vendor.apiVerifiedAt) ? '可能过期' : '已核对'} · {vendor.apiVerifiedAt}
                  </span>
                ) : null}
              </div>
              {vendor.apiBaseNote ? <div className="integ__note">{vendor.apiBaseNote}</div> : null}

              <div className="integ__tabs" role="tablist" aria-label="代码示例语言">
                {tabs.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={active === item}
                    aria-label={`查看 ${TAB_LABEL[item]} 示例`}
                    className={active === item ? 'is-on' : undefined}
                    onClick={() => setTab(item)}
                  >
                    {TAB_LABEL[item]}
                  </button>
                ))}
              </div>
              <div className="integ__snippet">
                <div className="integ__snippet-head">
                  <span>请求示例 · {TAB_LABEL[active]}</span>
                  <button
                    type="button"
                    className="integ__code-copy"
                    aria-label={`复制 ${TAB_LABEL[active]} 示例`}
                    onClick={() => onCopy(code, `${TAB_LABEL[active]} 示例`)}
                  >
                    <Icon name="copy" size={14} className="ic--sm" />
                    复制片段
                  </button>
                </div>
                <pre>
                  <code>{code}</code>
                </pre>
              </div>
              <div className="integ__caveat">示例只覆盖请求结构，工具调用、JSON 模式、流式等能力以官方文档为准。</div>
              <div className="integ__links">
                {vendor.docsUrl ? (
                  <a href={vendor.docsUrl} target="_blank" rel="noreferrer noopener">
                    接入文档
                    <Icon name="external" size={12} className="ic--sm" />
                  </a>
                ) : null}
                {vendor.apiKeysUrl ? (
                  <a href={vendor.apiKeysUrl} target="_blank" rel="noreferrer noopener">
                    获取 API Key
                    <Icon name="external" size={12} className="ic--sm" />
                  </a>
                ) : null}
                {vendor.sdk?.length ? <span className="integ__sdk">SDK：{vendor.sdk.join(' / ')}</span> : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
