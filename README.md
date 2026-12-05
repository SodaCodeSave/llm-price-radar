# 国内大模型价格速查 · LLM Price Radar

> 国内大模型 API 价格 + Artificial Analysis 排行榜。MD3 设计语言，纯静态站点，数据由 GitHub Actions 定时抓取发布；也能用 Tauri 打包成 Windows 桌面端与 Android App。

## 它解决什么问题

各家模型价格藏在不同文档页、单位还不统一（元/千 tokens、元/百万 tokens、分档价、峰谷价、缓存命中价），评测能力又散落在第三方榜单。
这个应用把两件事拼在一起：

- **价格库**：输入价 / 输出价 / 缓存命中价 + 计量单位 + 分档条件 + 官方来源 + 核对日期
- **排行榜**：AA 智能指数 ÷ 综合价 = 性价比，直接告诉你「谁更能打、谁更划算」
- **套餐对比**：Coding Plan 订阅横评，只比价格与权益，列出可用模型

当前收录 **221 个模型 / 14 家平台**：

| 平台 | 模型数 | 说明 |
| --- | --- | --- |
| 硅基流动 SiliconCloud | 69 | 聚合平台，价格页按厂商折叠、含 2:00–8:00 错峰价，数据由抓取脚本生成 |
| 火山方舟 · 豆包 | 16 | 豆包 Seed 系列 + 托管的 GLM / Kimi / DeepSeek，含缓存存储费说明 |
| 百度千帆 · 文心 | 13 | ERNIE 系列 + 托管的 GLM / Kimi / Qwen3.5，官方按元/千 tokens 公示 |
| 智谱 BigModel | 9 | GLM 系列，32K 分档 + 缓存命中价 |
| 腾讯混元 | 7 | 刊例价，HY 2.0 按 32K / 128K 分档 |
| 阶跃星辰 | 6 | Step 系列，缓存命中价约为输入价 1/10 |
| Kimi · 月之暗面 | 6 | K3 / K2 系列，1M 上下文，缓存写入按 TTL 单独计费 |
| 阿里云百炼 · 千问 | 5 | 部分模型按单次请求输入长度分档（如 >256K 加价） |
| 讯飞星火 | 4 | Spark X2 系列，含两个免费端侧模型 |
| MiniMax | 3 | 按输入长度分档，M3 系列为永久五折价 |
| DeepSeek | 2 | 官方直营，高峰 / 空闲两档单价 |
| 腾讯云 TokenHub | 37 | 腾讯云 MaaS 聚合平台，一个 OpenAI 兼容端点调多家模型；广州地域刊例价，DeepSeek 分峰谷，数据由抓取脚本生成 |
| 京东云 JoyBuilder | 37 | 京东云模型开发平台 2.0，官方价按元/千 token 公示，此处统一折算；含第三方供给模型，数据由抓取脚本生成 |
| 华为云 MaaS | 7 | ModelArts Studio 预置模型，价格页抓取；openPangu 3 个 + GLM 3 个 + DeepSeek 1 个，含忙闲时与 32K 分档 |

> 硅基流动的生图 / 语音 / 视频模型按张、按秒、按字符计费，与 token 口径不同，暂未并入（抓取时自动跳过并打印清单）。

## 功能

**价格速查**

- 搜索：模型名、model id、别名（如 `deepseek-chat`）、厂商、标签，多关键词空格分隔
- 筛选：厂商（带官方 Logo）/ 类型 / 仅看免费 / 同款合并，可与搜索叠加
- 同款合并：未指定厂商时，跨平台的同一款模型合并成一张卡片，只显示最低价，并标注「N 平台在售」；点开详情有跨平台比价表与「省 X%」提示。判定规则见下文
- 图标：模型图标优先按模型名推断品牌（`GLM-5.4` → 智谱、`Qwen3.5-27B` → 千问），推断不出才用渠道图标；全部为无底色彩色 Logo
- 排序：性价比排名（AA）、按价格估算、输入价、输出价、上下文、最近更新
- 价格展示：输入 / 输出 / 缓存价，支持「元/百万 tokens」「元/千 tokens」实时换算
- 分档价格：峰谷价、长度分档在详情面板里列成表
- 来源与时效：每条价格独立记录官方来源 URL 与核对日期

**AA 排行榜**

