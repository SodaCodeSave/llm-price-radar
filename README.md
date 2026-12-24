# 国内大模型价格速查 · LLM Price Radar

> 国内大模型 API 价格 + Artificial Analysis 排行榜。MD3 设计语言，纯静态站点，数据由 GitHub Actions 定时抓取发布；也能用 Tauri 打包成 Windows 桌面端与 Android App。

## 它解决什么问题

各家模型价格藏在不同文档页、单位还不统一（元/千 tokens、元/百万 tokens、分档价、峰谷价、缓存命中价），评测能力又散落在第三方榜单。
这个应用把两件事拼在一起：

- **价格库**：输入价 / 输出价 / 缓存命中价 + 计量单位 + 分档条件 + 官方来源 + 核对日期
- **排行榜**：AA 智能指数 ÷ 综合价 = 性价比，直接告诉你「谁更能打、谁更划算」
- **套餐对比**：Coding Plan 订阅横评，只比价格与权益，列出可用模型

当前收录 **1243 个模型 / 29 家平台**：

| 平台 | 模型数 | 说明 |
| --- | --- | --- |
| OpenRouter | 455 | 海外模型聚合平台，官方 API 按美元/token 计价；按固定汇率 1 USD = 7.2 CNY 折算为元/百万 tokens，数据由抓取脚本生成 |
| 七牛云 AI | 93 | 聚合平台，价格按元/千 tokens 公示并折算；含闲时（18:00–次日 08:00）价、批量推理与长度分档，数据由抓取脚本生成 |
| DeepInfra | 89 | 海外推理平台，官方模型 API 按美元/百万 tokens 计价，折算后收录；跳过下线与私有模型，数据由抓取脚本生成 |
| 硅基流动 SiliconCloud | 69 | 聚合平台，价格页按厂商折叠、含 2:00–8:00 错峰价，数据由抓取脚本生成 |
| PPIO 派欧云 | 57 | 开源模型聚合平台，￥/百万 tokens，缓存写入单独计价，数据由抓取脚本生成 |
| 阿里云百炼 · 千问 | 51 | 通义千问官方平台，按单次请求输入长度分档，只收录「全球」地域，数据由抓取脚本生成 |
| 优刻得 UCloud | 50 | 旗下优云智算 ModelVerse，按量后付费，按单次请求输入长度分档，数据由抓取脚本生成 |
| 讯飞星火 | 37 | 讯飞星辰 MaaS 推理定价，含 Spark X2 系列与托管的 GLM / Kimi / DeepSeek，数据由抓取脚本生成 |
| 腾讯云 TokenHub | 37 | 腾讯云 MaaS 聚合平台，一个 OpenAI 兼容端点调多家模型；广州地域刊例价，DeepSeek 分峰谷，数据由抓取脚本生成 |
| 京东云 JoyBuilder | 37 | 京东云模型开发平台 2.0，官方价按元/千 token 公示，此处统一折算；含第三方供给模型，数据由抓取脚本生成 |
| 金山云星流 | 35 | 星流模型服务，元/百万 tokens 刊例价，含输入长度分档、批量推理与显式缓存写入价，数据由抓取脚本生成 |
| 智谱 BigModel | 34 | GLM 系列，32K 分档 + 缓存命中价，数据由抓取脚本生成 |
| OpenCode Zen | 29 | 海外托管模型网关（官网现名 Console Models），官方价按美元/百万 tokens 刊例，折后价收录并按 1 USD = 7.2 CNY 折算，数据由抓取脚本生成 |
| Together AI | 27 | 海外推理平台，Serverless 文本模型按美元/百万 tokens 计价，含缓存命中价，折算后收录，数据由抓取脚本生成 |
| Baseten | 19 | 海外推理平台，Model APIs 按量计价，含缓存输入价，折算后收录，数据由抓取脚本生成 |
| 百度千帆 · 文心 | 18 | ERNIE 系列 + 托管的 GLM / Kimi / Qwen3.5，官方按元/千 tokens 公示，数据由抓取脚本生成 |
| 火山方舟 · 豆包 | 17 | 豆包 Seed 系列 + 托管的 GLM / Kimi / DeepSeek，含缓存存储费说明，数据由抓取脚本生成 |
| 360智脑开放平台 | 16 | 模型广场统一接口调度多家供应商，人民币刊例价，数据由抓取脚本生成 |
| 百川智能 | 12 | Baichuan-M / Baichuan4 / 3 / 2 系列，部分模型输入输出合并计价，数据由抓取脚本生成 |
| 国家超算互联网 | 11 | 国家级算力平台，价格按元/百万 tokens 原价公示，部分模型标注限时优惠，数据由抓取脚本生成 |
| 阶跃星辰 | 11 | Step 系列 + 语音模型，缓存命中价约为输入价 1/10，数据由抓取脚本生成 |
| 商汤日日新 | 8 | SenseNova V6 / V6.5 与 SenseChat 系列，元/千 tokens 折算，数据由抓取脚本生成 |
| 腾讯混元 | 7 | 刊例价，HY 2.0 按 32K / 128K 分档；官方价格表为图片，暂为手工维护 |
| 华为云 MaaS | 7 | ModelArts Studio 预置模型，价格页抓取；openPangu 3 个 + GLM 3 个 + DeepSeek 1 个，含忙闲时与 32K 分档 |
| Kimi · 月之暗面 | 6 | K3 / K2 系列，1M 上下文，缓存写入按 TTL 单独计费；价格表由前端组件渲染，暂为手工维护 |
| MiniMax | 4 | 按输入长度分档，M3 系列为永久五折价，数据由抓取脚本生成 |
| 小米 MiMo | 3 | 实时推理为基准价、批量推理五折进分档；页面纯前端渲染，抓取时走无头浏览器 |
| DeepSeek | 2 | 官方直营，高峰 / 空闲两档单价，数据由抓取脚本生成 |
| 零一万物 | 2 | Yi-Lightning / Yi-Vision-V2，按「价格/1M token」合并计价，数据由抓取脚本生成 |

