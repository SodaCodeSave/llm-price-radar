import { useMemo, useState } from 'react';
import raw from '../data/api-docs.json';
import { copyText } from '../lib/pricing';
import { TextButton } from '../ui/controls';
import { Icon } from './Icons';

interface DocField {
  name: string;
  type: string;
  description: string;
}

interface DocEndpoint {
  path: string;
  method: string;
  resource: string;
  key: string;
  count: number;
  title: string;
  description: string;
  fields: DocField[];
  integrationFields?: string[];
  sample: unknown;
}

interface ApiDocs {
  apiVersion: string;
  generatedAt: string;
  basePath: string;
  currency: string;
  endpoints: DocEndpoint[];
  legacy: { path: string; description: string }[];
  notes: string[];
}

const docs = raw as unknown as ApiDocs;

/** API 文档页：展示构建期生成的端点、字段与数据示例 */
export function ApiDocsPage() {
  const baseUrl = useMemo(() => new URL(docs.basePath, document.baseURI).href, []);
  const [open, setOpen] = useState<string | null>(docs.endpoints[0]?.path ?? null);
  const [copied, setCopied] = useState<string | null>(null);
  const curl = `curl -s '${baseUrl}models.json' | jq '.models[0]'`;

  const copy = async (text: string, key: string) => {
    const ok = await copyText(text);
    setCopied(ok ? key : null);
    window.setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div className="api-docs">
      <div className="page-head">
        <p>
          本站把价格、多模态报价、平台、套餐和调价历史发布为静态 JSON，任何语言都能直接读取。
          不需要注册、不需要 Key，也不会因为调用量产生费用。
        </p>
      </div>

      <section className="api-hero">
        <div className="api-hero__item">
          <span className="api-hero__label">版本</span>
          <strong>{docs.apiVersion}</strong>
          <small>REST · 只读</small>
        </div>
        <div className="api-hero__item">
          <span className="api-hero__label">资源端点</span>
          <strong>{docs.endpoints.length}</strong>
          <small>另有 {docs.legacy.length} 个旧版兼容端点</small>
        </div>
        <div className="api-hero__item">
          <span className="api-hero__label">数据生成于</span>
          <strong>{docs.generatedAt.slice(0, 10)}</strong>
          <small>每周随价格数据自动刷新</small>
        </div>
        <div className="api-hero__item">
          <span className="api-hero__label">计价币种</span>
          <strong>{docs.currency}</strong>
          <small>按资源的 unit 计价</small>
        </div>
      </section>

      <section className="api-section">
        <div className="api-section__head">
          <h3>快速开始</h3>
          <span>端点清单也可以从 index.json 动态获取</span>
        </div>
        <div className="api-code">
          <code>{curl}</code>
          <TextButton onClick={() => void copy(curl, 'curl')}>{copied === 'curl' ? '已复制' : '复制'}</TextButton>
        </div>
        <div className="api-code">
          <code>{`${baseUrl}index.json`}</code>
          <TextButton onClick={() => void copy(`${baseUrl}index.json`, 'index')}>
            {copied === 'index' ? '已复制' : '复制地址'}
          </TextButton>
        </div>
      </section>

      <section className="api-section">
        <div className="api-section__head">
          <h3>端点清单</h3>
          <span>点击展开字段说明与数据示例</span>
        </div>

        {docs.endpoints.map((endpoint) => {
          const expanded = open === endpoint.path;
          const url = `${baseUrl}${endpoint.path}`;
          const sampleText = JSON.stringify(endpoint.sample, null, 2);
          return (
            <article className={`api-endpoint${expanded ? ' is-open' : ''}`} key={endpoint.path}>
              <button
                type="button"
                className="api-endpoint__head"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : endpoint.path)}
              >
                <span className="api-method">{endpoint.method}</span>
                <span className="api-endpoint__path">{endpoint.path}</span>
                <span className="api-endpoint__meta">
                  {endpoint.title} · {endpoint.count} 条
                </span>
                <Icon name="chevron-down" size={18} className="ic--18 api-endpoint__chevron" />
              </button>

              {expanded ? (
                <div className="api-endpoint__body">
                  <p className="api-endpoint__desc">{endpoint.description}</p>

                  <div className="api-code api-code--url">
                    <code>{url}</code>
                    <TextButton onClick={() => void copy(url, endpoint.path)}>
                      {copied === endpoint.path ? '已复制' : '复制地址'}
                    </TextButton>
                  </div>

                  {endpoint.integrationFields?.length ? (
                    <div className="api-inline-fields">
                      <strong>接入字段</strong>
                      <div className="api-chips">
                        {endpoint.integrationFields.map((name) => (
                          <span className="api-chip" key={name}>
                            {name}
                          </span>
                        ))}
                      </div>
                      <span className="api-inline-fields__hint">源数据未提供时为 null</span>
                    </div>
                  ) : null}

                  <div className="mtable-wrap">
                    <table className="mtable api-fields">
                      <thead>
                        <tr>
                          <th>字段</th>
                          <th>类型</th>
                          <th>说明</th>
                        </tr>
                      </thead>
                      <tbody>
                        {endpoint.fields.map((item) => (
                          <tr key={item.name}>
                            <td>
                              <code>{item.name}</code>
                            </td>
                            <td>{item.type}</td>
                            <td>{item.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="api-sample">
                    <div className="api-sample__head">
                      <span>数据示例</span>
                      <TextButton onClick={() => void copy(sampleText, `sample-${endpoint.path}`)}>
                        {copied === `sample-${endpoint.path}` ? '已复制' : '复制 JSON'}
                      </TextButton>
                    </div>
                    <pre>
                      <code>{sampleText}</code>
                    </pre>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      <section className="api-section">
        <div className="api-section__head">
          <h3>旧版端点</h3>
          <span>字段口径不变，已有集成可继续使用</span>
        </div>
        <div className="mtable-wrap">
          <table className="mtable api-fields">
            <thead>
              <tr>
                <th>路径</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {docs.legacy.map((item) => (
                <tr key={item.path}>
                  <td>
                    <code>{item.path}</code>
                  </td>
                  <td>{item.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="api-section">
        <div className="api-section__head">
          <h3>使用说明</h3>
        </div>
        <ul className="api-notes">
          {docs.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