- 293 个模型（127 个有智能指数），按智能指数 / 性价比 / 价格 / 上下文排序
- 与本地价格库自动匹配：命中即显示人民币价格并可点击跳转详情
- 筛选：仅在售于本地、开源权重、推理模型
- 数据来源：随站点发布的内置快照，由 GitHub Actions 与价格同批刷新；公网版不收集任何 Key

**其他**

- 数据更新：仓库 Actions 每周抓取并提交，推送即重新部署；页面本身零请求、零 Key
- 隐私：没有登录、没有埋点、没有第三方脚本，偏好只写在 localStorage
- 主题：浅色 / 深色 / 跟随系统，全量 MD3 token 覆盖

## 性价比怎么算

```
性价比 = AA 智能指数 ÷ 综合价
综合价 = (输入价 × 3 + 输出价 × 1) / 4     单位：美元 / 百万 tokens
```

一张卡片有输入、输出两个价格，所以用 3:1 加权折算成单一数值（长上下文与多轮对话里输入占大头）。
名次即该比值从高到低；没有 AA 数据的模型排在后面、按价格升序，不用固定权重瞎估。

AA 用美元标价，设置页可改汇率（默认 7.2）用于人民币价格折算。

## 同款合并怎么判定

平台之间命名不一致，所以合并键不是直接比字符串，而是先归一化（`src/lib/pricing.ts` 的 `canonicalKey`）：

1. 转小写，去掉括号补充说明（`DeepSeek-V3.2 (Pro)` → `DeepSeek-V3.2`）
2. 去掉路径前缀（`deepseek-ai/DeepSeek-V4-Pro` → `DeepSeek-V4-Pro`）
3. 去掉日期快照后缀（`-1017`、`-2603`）与修饰词（`preview` / `latest` / `beta` / `free` 等）
4. 只保留字母数字后比较

因此 `DeepSeek-V4.1-Flash`、`deepseek-v4-1-flash`、`DeepSeek-V4.1-Flash-1017` 视为同款；而 `GLM-5.3` 与 `GLM-5.3-Flash` 是不同档位，保持分开。免费条目强制单独成组，避免 0 元把同款的付费报价挤掉。

组内按综合价升序，最低价那条作为卡片主展示；每个平台只保留最便宜的一条进入比价表。指定具体厂商筛选时自动关闭合并，方便看该平台的全部报价。

## 图标规则

- 统一用 LobeHub Icons 的无底色变体：有彩色版用 `Color`，只有单色的用 `Mono`（`BAAI`、`Stepfun`）
- 解析顺序：模型名推断 → 数据里的 `iconBrand` → 渠道图标 → 字母兜底
- 别名表在 `src/components/BrandAvatars.tsx`，已覆盖中文名与常见写法：`智源研究院 / 智源 / BAAI` → BAAI，`百度 / 千帆 / 文心 / ERNIE` → Baidu，`讯飞 / 星火 / iFlytek` → Spark