> 硅基流动的生图 / 语音 / 视频模型按张、按秒、按字符计费，与 token 口径不同，暂未并入（抓取时自动跳过并打印清单）。

> OpenRouter 的动态路由（如 `openrouter/auto`）没有固定刊例价，接口返回 -1，抓取时跳过；图片、音频、缓存写入与联网搜索等附加费用记在详情备注里。

## 多模态价格库

「多模态价格」独立页面收录阿里云百炼（华北2北京）、MiniMax 与火山方舟的官方按量报价，覆盖图像生成、视频生成、语音合成、语音识别、音频生成。每一条报价保留原始计价单位、计费项、规格/地域、来源与核对日期；不同单位不进入 Token 价格库和 AA 排行榜。

- 按模态、平台、单位和计费项筛选，支持搜索模型、规格或平台。
- 选择同一计价单位及计费项后可按单价排序；点击「估算」计算该项费用。计费量按各平台规则填写（例如字符数按计费字符统计，时长按计费秒数输入），不自动把输入/输出费用相加或换算 Token。
- 静态 API：`api/v1/media-pricing.json`，包含 `quotes` 数组，`price` 为人民币元 / `unit`，`charge` 表示输入、输出、合计或服务计费。
- `npm run data:media` 独立刷新，随每周价格工作流执行；单源异常时保留该来源上次有效报价及核对日期。复杂或无法准确解析的条件、促销和 Token 计费项目暂不收录。

## 功能

**价格速查**

- 搜索：模型名、model id、别名（如 `deepseek-chat`）、厂商、标签，多关键词空格分隔
- 筛选：模型厂家（按模型名 / ID / 别名识别系列，如 `Qwen`、`QwQ` 都归入千问；未标注、无品牌图标或模型数 ≤ 3 的系列合并进「其他」）/ 官方直营 / 聚合平台 / 类型 / 价格 / 参数规模 / 标签，可与搜索叠加
- 同款合并：未指定厂商时，跨平台的同一款模型合并成一张卡片，只显示最低价，并标注「N 平台在售」；点开详情有跨平台比价表与「省 X%」提示。判定规则见下文
- 图标：模型图标优先按模型名推断品牌（`GLM-5.4` → 智谱、`Qwen3.5-27B` → 千问），有模型自家 Logo 的优先用模型图标（`Claude` / `Gemini` / `Grok`），推断不出才用渠道图标；全部为无底色彩色 Logo
- 排序：性价比排名（AA）、按价格估算、输入价、输出价、上下文、最近更新
- 价格展示：输入 / 输出 / 缓存价，支持「元/百万 tokens」「元/千 tokens」实时换算
- 分档价格：峰谷价、长度分档在详情面板里列成表
- 来源与时效：每条价格独立记录官方来源 URL 与核对日期
- 接入信息：详情面板「接入」默认折叠，展开后显示 API Base、兼容协议、鉴权方式、核对日期与接入注意；附 cURL / Python / Node / Anthropic 请求片段（密钥用环境变量占位），以及官方文档和 API Key 链接
- 分享：搜索词、筛选、排序会写进 URL，复制地址即可还原同一组条件

**价格历史与关注**