## 技术栈

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 构建 | Vite 6 + React 19 + TypeScript | 纯静态产物，`base: './'` 便于本地与 Tauri 加载 |
| 设计系统 | [`@material/web`](https://github.com/material-components/material-web) 2.5 | Google 官方 MD3 Web Components：按钮 / 芯片 / 文本域 / 开关 / 导航栏 / 分段按钮全部用官方实现 |
| React 绑定 | `@lit/react` | 给 `md-*` 自定义元素做属性同步与事件绑定 |
| 品牌图标 | [`@lobehub/icons`](https://github.com/lobehub/lobe-icons) | 厂商 Logo，按 `components/Avatar` 深引用，避免全量打包 |
| 桌面 / 移动 | Tauri 2 | 同一套配置出 Windows 安装包与 Android APK |

MD3 配色、字体、形状通过覆盖官方组件的 `--md-sys-color-*` / `--md-ref-typeface-*` token 实现，没有重写组件内部样式。
仅「详情面板」是自建外壳——MD3 规范里这块属于 sheet，`@material/web` 未提供，内部按钮仍用官方组件。

## 快速开始

```bash
npm install
npm run dev        # http://127.0.0.1:5183
npm run build      # 产物在 dist/
npm run preview
```

`predev` / `prebuild` 会自动把 `src/data/*.json` 同步到 `public/data/`，保证打包进 bundle 的数据与静态副本一致。

## 目录结构

```
├─ public/
│  ├─ data/pricing.json        # 静态副本（构建时同步，直接拿 JSON 的场景用）
│  └─ manifest.webmanifest     # 可安装为 PWA
├─ scripts/
│  ├─ scrapers/                # 抓取原始数据
│  │  ├─ scrape-siliconflow.mjs  # 无头 Edge 点开折叠区，抓硅基流动全部价格行
│  │  ├─ scrape-huaweicloud.mjs  # 抓华为云 MaaS 计费表（含 rowspan 还原）与模型元数据
│  │  ├─ scrape-tokenhub.mjs     # 抓腾讯云 TokenHub 广州语言模型价格表（含峰谷/长度分档）
│  │  ├─ scrape-jdcloud.mjs      # 抓京东云在线推理 markdown 价格表（元/千 token）
│  │  ├─ fetch-aa.mjs            # 从 AA 排行榜页提取评测快照
│  │  └─ grab.mjs                # 通用无头浏览器抓取（客户端渲染页面）
│  ├─ builders/                # 解析抓取结果并合并进 pricing.json
│  │  ├─ build-siliconflow.mjs
│  │  ├─ build-huaweicloud.mjs
│  │  ├─ build-tokenhub.mjs
│  │  └─ build-jdcloud.mjs
│  ├─ lib/                     # 浏览器探测 / 幂等写入等公共模块
│  ├─ assets/                  # app-icon.{html,png} 图标源文件
│  ├─ enrich-meta.mjs          # DeepSeek 搜索 + 可配置 LLM 补模型画像
│  ├─ ai-meta.config.json      # 标签词表、端点与并发配置（不含密钥）
│  └─ sync-data.mjs            # 数据同步
├─ src/
│  ├─ data/
│  │  ├─ pricing.json          # 【价格唯一数据源】厂商 + 模型
│  │  ├─ model-meta.json       # AI 画像缓存（跨抓取保留，按模型名复用）
│  │  └─ aa-leaderboard.json   # AA 评测快照（脚本生成）
│  ├─ lib/
│  │  ├─ pricing.ts            # 单位换算、格式化、搜索、排序
│  │  ├─ aa.ts                 # AA 归一化、名称匹配、性价比、实时拉取
│  │  ├─ scroll.ts             # 横向滚轮交互
│  │  └─ storage.ts            # localStorage
│  ├─ hooks/useAppState.ts     # 数据加载（内置 JSON + 本地缓存，无网络请求）
│  ├─ ui/md.tsx                # @material/web 的 React 封装
│  ├─ components/              # 卡片 / 详情面板 / 排行榜 / 设置
│  └─ styles/                  # tokens.css（MD3 token）+ app.css（布局）
└─ src-tauri/                  # Tauri 2（Windows / Android）
```

## 价格数据格式

```json
{
  "id": "deepseek-flash",
  "vendorId": "deepseek",
  "name": "DeepSeek-V4.1-Flash",
  "modelId": "deepseek-flash",
  "aliases": ["deepseek-chat"],
  "contextLength": 1000000,
  "category": "chat",
  "input": 2,
  "cachedInput": 0.04,
  "output": 8,
  "unit": "per_1m_tokens",
  "tags": ["1M 上下文"],
  "tiers": [{ "condition": "空闲时段", "input": 1, "cachedInput": 0.02, "output": 4 }],
  "note": "旧模型名已停止独立计费",
  "sourceUrl": "https://api-docs.deepseek.com/zh-cn/quick_start/pricing",
  "updatedAt": "2026-12-04"
}
```

- `unit`：`per_1m_tokens` | `per_1k_tokens` | `per_call`，按原始单位填，展示时统一换算
- `tiers`：分档 / 峰谷价，`condition` 写人话条件
- `free`：为 `true` 时按 0 处理并显示「免费」
- `iconBrand` / `originVendor`：聚合平台上的模型标注原厂（如硅基流动上的 `Qwen`），用于取 Logo 与展示
- `contextLength`：可为 `null`（价格页未提供时），卡片自动隐藏该段
- `category`：`chat` | `reasoning` | `code` | `vision` | `multimodal` | `embedding`

### 新增一家厂商

1. `vendors` 里加一条：`id`、`name`、`color`、`pricingUrl`、`apiKeysUrl`、`keyHint`、`icon`
   （`icon` 填 LobeHub Icons 图标名：`DeepSeek`、`Qwen`、`Zhipu`、`SiliconCloud`、`Kimi`、`Hunyuan`、`MiniMax`…）
2. `models` 里按上面结构追加模型，`vendorId` 指向上一步的 `id`
3. 图标名不在注册表里时，在 `src/components/BrandAvatars.tsx` 补一行 import + 注册

界面、筛选、搜索、统计会自动收录，不需要改组件。

## 数据更新（GitHub Actions）

公测版是**纯静态站点**：页面运行时不联网、不需要任何 Key，所有价格与排行榜数据都随构建产物一起发布。
抓取全部交给仓库里的两个工作流：

| 工作流 | 触发 | 做什么 |
| --- | --- | --- |
| `update-data.yml` | 每周一 03:00（UTC+8）+ 手动 | 抓各厂商全量价格、刷新 AA 快照与增量模型画像，提交 `src/data` 与 `public/data` 变更 |
| `deploy.yml` | push 到 `main` + 手动 | `npm ci && npm run build`，产物发布到 GitHub Pages |

```
Actions 抓取 ──▶ src/data/*.json（打包进 bundle）
                      └─▶ public/data/*.json（运行时副本）
                              └─▶ dist/ ──▶ GitHub Pages
```

抓取步骤都加了 `continue-on-error`：某家站点改版导致解析失败时，用上一次的 JSON 继续发布，不会让站点挂掉。
所有抓取脚本按内容比对写入：价格、榜单或画像没变时保留原时间戳、不碰数据文件，CI 也不会产生空提交。
想立刻刷新就在 Actions 页手动跑一次 `update-data`，抓完自动触发部署。

**首次发布**：仓库 Settings → Pages → Source 选「GitHub Actions」，push 到 `main` 即可。
`vite.config.ts` 的 `base` 是相对路径（`./`），因此 Project Pages 的子路径 `/repo-name/` 也能直接跑，不用改配置。

### 本地维护数据

```bash
npm run data:all                     # 硅基流动 + 华为云 + TokenHub + JoyBuilder + AA 快照 + 同步
npm run data:siliconflow             # 只抓硅基流动（需要本机 Edge / Chrome）
npm run data:huaweicloud             # 只抓华为云 MaaS（纯 fetch，无需浏览器）
npm run data:tokenhub                # 只抓腾讯云 TokenHub（纯 fetch）
npm run data:jdcloud                 # 只抓京东云 JoyBuilder（纯 fetch）
npm run data:aa                      # 只刷 AA 快照
npm run data:meta                    # AI 补模型画像（需 API Key，只处理新模型）
npm run data:page -- <url>           # 渲染任意客户端渲染页，导出表格 + 价格行
```

`data:siliconflow` 用无头浏览器打开价格页、逐个点开「展开更多」，再按行文本解析：
识别峰谷时段价、长度分档价、免费与「-」，按模型 id 前缀映射原厂与图标，生图 / 语音类按次计费模型自动跳过。

`data:huaweicloud` 抓华为云的两张官方表：计费页给出缓存 / 输入 / 输出单价与忙闲时、32K 分档，
模型列表页给出上下文长度与最大输出。计费表含 rowspan，爬虫按列状态机还原每行七列，
再以主时段 / 低 Token 档为基准价、其余档位进 `tiers`。只收录有 token 单价的文本模型，
按次计费的向量 / 图片 / 视频模型不并入。静态页面直接 `fetch`，不依赖浏览器。

`data:tokenhub` 抓腾讯云广州地域的语言模型计费表（页面首个表格），峰谷价以高峰时段为基准、
空闲时段进 `tiers`，长度分档以低档为基准；缓存写入价写进说明。`data:jdcloud` 抓京东云
「在线推理按 token 后付费」表格，官方按元/千 token 公示，脚本统一 ×1000 折算成元/百万 tokens，
长度分档解析出阈值并进 `tiers`；按小时 / 按字符计费的模型自动跳过。两家都是静态页，直接 `fetch`。

`data:meta` 给价格数据补模型画像。先按模型名归一化去重（221 条压到 162 个唯一模型），
再用 DeepSeek Search API 取官方文档、社区资料的摘要，交给可配置的 OpenAI 兼容模型抽取 JSON。
搜索固定用 DeepSeek，抽取模型可换：`LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` 三个环境变量任选供应商，
默认 DeepSeek `deepseek-flash`。结果含参数规模（MoE 分总参数与激活参数）、深度思考、擅长领域、
能力与来源 URL，每个字段带置信度。`src/data/model-meta.json` 是长期缓存，已增强的模型不再重复调用；
每次运行都会从缓存恢复标签，因此每周价格抓取不会冲掉画像。无密钥时只做缓存恢复并跳过 API 调用。
运行时终端会重绘进度条，每个唯一模型完成后立即输出成功 / 失败、耗时、摘要与派生标签；非交互终端按 10% 里程碑输出进度。

受控词表与默认端点在 `scripts/ai-meta.config.json`，`tags` 只从词表派生，旧的「支持思考 / 视觉 / Agent」
等同义标签会被清理。社区来源可以填参数，但置信度标 `low`，详情面板里显示为「社区信息」。

```bash
DEEPSEEK_API_KEY=... LLM_MODEL=gpt-4o-mini LLM_BASE_URL=https://api.openai.com/v1 LLM_API_KEY=... \
  npm run data:meta -- --limit 5
node scripts/enrich-meta.mjs --dry-run    # 只看待处理清单和 query，不调 API
node scripts/enrich-meta.mjs --refresh    # 强制重跑已缓存的模型
```

**`scripts/scrapers/grab.mjs`：给「静态 HTML 抓不到」的页面用**。Kimi 文档表格、MiniMax M Plan、GLM Coding Plan、
OpenCode / Command Code / OpenDesign 定价页都是客户端渲染，`curl` 只拿到空壳；这个脚本自己拉起无头浏览器，
用 CDP 渲染、滚完懒加载、可选点开「展开更多」，然后输出页面里的所有 `<table>`（管道分隔）和价格相关文本行。

```bash
node scripts/scrapers/grab.mjs https://www.minimax.cn/m-plan          # 表格 + 价格行
node scripts/scrapers/grab.mjs https://platform.kimi.com/docs/pricing/chat --lines 60
node scripts/scrapers/grab.mjs https://opencode.ai/go --json          # 给脚本消费
node scripts/scrapers/grab.mjs https://www.siliconflow.cn/pricing --expand   # 先点开折叠区
```

输出会同时落到 `scripts/.cache/<slug>.txt`（全文不截断）。价格常被拆成「¥ / 118 / 月」三个节点，
所以命中行会自动带上前后各一行，保证读得出数值。纯静态页不需要它，直接 `curl` 更快。

浏览器探测集中在 `scripts/lib/browser.mjs`：Windows 找 Edge / Chrome，Linux（CI）找 `google-chrome`，
也可以 `CHROME_PATH=/path/to/chrome` 指定。

## AA 排行榜接入

- **内置快照**：`src/data/aa-leaderboard.json`，由 Actions 与价格数据同批抓取，页面上标注抓取日期
- **公网版不提供 Key 输入**：静态站点把 Key 收进浏览器等于公开分发，所以线上只有快照；需要实时数据请本地跑
  `npm run data:aa`，或在工作流里注入 `AA_API_KEY` 后扩展抓取脚本
- 接口：`https://artificialanalysis.ai/api/v2/language/models/free`（旧的 `/api/v2/data/*` 已于 2026-11-04 下线）
- 字段做了宽松归一化（`evaluations.artificial_analysis_intelligence_index`、`pricing.price_1m_input_tokens` 等），
  AA 调整字段名时只需改 `src/lib/aa.ts`

## 订阅套餐对比（Plan）

侧栏 / 底部导航第三项。收录 6 家 25 个**付费**档位，只比**价格与权益**，不做额度等价换算（各家 prompts / 积分 / 美元额度口径不同，换算一定失真）。免费档不进对比：没有价格就衡量不出单位成本。

| 平台 | 档位 | 月付 |
| --- | --- | --- |
| 智谱 GLM Coding Plan | Lite / Pro / Max | ¥118 / ¥538 / ¥1078 |
| Kimi 会员 | Go / Plus / Pro / Max / Ultra | ¥49 / ¥99 / ¥199 / ¥699 / ¥1399 |
| MiniMax M Plan | Go / Explore / Build / Scale | ¥49 / ¥119 / ¥469 / ¥1299（年付折合 ¥40.83 / ¥99.17 / ¥390.83 / ¥1082.5） |
| OpenCode | Go / Go Plus / Go Teams | $10 / $40 / $20 每席位 |
| Command Code | Go / GOAT / Pro / Max 10× / Max 20× / Teams | $1 / $10 / $20 / $100 / $200 / $40 |
| OpenDesign | Go / Go Plus / Go Pro / Go Max | $10 / $20 / $100 / $200 |

MiniMax 现在的商品是 **M Plan**（2026-09-30 上线，取代原 Token Plan / Coding Plan，旧档位 Starter / Plus / Max 与 M2.7 时代的价格文档已 404）。四档用量为 1× / 3× / 12× / 33× Go，模型是 **M4 + M3.1 Flash**，图像 H3 Image 全档可用，视频 H3 从 Explore 起，Scale 仅受周额度限制。国际站同档为 $22 / $55 / $132 / $200，两地倍率不同（国际 Build 是 7.5×，国内 12×）。

交互：
- 币种（人民币 / 美元）与厂商筛选，可按「月付价从低到高」或「按厂商分组」排序
- 卡片列出权益要点与可用模型 chips，「加入对比」最多选 4 档，选中 2 档即出现对比表（首列 sticky，横向可滚）
- 美元套餐保持原币，不做汇率折算；「年付折算」= 官方年付总价 ÷ 12

数据在 `src/data/plans.json`，字段：

```jsonc
{
  "id": "glm-pro",              // 唯一键
  "vendorId": "zhipu",          // 与 pricing.json 的厂商 id 对齐，便于复用图标
  "vendorName": "智谱 GLM Coding Plan",
  "icon": "Zhipu",              // LobeHub 图标名，缺失时用驼峰首字母兜底
  "plan": "Pro",                // 档位名
  "audience": "高频使用",
  "currency": "CNY",
  "monthly": 538,               // 标准月付
  "quarterlyMonthly": 430.4,    // 季付折算月价（可选）
  "yearlyMonthly": 376.6,       // 年付折算月价（可选）
  "yearlyTotal": 4519,          // 年付总额（可选）
  "perSeat": false,             // 按席位计价
  "benefits": ["..."],          // 权益要点
  "models": ["GLM-5.4"],        // 可用模型（卡片只展示前 6 个）
  "modelCount": 3,              // 模型总数，超出列表时显示 +N
  "tools": ["Claude Code"],     // 支持的工具
  "badge": "最受欢迎",
  "note": "补充说明",
  "sourceUrl": "https://bigmodel.cn/claude-code",
  "updatedAt": "2026-12-05"
}
```

加一家新套餐：在 `plans.json` 追加对象即可，页面会自动归并厂商 chip 与筛选。

## 部署与打包

**Web（推荐，公测版形态）**

```bash
npm run build     # 产出 dist/，纯静态，任意静态托管都能跑
```

GitHub Pages 走 `.github/workflows/deploy.yml` 自动部署；也可直接丢到 Vercel / Cloudflare Pages / Nginx。
路由用 hash（`#/pricing`、`#/plans`），无需 rewrite 规则。

**桌面 / 移动端（可选）**

```bash
npm run build && npm run desktop:build    # Windows：nsis exe / msi
npm run android:init                      # 首次生成 android 工程（需 Android Studio + JDK 17）
npm run android:build                     # APK / AAB
```

图标已用 `npm run icons` 从 `scripts/assets/app-icon.png` 生成到 `src-tauri/icons/`（含 Android mipmap）。
不装 Rust / Android 工具链时，`dist/` 可直接部署为静态站点，或用浏览器「安装应用」当 PWA。

## 数据准确性与边界

- 价格以各厂商官方定价页为准，本项目只做汇总，不构成采购建议
- 标注日期为核对日期；厂商调价后重跑脚本或手动改 `pricing.json`
- AA 只覆盖部分模型，85 个本地模型里约 8 个能匹配到评测数据，其余按价格排序
- 未覆盖：生图 / 语音 / 视频的按次计费（数据结构已支持 `per_call`，可按需补充）