- 详情面板「成本估算」下方显示价格走势：综合价 / 输入价 / 输出价切换，阶梯线只在价格变化时落点，标注历史最低与较起点涨跌；可切到表格视图
- 同款多平台时可在「当前平台」与「同款最低」之间切换；分档调整标为事件，不算调价
- 卡片与详情面板的星标会把模型加入关注清单，存在 `llmradar.watch.v1`，上限 50 款；价格页顶部有可折叠的「我的关注」，筛选器提供「只看关注」chip，URL 参数 `watch=1`
- 历史数据由 `npm run data:diff` 在构建期生成，序列键为 `厂商 id:同款归一化名`，每个序列最多保留 104 个点；只记录变化，不存每周重复值
- 订阅源：`/rss.xml` 是全站调价动态，`/rss/<vendorId>.xml` 是每家平台的调价动态；不做每模型 RSS

**AA 排行榜**

- 293 个模型（127 个有智能指数），按智能指数 / 性价比 / 价格 / 上下文排序
- 与本地价格库自动匹配：命中即显示人民币价格并可点击跳转详情；同一模型的 Max / High / Non-reasoning 档位共享同一份本地价格，厂商前缀（`Tencent Hy4` ↔ `Hy4`）、空格与连字符差异自动归一
- 图标：按模型名推断模型自家 Logo（`Claude`、`Gemini`、`Grok`、`GPT` 等），推断不出才退回厂商图标
- 筛选：仅在售于本地、开源权重、推理模型
- 数据来源：随站点发布的内置快照，由 GitHub Actions 与价格同批刷新；公网版不收集任何 Key

**成本沙盘**

- 按自己的调用量换算月账单：每月请求数 × 平均输入 / 输出 tokens，全库条目一起算
- 左侧筛选器与价格页共用：类型 / 厂家 / 官方直营 / 聚合平台 / 输入单价 / 参数规模 / 标签 / 版本，搜索框支持 model id 与别名
- 三种省钱口径：缓存命中率（0 / 30 / 60 / 85%）、峰谷与长度分档（标准价 / 最优档）、同款跨平台取最低
- 结果可下钻：月账单、每千次成本、缓存可省、档位可省、单价对照，点行打开模型详情
- 平台视角：每个平台在当前工况下的最低账单与可计费模型数
- 默认排除免额度条目与向量模型，工况与筛选存 localStorage，下次打开保持

**版本过滤**

- 从模型名解析版本号与产品线，忽略 `128K`、`70B`、`250414` 这类噪声，同系列只保留最高与次高两个版本
- 价格页在「版本」分组切换，URL 带 `stale=1`；沙盘默认开启，并在结果栏提示隐藏了多少个旧版本
- 该 chip 带「测试版」标记：版本判定规则仍在验证，可能把低频在售型号误判为旧版
- 跨平台命名差异（`Kimi K3.1 Pro` / `Kimi-K3.1-Pro`）归一到同一产品线

**只读静态 REST API**

站内文档页 `#/api` 列出全部端点、字段说明、接入字段与数据示例；内容来自构建期生成的索引，页面本身不发请求，桌面侧栏可直接进入。

`vendors.json` 的 `lobeIconId` 是区分大小写的 LobeHub 图标组件 ID（例如 `DeepSeek`）；没有对应图标时为 `null`，客户端应提供占位图标。旧版 `pricing.json` 的字段保持不变。

构建期生成 `public/api/`，部署后直接拉取，无需 Key。全部端点是静态 JSON，只读、不支持查询参数或写入；筛选由调用方在本地完成。先拉取 `index.json` 获取端点清单与生成时间：

| 端点 | 内容 |
| --- | --- |
| `api/v1/index.json` | 端点清单、版本、生成时间 |
| `api/v1/models.json` | 全量模型价格，字段口径与旧版 `pricing.json` 的 `models` 一致 |
| `api/v1/vendors.json` | 平台列表，含 API Base、兼容协议、鉴权方式、Key 申请链接与 `lobeIconId` |
| `api/v1/plans.json` | 订阅套餐档位、权益与可用模型 |
| `api/v1/changes.json` | 按抓取期次组织的调价记录 |
| `api/v1/history.json` | 按厂商与模型键索引的价格时序 |

```bash
curl -s https://sodacodesave.github.io/llm-price-radar/api/v1/models.json | jq '.models[0]'
```

每个集合端点都带 `count` 和 `generatedAt` / `updatedAt`，便于判断缓存是否过期。`index.json` 里 `vendors` 端点的 `fields` 列出全部接入字段：`apiBase`、`anthropicBase`、`chatPath` / `messagesPath`、`compat`、`authScheme`、`docsUrl`、`sdk`、`apiVerifiedAt`、`apiBaseNote`、`keyHint`、`apiKeysUrl`；源数据未提供的字段为 `null`。价格单位为元 / 百万 tokens，`unit` 字段标明原始计价单位。

旧端点 `api/pricing.json`（全量价格）与 `api/meta.json`（规模、版本、榜单时间）保留兼容，字段口径不变，也不包含接入字段。站点使用相对 `base`，拼接路径时以页面所在目录为基准。

- 对比清单可生成链接，`#/pricing?cmp=...&open=1` 打开即展开对比面板，托盘和面板里都有「复制链接」

**其他**

- 数据更新：仓库 Actions 每周抓取并提交，推送即重新部署；页面本身零请求、零 Key
- 隐私：没有登录、没有埋点、没有第三方脚本，偏好只写在 localStorage
- 主题：浅色 / 深色 / 跟随系统，全量 MD3 token 覆盖
- 海外平台：默认隐藏数据里标记为 `region: overseas` 的平台（当前为 OpenRouter、OpenCode Zen、Together AI、DeepInfra、Baseten），设置页可切回显示；隐藏时价格列表、筛选、统计与排行榜匹配统一排除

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
npm run validate:data   # 校验数据规模、id 与价格合法性
```

价格与排行榜数据直接从 `src/data/*.json` 打包进产物，仓库里不再保留重复的 `public/data` 副本。

## 目录结构

```
├─ public/
│  ├─ api/v1/                  # 构建期生成的静态 REST API（index / models / vendors / plans / changes / history）
│  ├─ api/pricing.json         # 旧版全量价格，保留兼容
│  ├─ api/meta.json            # 旧版规模与索引，保留兼容
│  ├─ manifest.webmanifest     # 添加到主屏幕（无 Service Worker，不提供离线缓存）
│  ├─ robots.txt / sitemap.xml # 抓取与收录
│  └─ icon-192.png / icon-512.png
├─ scripts/
│  ├─ scrapers/                # 抓取原始数据
│  │  ├─ scrape-siliconflow.mjs  # 无头 Edge 点开折叠区，抓硅基流动全部价格行
│  │  ├─ scrape-huaweicloud.mjs  # 抓华为云 MaaS 计费表（含 rowspan 还原）与模型元数据
│  │  ├─ scrape-tokenhub.mjs     # 抓腾讯云 TokenHub 广州语言模型价格表（含峰谷/长度分档）
│  │  ├─ scrape-jdcloud.mjs      # 抓京东云在线推理 markdown 价格表（元/千 token）
│  │  ├─ scrape-baichuan.mjs     # 抓百川智能价格表（静态 HTML）
│  │  ├─ scrape-lingyiwanwu.mjs  # 抓零一万物文档里的 RSC 价格表
│  │  ├─ scrape-deepseek.mjs     # 抓 DeepSeek 官方价格表（峰谷价）
│  │  ├─ scrape-zhipu.mjs        # 抓智谱 Mintlify 定价 Markdown
│  │  ├─ scrape-stepfun.mjs      # 抓阶跃星辰 Mintlify 定价 Markdown
│  │  ├─ scrape-minimax.mjs      # 抓 MiniMax 语言模型价格表
│  │  ├─ scrape-baidu.mjs        # 抓百度千帆价格表（补齐缺失 <tr> 后还原 rowspan）
│  │  ├─ scrape-aliyun.mjs       # 抓阿里百炼 token 价格表（按地域与长度分档）
│  │  ├─ scrape-doubao.mjs       # 抓火山方舟文档 API 里的 MDContent
│  │  ├─ scrape-xfyun.mjs        # 抓讯飞星辰 MaaS 模型列表接口
│  │  ├─ scrape-sensenova.mjs    # 抓商汤日日新计费表（元/千 tokens）
│  │  ├─ scrape-ppio.mjs         # 抓 PPIO 派欧云模型价格表（￥/百万 tokens）
│  │  ├─ scrape-mimo.mjs         # 走无头浏览器渲染小米 MiMo 按量计费页
│  │  ├─ fetch-aa.mjs            # 从 AA 排行榜页提取评测快照
│  │  ├─ fetch-lmarena.mjs       # 从 LMArena 公开数据集提取能力分
│  │  └─ grab.mjs                # 通用无头浏览器抓取（客户端渲染页面）
│  ├─ builders/                # 解析抓取结果并合并进 pricing.json
│  │  ├─ build-siliconflow.mjs
│  │  ├─ build-huaweicloud.mjs
│  │  ├─ build-tokenhub.mjs
│  │  ├─ build-jdcloud.mjs
│  │  ├─ build-baichuan.mjs
│  │  ├─ build-lingyiwanwu.mjs
│  │  ├─ build-deepseek.mjs
│  │  ├─ build-zhipu.mjs
│  │  ├─ build-stepfun.mjs
│  │  ├─ build-minimax.mjs
│  │  ├─ build-baidu.mjs
│  │  ├─ build-aliyun.mjs
│  │  ├─ build-doubao.mjs
│  │  ├─ build-xfyun.mjs
│  │  ├─ build-sensenova.mjs
│  │  ├─ build-ppio.mjs
│  │  └─ build-mimo.mjs
│  ├─ lib/                     # 浏览器探测 / 幂等写入 / HTML 网格 / Markdown 表格
│  ├─ assets/                  # app-icon.{html,png} 图标源文件
│  ├─ enrich-meta.mjs          # Tavily / DuckDuckGo 搜索 + OpenAI 兼容模型补模型画像
│  ├─ gen-api.mjs              # 输出 public/api 只读价格 API
│  └─ ai-meta.config.json      # 标签词表、搜索源顺序与并发配置（不含密钥）
├─ src/
│  ├─ data/
│  │  ├─ pricing.json          # 【价格唯一数据源】厂商 + 模型
│  │  ├─ changes.json          # 按抓取期次的调价记录（脚本生成）
│  │  ├─ history.json          # 按模型的价格时序（脚本生成）
│  │  ├─ model-meta.json       # AI 画像缓存（跨抓取保留，按模型名复用）
│  │  ├─ aa-leaderboard.json   # AA 评测快照（脚本生成）
│  │  └─ lmarena.json          # LMArena 能力分快照（脚本生成）
│  ├─ lib/
│  │  ├─ pricing.ts            # 单位换算、格式化、搜索、排序
│  │  ├─ aa.ts                 # AA 名称匹配、性价比计算
│  │  ├─ capabilities.ts       # 能力下限、跨榜单分数来源与无评分判定
│  │  ├─ filters.ts            # 筛选条件、档位与标签分组，价格页与沙盘共用
│  │  ├─ version.ts            # 模型版本与产品线解析，判定过时条目
│  │  ├─ sandbox.ts            # 成本沙盘：月账单、缓存与分档推算
│  │  ├─ scroll.ts             # 横向滚轮交互
│  │  ├─ storage.ts            # localStorage（设置、关注清单）
│  │  ├─ watch.ts              # 关注键与同款匹配
│  │  └─ history.ts            # 历史序列读取、跨平台最低与汇总
│  ├─ hooks/useAppState.ts     # 数据加载（内置 JSON，无网络请求）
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
| `update-data.yml` | 每周一 03:00（UTC+8）+ 手动 | 先抓取、校验并提交价格和 AA 榜单，触发部署；再独立增量更新 AI 画像 |
| `deploy.yml` | push 到 `main` + 手动 | `npm ci && npm run validate:data && npm run build`，产物发布到 GitHub Pages |

```
Actions 抓取 ──▶ src/data/*.json ──▶ dist/（打包进 bundle）──▶ GitHub Pages
```

抓取步骤都加了 `continue-on-error`：某家站点改版导致解析失败时，用上一次的 JSON 继续发布，不会让站点挂掉。
所有抓取脚本按内容比对写入：价格、榜单或画像没变时保留原时间戳、不碰数据文件，CI 也不会产生空提交。
想立刻刷新就在 Actions 页手动跑一次 `update-data`，抓完自动触发部署。选择 `meta` 只运行 AI 画像，不重新抓价格。

**首次发布**：仓库 Settings → Pages → Source 选「GitHub Actions」，push 到 `main` 即可。
`vite.config.ts` 的 `base` 是相对路径（`./`），因此 Project Pages 的子路径 `/repo-name/` 也能直接跑，不用改配置。

### 本地维护数据

```bash
npm run data:all                     # 全部平台 + AA / LMArena 快照 + 同步
npm run data:siliconflow             # 只抓硅基流动（需要本机 Edge / Chrome）
npm run data:huaweicloud             # 只抓华为云 MaaS（纯 fetch，无需浏览器）
npm run data:tokenhub                # 只抓腾讯云 TokenHub（纯 fetch）
npm run data:jdcloud                 # 只抓京东云 JoyBuilder（纯 fetch）
npm run data:baichuan                # 只抓百川智能（纯 fetch）
npm run data:lingyiwanwu             # 只抓零一万物（纯 fetch）
npm run data:deepseek                # 只抓 DeepSeek（纯 fetch）
npm run data:zhipu                   # 只抓智谱 BigModel（纯 fetch，读官方 Markdown）
npm run data:stepfun                 # 只抓阶跃星辰（纯 fetch，读官方 Markdown）
npm run data:minimax                 # 只抓 MiniMax（纯 fetch）
npm run data:baidu                   # 只抓百度千帆（纯 fetch）
npm run data:aliyun                  # 只抓阿里云百炼（纯 fetch）
npm run data:doubao                  # 只抓火山方舟（纯 fetch，读文档 API）
npm run data:xfyun                   # 只抓讯飞星辰 MaaS（纯 fetch）
npm run data:sensenova               # 只抓商汤日日新（纯 fetch）
npm run data:ppio                    # 只抓 PPIO 派欧云（纯 fetch）
npm run data:mimo                    # 只抓小米 MiMo（需要本机 Edge / Chrome）
npm run data:qiniu                   # 只抓七牛云 AI 大模型广场（纯 fetch）
npm run data:ucloud                  # 只抓优刻得优云智算 ModelVerse（纯 fetch）
npm run data:scnet                   # 只抓国家超算互联网模型计费表（纯 fetch）
npm run data:openrouter              # 只抓 OpenRouter 官方模型 API（纯 fetch）
npm run data:opencode-zen            # 只抓 OpenCode Zen 精选模型价目表（纯 fetch）
npm run data:together                # 只抓 Together AI Serverless 价目表（纯 fetch）
npm run data:deepinfra               # 只抓 DeepInfra 公开模型 API（纯 fetch）
npm run data:baseten                 # 只抓 Baseten Model APIs 价目表（纯 fetch）
npm run data:zhinao                  # 只抓 360 智脑模型广场价目表（纯 fetch）
npm run data:ksyun                   # 只抓金山云星流文本模型计费表（纯 fetch）
npm run data:aa                      # 只刷 AA 快照
npm run data:lmarena                 # 只刷 LMArena 快照
npm run data:meta                    # AI 补模型画像（需 API Key，只处理新模型）
npm run data:page -- <url>           # 渲染任意客户端渲染页，导出表格 + 价格行
npm run data:api                     # 生成 public/api 静态 REST API 与旧版兼容文件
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

新增的平台全部优先走纯 `fetch`，只有确实拿不到结构化数据时才保留手工维护：

| 脚本 | 数据源形态 | 处理要点 |
| --- | --- | --- |
| `data:baichuan` | 静态 HTML 表格 | 元/千 tokens ×1000；单列价为输入输出合并计价；2-53B 的时段价进 `tiers` |
| `data:lingyiwanwu` | Next.js RSC 载荷 | 从 flight 数据里按「模型 / 上下文 / 特性 / 场景 / 价格」五元组还原，合并计价 |
| `data:deepseek` | 静态 HTML 表格 | 高峰价为基准、空闲价进 `tiers`；模型 id 与版本号分列读取 |
| `data:zhipu` | Mintlify Markdown | 按「输入单价 / 输出单价 / 缓存命中」表头筛选，折叠区去掉引用前缀，长度分档进 `tiers` |
| `data:stepfun` | Mintlify Markdown | 取缓存未命中、缓存命中、输出三列，语音 token 表按多模态收录 |
| `data:minimax` | 静态 HTML 表格 | 「原价 折后价」取折后；优先服务标签页（1.5 倍）不并入 |
| `data:baidu` | 静态 HTML 表格 | 官方表偶有漏写 `<tr>`，先补齐再按 rowspan 还原；元/千 tokens 折算，峰谷与长度分档进 `tiers` |
| `data:aliyun` | 静态 HTML 表格 | 只取「全球」地域；输入一列、输出可能分非思考 / 思考两列，长度分档进 `tiers` |
| `data:doubao` | 文档中心 JSON | 读 `MDContent` 的 Markdown 表，缓存存储与音频输入价写进说明 |
| `data:xfyun` | 模型列表 JSON | 只收录开放推理报价的模型，微调底座（`Qwen_v2.x`、`internlm`）跳过 |
| `data:sensenova` | 静态 HTML 表格 | 元/千 tokens 折算；表头只有「计费项」，按数据行识别输入 / 输出列 |
| `data:ppio` | 静态 HTML 表格 | 取第一个 ￥ 价；多阶梯进 `tiers`，向量模型表只有一列价格 |
| `data:mimo` | 无头浏览器渲染 | 复用 `grab.mjs --json`；只取人民币表，实时推理为基准、批量推理进 `tiers` |
| `data:qiniu` | Next.js `__NEXT_DATA__` | 直接读页面内嵌的模型 JSON；元/千 tokens ×1000，峰谷价以正常时段为基准、闲时进 `tiers`，批量与长度分档同样进 `tiers` |
| `data:ucloud` | Nextra 静态表格 | 价格列是自然语言，按「输入 / 输出」逐段配对；`输入<=32k` 这类长度条件解析成 `tiers`，非 token 计费的行跳过 |
| `data:scnet` | VitePress 静态表格 | 语言模型取输入 / 输出原价列，向量模型只有输入价；OCR 等按次服务不并入 |

腾讯混元的价格表在文档里是图片，Kimi 的表格由前端组件渲染（`.md` 里表格为空），
两家的 `curl` 与 Markdown 都拿不到价格，因此仍是手工维护；页面改版后重跑脚本或直接改 `pricing.json`。
美团 LongCat 的文档整站是客户端渲染的 SPA，本地无头浏览器只能拿到空白页，暂未接入。

`data:meta` 给价格数据补模型画像。先按模型名归一化去重（跨平台的同款模型只处理一次），
再用搜索源取官方文档、社区资料的摘要，交给 OpenAI 兼容模型抽取 JSON。
搜索源按 `tavily → duckduckgo` 顺序尝试：配了 `TAVILY_API_KEY` 先用 Tavily，失败或没配就自动回退到免密钥的
DuckDuckGo（结果页 + lite 页双端点兜底）；也可用 `SEARCH_PROVIDER=deepseek` + `DEEPSEEK_API_KEY` 换回旧接口。
抽取模型由 `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` 指定任意 OpenAI 兼容服务。结果含参数规模
（MoE 分总参数与激活参数）、深度思考、擅长领域、能力与来源 URL，每个字段带置信度。
`src/data/model-meta.json` 是长期缓存，已增强的模型不再重复调用；每次运行都会从缓存恢复标签，
因此每周价格抓取不会冲掉画像。无密钥时只做缓存恢复并跳过 API 调用。
运行时终端会重绘进度条，每个唯一模型完成后立即输出成功 / 失败、耗时、摘要与派生标签；非交互终端按 10% 里程碑输出进度。

GitHub Actions 上把密钥配到仓库 Settings → Secrets and variables → Actions，定时任务会自动执行画像增强：
`LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL` 必填，`TAVILY_API_KEY` 可选。三者任一缺失时工作流会跳过该步骤，
价格抓取与发布不受影响。

AI 画像任务默认最多运行 5 分钟；模型服务返回无效密钥、额度不足、模型不存在等错误，或者连续 6 个模型处理失败时提前停止。已成功的画像独立保存，剩余模型留待下一轮，不阻塞价格和榜单更新。可用 `--budget-ms` 调节时间预算（0 表示明确关闭时间限制）。

受控词表与搜索源顺序在 `scripts/ai-meta.config.json`，`tags` 只从词表派生，旧的「支持思考 / 视觉 / Agent」
等同义标签会被清理。社区来源可以填参数，但置信度标 `low`，详情面板里显示为「社区信息」。

```bash
LLM_BASE_URL=https://api.openai.com/v1 LLM_API_KEY=... LLM_MODEL=gpt-4o-mini TAVILY_API_KEY=... \
  npm run data:meta -- --limit 5
node scripts/enrich-meta.mjs --dry-run    # 只看待处理清单、搜索源和 query，不调 API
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
- **公网版不提供 Key 输入**：静态站点把 Key 收进浏览器等于公开分发，所以线上只有快照；需要更新时本地跑
  `npm run data:aa`，或在 Actions 页手动触发 `update-data`
- 快照来源页：`https://artificialanalysis.ai`（旧的 `/api/v2/data/*` 已于 2026-11-04 下线）
- 字段归一化在 `scripts/scrapers/fetch-aa.mjs`，AA 调整字段名时只需改这个脚本
- 字段诊断：`npm run data:aa:debug`，打印页面原始键名与候选字段覆盖率；本地有页面缓存时可加 `-- --html scripts/.cache/aa.html`

## LMArena 能力榜

- **内置快照**：`src/data/lmarena.json`，来自 LMArena 官方公开数据集 `lmarena-ai/leaderboard-dataset`，只保留能与本地价格库同款匹配的模型
- **更新**：`npm run data:lmarena`；字段诊断用 `npm run data:lmarena:debug`
- 编程 / 数学分与 AA 指数分属不同量纲，页面分榜展示，不合成综合分
- 价格页「能力下限」按 AA 智能指数过滤；URL 参数 `minaa` 可分享筛选状态

## AA 编程 Agent 榜

- **为什么单独一榜**：AA 已停发模型级 Coding Index / Agentic Index（API 字段长期为 `null`），编程能力改为按「模型 × harness」评的 Coding Agent Index，粒度与模型级榜单不同，不混排
- **内置快照**：`src/data/aa-coding-agents.json`，来自 `artificialanalysis.ai/agents/coding-agents`，落盘 harness、模型、指数、单任务成本、Agent 用时与三个分项
- **更新**：`npm run data:aa-agents`；字段诊断用 `npm run data:aa-agents:debug`
- 指数 = FrontierCode + SWE-Atlas-QnA + Terminal-Bench 等权合成；默认每个模型只保留得分最高的 harness，可关掉该筛选看全部组合
- 多模型路由型 agent（如 Copilot Fusion）标「路由」，分数不代表单一模型

## 订阅套餐对比（Plan）

侧栏 / 底部导航第三项。收录 10 家 38 个**付费**档位，只比**价格与权益**，不做额度等价换算（各家 prompts / 积分 / 美元额度口径不同，换算一定失真）。免费档不进对比：没有价格就衡量不出单位成本。

| 平台 | 档位 | 月付 |
| --- | --- | --- |
| 智谱 GLM Coding Plan | Lite / Pro / Max | ¥118 / ¥538 / ¥1078 |
| Kimi 会员 | Go / Plus / Pro / Max / Ultra | ¥49 / ¥99 / ¥199 / ¥699 / ¥1399 |
| MiniMax M Plan | Go / Explore / Build / Scale | ¥49 / ¥119 / ¥469 / ¥1299（年付折合 ¥40.83 / ¥99.17 / ¥390.83 / ¥1082.5） |
| 阿里云百炼 Token Plan | Lite / Essential / Standard / Pro | ¥39 / ¥79 / ¥139 / ¥312 |
| 小米 MiMo Token Plan | Lite / Standard / Pro / Max | ¥39 / ¥99 / ¥329 / ¥659（年付折合 ¥34 / ¥87 / ¥289 / ¥579） |
| 阶跃星辰 Step Plan | Plus / Pro / Max | ¥99 / ¥199 / ¥399 |
| 讯飞星辰 MaaS Coding Plan | 高效版 / 速通版 | ¥199 / ¥999（季付折合 ¥179.33 / ¥999） |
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

国内新增的 4 家（阿里云百炼 Token Plan、小米 MiMo Token Plan、阶跃星辰 Step Plan、讯飞星辰 MaaS Coding Plan）都提供 OpenAI / Anthropic 兼容 API；只接编程工具、明令禁止 API 调用的套餐不收。

自动抓取：`npm run data:plans` 读取 `scripts/plans.config.json`，抓官方定价页后合并回 `plans.json`，已接入每周 `update-data.yml`（手动可选 `plans`）。单家失败保留旧值并告警；配置里追加 `vendors`（含 `parser`）即可扩展，页面会自动归并厂商 chip 与筛选。

## 部署与打包

**Web（推荐，公测版形态）**

```bash
npm run build     # 产出 dist/，纯静态，任意静态托管都能跑
```

GitHub Pages 走 `.github/workflows/deploy.yml` 自动部署；也可直接丢到 Vercel / Cloudflare Pages / Nginx。
路由用 hash（`#/pricing`、`#/plans`），无需 rewrite 规则。

**桌面 / 移动端（可选）**

Tauri CLI 不再写进 `devDependencies`，避免 Pages 每次构建都下载它；下列脚本通过 `npx @tauri-apps/cli@2.13.0` 按需拉取。

```bash
npm run build && npm run desktop:build    # Windows：nsis exe / msi
npm run android:init                      # 首次生成 android 工程（需 Android Studio + JDK 17）
npm run android:build                     # APK / AAB
```

图标已用 `npm run icons` 从 `scripts/assets/app-icon.png` 生成到 `src-tauri/icons/`（含 Android mipmap）。
不装 Rust / Android 工具链时，`dist/` 可直接部署为静态站点，或用浏览器「添加到主屏幕」（未注册 Service Worker，不做离线缓存）。

## 数据准确性与边界

- 价格以各厂商官方定价页为准，本项目只做汇总，不构成采购建议
- 标注日期为核对日期；厂商调价后重跑脚本或手动改 `pricing.json`
- AA 只覆盖部分模型，本地价格库里只有一部分能匹配到评测数据，其余按价格排序
- 未覆盖：生图 / 语音 / 视频的按次计费（数据结构已支持 `per_call`，可按需补充）

## 看板娘立绘

价格卡在鼠标悬停时会从右侧淡化透出一位 AI 娘，头部锚在卡片右上、身体被卡边裁掉。

- 立绘来源：[蓝色大肥鱼](https://xn--pssy23gqgbz2d718b.com/) · [角色档案](https://xn--pssy23gqgbz2d718b.com/characters)，角色设计：[上善无形](https://space.bilibili.com/4456176)、[ZipZipPipe](https://space.bilibili.com/4168597)，版权归原作者，本项目只做外链引用
- 默认关闭，需在「设置 → 外观与显示 → 看板娘立绘」里手动开启
- 映射规则在 `src/lib/moe.ts`：先按模型名匹配（`deepseek` / `qwen` / `glm` / `claude` / `gpt` …），匹配不到再按平台兜底
- 立绘**不预加载**：指针进入卡片时才挂 `src`，避免首屏上千个请求；单张 webp 近 1MB，首次悬停会有一次网络等待
- 触屏设备无 hover，`@media (hover: none)` 下直接不渲染
