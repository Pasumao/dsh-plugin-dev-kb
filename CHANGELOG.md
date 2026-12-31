# Changelog

## [1.9.3] - 2026-12-31

知识库内容同步批：`npm run refresh-kb` 把 `kb/` 从上游 `e018ed8`（2026-12-23）刷到 `c66d095`（2026-12-29）。
**插件代码零改动**。本批跨了 dsh 的 **0.3 → 0.4 大版本线**：上游补齐了 0.4.0-alpha.2 / alpha.3、
0.4.0-rc.2 与 0.4.1-alpha.1 的升级指南，站点新增会话检索（session-search）子系统页。
selfcheck / smoke 201 项 / kb-eval 29 条全绿。

### 内容变化（`e018ed8` → `c66d095`）

- **站点镜像 204 → 206 页**（图片仍 24 张）：新增 `reference/subsystems/session-search`（会话检索服务，中英各一）。
- **补充文档 920 → 992 篇**（无删除）：
  - `upgrade-guide/v0.4.1-alpha.1/`：17 项变更共 34 篇（新目录）
  - `upgrade-guide/v0.4.0-alpha.2/`：15 项变更共 30 篇（新目录，含 session-search-service、
    session-search-remote-stream、subagent-fork-step、ptc-remove-execution-mode、forge-service-domains、
    workspace-session-stop-session-ids、transcript-width-variables、team-menu-default、input-trigger 等）
  - `upgrade-guide/v0.4.0-rc.2/`：1 项共 2 篇（new-text-file-permissions，新目录）
  - `upgrade-guide/v0.4.0-alpha.3/`：1 项共 2 篇（llm-type-map-declarations，新目录）
  - `upgrade-guide/v0.4.0-alpha.1/`：追加 1 项共 2 篇
  - `persistence-changes/`：新增 2026-12-16 browser-screenshot-css-viewport（中英各一）
- **索引 1127 → 1201 文件**（中文索引 565 → 602，构建约 0.5s）。

### 配套更正

- README / README.en / package.json / `kb/meta/topics.md` / 技能正文 / `kb/README.md`：页数、篇数、
  索引数更正为 206 / 992 / 1201、中文索引 602、子系统页 47 → 48；大文件清单按实测更正
  （config-catalog 359KiB、forge.zh 184KiB、tool-catalog 122KiB；persistence-catalog 仍 403KiB）；
  topics 的「会话与持久化」一行补 `session-search.md`。

### 对本机的意义

已装机宿主为 dsh **`0.4.0-rc.2`**（2026-12-31 读 `resources/app.asar` 实测；npm `latest`/`next` 均为
`0.4.0-rc.2`、`alpha` 为 `0.4.1-alpha.1`）——相对上批的 `0.3.0-rc.5` 是**大版本线跳变**。
本批新增的 0.4.0-alpha.2 / alpha.3 与 0.4.0-rc.2 指南就是 0.3 → 0.4 的破坏点清单；
**`v0.3.0-rc.5` 与 `v0.4.0-rc.1` 没有对应指南目录**（上游未撰写），这两步的变更需按站点镜像与 release notes 核对。

## [1.9.2] - 2026-12-25

知识库内容同步批：`npm run refresh-kb` 把 `kb/` 刷新至上游 master @ `e018ed8`（2026-12-23，含为 DSH 0.4.0-alpha.1
备料的 cordis 4.2.2-alpha.3 家族）。**插件代码零改动**；本批的实际意义是**补上了 0.3.0-rc.4 的官方升级指南**
（上一批 1.9.1 刷新时上游还没撰写）。selfcheck / smoke 201 项 / kb-eval 29 条全绿。

### 内容变化（`9e7a095` → `e018ed8`）

- **补充文档 864 → 920 篇**（站点镜像无变化：仍 204 页 / 24 张图）：
  - **新增 `upgrade-guide/v0.3.0-rc.4/`：13 项变更共 26 篇**——agent-factory-start、agent-request-finish-event、
    compaction-basic-retain-keys、compaction-summary-output-room、credentials-required-at-startup、
    cua-normalized-coordinates、cua-system-input-requests、forge-worktree-split、session-directory-readers、
    session-persistence-deletion-members、ssh-connect-timeout、subagent-results、tool-registry-selector。
  - **新增 `upgrade-guide/v0.4.0-alpha.1/`：11 项变更共 22 篇**——agent-carrier、auxiliary-models、
    cordis-associate-colon、cordis-event-options、job-registry-detach、new-file-preview-removal、
    pi-ai-1-11-model-catalog、subagent-parent-options、workspace-client-environments、
    workspace-environment、workspace-identity-by-id。
  - **新增 4 条持久化变更记录共 8 篇**：2026-12-10 environment-change-event、
    2026-12-13 compaction-summary-request-omissions、2026-12-21 response-identifiers、
    2026-12-23 max-tokens-lowered-cap。
- **索引 1071 → 1127 文件**（中文索引 537 → 565，构建约 0.5s）。

### 配套更正

- README / README.en / package.json / `kb/meta/topics.md` / 技能正文：篇数与索引数更正为 920 / 1127、中文索引 565；
  大文件清单按实测更正（persistence-catalog 403KiB、config-catalog 350KiB、forge.zh 176KiB、tool-catalog 117KiB）。

### 对本机的意义

已装机宿主为 dsh `0.3.0-rc.5`（2026-12-23 更新，走 npm `next` 通道；`latest` 仍是 `0.3.0-rc.4`、`alpha` 为 `0.4.0-alpha.1`）。
本批补上的 **rc.4 十三项指南就是 rc.3 → rc.4 的破坏点清单**（凭据启动校验、CUA 坐标归一与系统输入请求、
会话目录读取器、持久化删除成员、subagent 结果、工具注册选择器等）；**rc.5 的官方指南上游尚未撰写**，
需要时按站点镜像与 release notes 核对。`dsh-upgrade-assistant` 与版本感知横幅会优先命中 rc.4 / 0.4.0-alpha.1 目录。

## [1.9.1] - 2026-12-21

知识库内容同步批：`npm run refresh-kb` 把 `kb/` 刷新至上游 master @ `9e7a095`（2026-12-17，含 dsh 0.3.0-rc.4 发布同步）。
**插件代码零改动**，只换知识库内容与统计口径；selfcheck / smoke 201 项 / kb-eval 29 条全绿。

### 内容变化（`bb6cdc3` → `9e7a095`）

- **站点镜像 200 → 204 页**（图片 16 → 24 张）：新增 computer-use（自动电脑操作 CUA）三篇——
  `guide/computer-use`、`guide/computer-use-mcp`、`reference/subsystems/computer-use`（中英各一），
  随附安装 / 启用 / 应用审批 / macOS 权限四组截图（中英各 4 张）；
  移除 `reference/subsystems/workflow`（中英，上游已删该子系统页）。
- **补充文档 840 → 864 篇**：新增 34 篇升级指南——`upgrade-guide/v0.3.0-rc.1`（cua-bundle-retired）、
  `v0.3.0-rc.2`（11 项：agent-testing-register、chat-session-stats、chat-tools、computer-use-skill、
  cua-default-enabled、cua-native-cleanup、pi-ai-1-10-model-catalog、pi-image-dimensions、
  session-fork-origin-removed、session-fork-stored-cut、session-persistence-fork-continuation）、
  `v0.3.0-rc.3`（5 项：exec-host-allowed-hosts、exec-host-policy-rename、exec-host-workspaces、
  session-history-events、workflow-ralph-removal）；
  移除上游已删的 10 篇：`module-graph`、`graph-atlas`、`event-producer-consumer`（中英各一）、
  `subsystems/computer-use`（已升级为站点正式页）、`upgrade-guide/v0.2.3-alpha.4/exec-host-ssh-node-runtime`。
- **索引 1043 → 1071 文件**（中文索引 523 → 537，构建约 0.5s）。

### 配套更正（清死链与过期数字）

- `kb/meta/topics.md`：删掉指向已移除文档的引用（`event-producer-consumer`、`module-graph`、`graph-atlas`、
  `subsystems/workflow`），子系统速查补 `computer-use`，使用指南段补两篇 CUA 指南，
  大文件清单按实测更正（persistence-catalog 399KiB、config-catalog 345KiB、forge.zh 188KiB、tool-catalog 118KiB）。
- `skills/dsh-plugin-dev-kb.md`：目录树去掉 `module-graph`，guide 清单补 CUA 两篇，大文件清单同上更正。
- `kb/README.md`：目录树去掉 `module-graph`，guide 清单补 CUA 两篇。
- README / README.en / package.json：页数、篇数、索引数更正为 204 / 864 / 1071，
  索引构建耗时按实测更正为约 0.5s；补充文档类目里的「模块图」随上游删除改为「UI 规范」。

### 对本机的意义

已装机宿主为 dsh `0.3.0-rc.3`，本批新增的 `upgrade-guide/v0.3.0-rc.3/` 五篇正是该版本的变更清单
（exec-host 允许主机 / 策略改名 / 工作区、会话历史事件、workflow-ralph 移除），
`dsh-upgrade-assistant` 与版本感知横幅会优先命中。上游 master 已同步到 0.3.0-rc.4，但尚未附升级指南。

## [1.9.0] - 2026-12-13

检索质量批：`dsh_kb_search` 的排序内核换成 BM25，补齐中文查询分词、原文出处、版本感知与中英术语桥。
**知识库内容本身没有变化**（站点 200 页 / 补充 840 篇 / 索引 1043 文件不变），输出契约也不变。

### 检索质量

- **中文查询分词**：此前按空白切词，中文用户不在字之间加空格，「怎么给插件加设置页」整句当一个词 ⇒
  0 命中。现按书写系统分段：CJK 段做二元切分（怎么/么给/给插/插件/…/设置/置页），单字段落保留单字，
  英文与 API 词仍整词；虚词表按「整词相等」过滤（设置/事件/发布这类实词不受影响），词项上限 32，
  整段另留一个低权重弱匹配词（0.4）供命中行扫描与术语桥使用。
- **BM25 打分**（k1=1.2、b=0.75）取代「命中行数平方累加 + 固定加分 + 教程 +2」：标题 4 / 路径 2.5 /
  正文 1 三字段各自做词频饱和与长度归一化，IDF 用 Lucene 形态 `log(1 + (N-df+0.5)/(df+0.5))`（恒为正）。
  文档侧词项在索引构建期一次统计（CJK 二元词 + 英文整词 + camelCase/分隔符拆出的子词），查询期只做加权
  与二分查表，不再逐文件逐行跑正则。中文索引 523 文件构建约 0.4s，单次检索中位 <1ms。
- **复合标识符**：`ctx.tools.register` 这类整串命中乘 1.6（压过拆开的子词 ×0.5 蹭路径权重的噪声），
  子词只用于补充召回。
- **API 标识符查询分类**（`classifyQuery`）：点分/下划线标识符、驼峰词（`SessionEventMap`）、单个英文词
  判为 identifier，参考区文档 ×1.4（cookbook ×1.15）、core-guidelines/postmortem ×0.5、
  defensive-patterns/i18n ×0.6——修正「查 `ctx.tools.register` 第一名是提示词规范、查 `SessionEventMap`
  第一名是 todo 补充文档」这类被大段复述 API 名的规范/复盘文挤占的问题。中文自然语言查询系数恒 1，
  排序与旧版一致。

### 出处与版本感知

- **原文出处**：检索结果与 `dsh_kb_read` 输出新增「原文：…」行——site 文档映射到线上文档站
  （以 `kb/INDEX.md` 的 URL↔文件对照为准，含别名路由；查不到按路径推导），extra 文档映射到 GitHub blob
  （`kb/meta/source.json` 的 commit；缺 commit 时回退 master 分支并在输出里显式标注）；meta 等没有线上
  出处的文档不打印。映射在索引构建期一次建好，检索/阅读零额外读盘。
- **版本感知排序**：`search` 新增 `hostVersion` 入参（`lib/index.js` 把探测到的宿主版本传下去），升级类
  查询按「指南目录版本 vs 宿主版本」乘系数：查询点名的版本 2.2、与宿主相等 2.0、宿主已走过的相邻版本
  1.6、远旧 1.3、比宿主新（快照领先）0.8；不传或传非法版本退回旧逻辑，不抛错。
- **快照过期提示**：`kb/meta/source.json` 的 `fetchedAt` 距今超过 14 天时，版本横幅追加「快照已 N 天未
  更新，可升级插件或跑 `refresh-kb`」；日期非法 / 文件缺失 / 未来日期都不提示。
- 新增可测导出：`parseSnapshotDate` / `snapshotAgeDays` / `snapshotBanner`（`lib/kb-version.js`）、
  `classifyQuery` / `tokenize` / `siteRouteUrl` / `buildUrlResolver` / `urlForRel`（`lib/kb-search.js`）。

### 跨语言

- **中英术语桥**：新增 `lib/kb-glossary.js`（插件开发高频词的中英对照表），查询期做低权重双向扩展——
  中文问法能命中英文标题/路径（设置 → settings.md），英文问法能加分到中文正文；扩展词正文 ×0.35、
  标题/路径 ×0.9，永远低于原词，单次最多 24 个扩展词项；API 标识符查询不做扩展（名字必须字面精确）。
- 中文索引补收 `extra/` 下没有中文对照的英文原文（如 `extra/i18n/terminology.md`），此前这类文档中文
  查询永远召不回（中文索引 519 → 523 文件）。

### 可维护性

- **技能统计动态化**：新增 `lib/kb-stats.js`，`skills/dsh-plugin-dev-kb.md` 里的页数 / 篇数 / 索引条目 /
  commit / 快照日期改为 `{{KB_PAGES}}` 等 5 个占位符，注册技能时从 `kb/meta/source.json` 与
  `search-index.json` 实测填充——`refresh-kb` 同步后不用再手改技能正文；文件缺失或 JSON 损坏降级为
  「若干」/「未知」，技能照常注册，拼错或旧版残留的 `{{KB_*}}` 一并清成「未知」，绝不裸给模型。

### 测试

- **新增 `scripts/kb-eval.mjs`**：29 条标准问题回归基准（中文自然语言 / 中文短词 / 英文 / API 名 /
  升级指南版本感知 / 跨语言 / scope 边界），逐条打印首位与 top-3；`npm run kb-eval` 单独跑，
  `smoke` 复用同一份用例。
- `scripts/smoke.mjs` 47 → 201 项：分词与分类单元、BM25 排序基准、原文 URL 映射（含 INDEX.md 缺失回退、
  source.json 缺 commit 标注）、快照年龄与横幅、占位符填充与降级、hostVersion 传递与「不改写非升级查询
  排序」、检索耗时上限等；`selfcheck` 全绿。

### 兼容性

- 输出契约不变：`hits` / `empty` / `topics` 三种形态、命中文件 + 行号 + 片段的结构照旧；新增字段
  （`url`、`queryKind`、`urlNote`）都是追加，旧调用方按字段名取用不受影响。
- 零依赖、零构建不变；不传 `hostVersion` 时升级指南退回旧排序，文档类别权重只作用于英文标识符查询，
  中文自然语言查询的排序与旧版一致。
- `npm run kb-eval` 是新增脚本，`selfcheck` / `smoke` / `refresh-kb` / `rebuild-index` 用法不变。

## [1.8.7] - 2026-12-13

知识库内容同步批：`npm run refresh-kb` 把快照从上游 master `4b399c3`（2026-11-25）推进到
`bb6cdc3`（2026-12-13）。这轮上游变更很大：已发布到 dsh `0.3.0-rc.1`（vendor 升到 cordis 4.2.0 /
schemastery 3.20.0），文档目录重构为 `docs/user/` 分层（站点路由不变，`kb/site/` 布局不变）。

- **站点镜像 198 → 200 页**：新增 `guide/deepseek-chat-import`（导入 DeepSeek 聊天记录与 Chat 模式，
  中英双语 + 12 张截图，图片总数 4 → 16）。
- **补充文档 658 → 840 篇**：新增 `subsystems/` 的 exec-host / im / read-aloud / shared-texture、
  `core-guidelines/prompt`、2026-10-19～2026-12-07 的 `persistence-changes/`，以及
  `upgrade-guide/` 的 v0.2.3-alpha.2、alpha.3、alpha.4 与 v0.3.0-alpha.1 目录
  （后者记录 `@deepseek-ai/dsh-client-ui-rewind` 移除；alpha.4 含 declarative agents 配置移除、
  subagent continuable provider、session-panel activities API 等变更）。
- **索引 859 → 1043 文件**（中文索引 427 → 519；英文 522）。
- **统计数字对齐**：`package.json` 描述、README 中英版、知识库技能、`kb/README.md`、
  `kb/meta/topics.md` 全部更新为新数字；topics 补 `deepseek-chat-import` 导航，升级段落改为
  「0.1.x → 0.3.x 重点」。
- **`scripts/smoke.mjs`**：新指南目录落地后，`matchUpgradeGuide` 的预发布断言
  `0.2.3-alpha.9` 预期由 `v0.2.3-alpha.1` 更新为 `v0.2.3-alpha.4`；47 项冒烟全绿。
- **宿主提示**：本机 desktop 仍是 dsh `0.2.2-rc.5`，知识库快照已覆盖 0.3.x 变更；版本横幅与技能
  都按「快照可能领先宿主，以安装包为准」处理。

## [1.8.6] - 2026-11-25

现代化 + 校对批，全部在宿主 dsh `0.2.2-rc.5` 上核实。**知识库内容没有变化**：`npm run refresh-kb`
重跑后上游 master HEAD 仍是 `4b399c3`（与 1.8.5 同步点相同），`site/` 198 页、`extra/` 658 篇、
索引 859 文件不变；只有 `kb/meta/source.json` 与 `kb/README.md` 的同步日期更新为 2026-11-25。

- **修复 `searchTool: false` 不生效**：1.8.0–1.8.5 的实现在 `readTool` 开启（默认）时会把 `dsh_kb_search`
  一并注册。现两个开关相互独立，都为 `false` 时只保留技能（沙箱实测：profile patch 里按 id 写
  `searchTool: false` 后只剩 `dsh_kb_read`）。
- **版本横幅补上 CLI / web 形态**（`lib/kb-version.js`）：当前宿主把 `dsh-base` / `dsh-web-app` 等 bundle
  固定从 dsh 安装目录解析、不再装进 profile，沿祖先目录找核心包的旧探测落空，横幅随之消失。新增「宿主
  进程入口」探测（`process.argv[1]` 落在核心包目录内），排在桌面 `app.asar` 之后、祖先目录里的副本之前；
  dsh 0.2.2-rc.5 的 CLI 下实测横幅报 `0.2.2-rc.5（探测自 cli entry）`。`detectHostVersion` 的 JSDoc 写明
  参数是「已安装副本目录」，传源码检出目录返回 `null` 属设计内行为。
- **横幅与技能写清升级指南的目录语义**：`extra/upgrade-guide/vX/` 收录的是 vX **之后**引入的变更，
  不是 vX 已含的变更（实测：`v0.2.3-alpha.1/node-24-22-3` 的 Node 门槛实际落在 0.2.3-alpha.2；
  rc.3 / rc.5 目录写明「已移除」的 `working_directory` 工具与 `ctx.sessionQuery.inspectSession`，在
  0.2.2-rc.5 的包里仍然存在）。此前横幅说「含 vX 前后的变更」，容易把尚未进入宿主的变更当成现状。
- **工具入参兜底**——原始 JSON Schema 工具的入参不经宿主校验（rc.5 实测：类型错误、非法 JSON 都原样
  进入 `execute`）：`dsh_kb_search` 收到非数字 `maxResults` 时不再清空命中、误报「无命中」（回退默认 8，
  沙箱实测）；`dsh_kb_read` 的 `offset` / `limit` 为小数时截断为整数（此前行号会输出成小数）。
- **工具描述订正**：`dsh_kb_search` 不再写死「站点 194 页」（实际 198，且每次同步都会过时）；
  `dsh_kb_read` 的 `path` 示例换成真实存在的路径（原示例 `extra/upgrade-guide/v0.2.0-rc.2/guide.zh.md`
  并不存在）。
- **`scripts/rebuild-index.mjs`**：统一按 LF 提取标题与字符数。此前被 autocrlf 检出成 CRLF 的文件提取不到
  标题（如 `kb/README.md` 在索引里标题为空），本地与 CI 各跑一次就产生无意义的 diff。同时重新生成
  `kb/meta/site-pages.txt`：此前靠手维护、停在 188 页且带 BOM，现与镜像同步（198 页、无 BOM）。
- **`scripts/smoke.mjs`**：30 → 47 项。删掉一条恒真的断言（`|| true`），补上开关独立性、`{{KB_ROOT}}`
  替换、CLI 入口探测、入参兜底、示例路径存在性、描述不写死页数等断言；同一套冒烟跑 1.8.5 的 `lib/`
  有 9 项真实失败，确认断言有区分力。`scripts/selfcheck.mjs` 新增「派生清单与镜像一致」核对。
- **`.gitignore`** 补 `.refresh-tmp/`、`.smoke-tmp/`、`.selfcheck-tmp.asar`：脚本中途失败留下的残片此前
  会以未跟踪文件出现，`git add -A` 会把整个上游克隆带进提交。
- **4 个技能按 rc.5 实测订正**：
  - `dsh-dev-sandbox`：启动语法改为 `dsh --profile <沙箱名> --port 0 --no-open`（原写法
    `dsh web --profile X` 在 rc.5 报 `select a profile only once`）；补独立 `DSH_HOME`、用
    `--from-default-profile web` 一步建出能跑 Web UI 的沙箱、`file:` 副本与 `link:` junction 的差别、
    HMR profile 的 `already-installed`、闸门拒绝文案、双挂载与 `desktop` profile 的实测表现；坑表 7 → 12 行。
  - `dsh-plugin-starter`：写清兼容闸门与 peer 的现行规则（声明了 `engines.dsh` 就只看它；预发布宿主上
    `^0.2.2` 被拒、`>=0.2.0 <0.3.0` 通过）；「零 `@deepseek-ai/*` import」由硬规则改为两种受支持的工具
    写法（`defineTool` + peer 声明 / 原始 JSON Schema + 自行校验入参）；新增 Config schema 行；
    `cordis.patch.yml` 一行不再说「在此声明配置 schema」；`engines.node` 不再一律写 `>=18`。
  - `dsh-upgrade-assistant`：写清指南的目录结构与目录语义；Node 门槛 `^24.22.3 || >=26.13.1` 的生效版本
    由 0.2.3-alpha.1 订正为 0.2.3-alpha.2；补 `npm view … versions`、`@deepseek-ai/dsh-base` 的 `latest`
    是陈旧值、以及「某条变更是否已在宿主里」的核对方法。
  - `dsh-plugin-dev-kb`：删掉目录树里多挂在 `reference/` 下的 `guide/` 行；新增「知识库可能领先宿主」的
    阅读原则。
  - 三个技能的 `description` 去掉对 `nonebot-plugin-dev-kb` 的引用（未上 npm、已不再维护）。
- **README 中英对齐**：安装段区分 Desktop（`desktop` profile 由客户端独占管理，CLI 会拒绝）与 CLI / Web；
  配置段给出按 id 覆盖的完整写法，并写明两个开关独立（原文「`searchTool: false` 只保留技能，不注册工具」
  与代码不符）；双挂载的描述改为 rc.5 的实测表现（同 id 的条目是覆盖、不是重复挂载；
  `duplicate loader entry id` 启动即崩是旧宿主的行为）；「使用」补 `dsh_kb_read`，「自检」补 `smoke`；
  索引构建耗时按实测改为约 60–80ms；相关插件表前后补空行。英文版同步全部改动。
- `package.json`：`description` 补上 starter / upgrade-assistant 两个技能与 `dsh_kb_read`；
  `keywords` 补 `deepseek-harness`。`cordis.patch.yml` 只改注释（写明按 id 覆盖传配置的写法）。

## [1.8.5] - 2026-11-23

- **知识库内容同步至上游 master `4b399c3`**（2026-11-23，refresh-kb 一键执行）：
  `site/` **194 → 198 页**（新增 session-control「向另一个 Session 发消息」、
  cookbook/contributing-system-messages「向系统提示词贡献指令」中英 4 页；46 个文件内容更新，
  含 tool-catalog / config-catalog / persistence-catalog 与多篇 subsystems 参考）；
  `extra/` **608 → 658 篇**（35 个文件更新 + 50 新文件：core-guidelines/ 编码准则 10 篇、
  v0.2.2-rc.5 升级指南 14 项变更 28 篇、v0.2.3-alpha.1 升级指南「Node 门槛抬到
  ^24.22.3 || >=26.13.1」、5 条新持久化变更记录——system-section-admissions /
  sdk-prompt-time-zone / action-card-decision-event / cua-activity-context / cua-input-notices）；
  索引与 INDEX.md 重建（**805 → 859 文件**）。
- **修复 desktop 版本横幅自 1.8.3 起从未真正命中的 asar 探测**：1.8.3 假设壳内核心包在
  顶层 `node_modules/`（扁平布局），但真实桌面壳一直把 dsh 应用树打包在 `dsh/` 子目录下
  （嵌套布局，asar 修改时间 11-18 早于 1.8.3 发布——布局从未变过，是探测假设从未命中），
  于是静默回退到 profile 层陈旧副本、横幅持续误报旧版本。现改为**在 asar 文件树里按层
  广度优先搜索 `node_modules/@deepseek-ai/{dsh,dsh-base}`，最浅命中为准**，不再依赖壳的
  打包布局；壳在但读不到核心包时**回退不再静默**——横幅来源明说「已回退、可能落后」。
  实测真实桌面壳读到 `0.2.2-rc.5`（约 25ms，仅启动时跑一次；全树未命中遍历约 3ms）。
- **补上 1.8.3 缺的端到端测试**：`detectHostVersion` 支持注入 asar 路径；新增
  `scripts/asar-fixture.mjs` 合成 asar 夹具；selfcheck / smoke 新增嵌套布局、最浅优先、
  条目损坏回退等断言（已验证区分力：同一组用例旧实现 3 项失败、新实现全过；smoke 29 项全绿）。
- **文档全面对齐新快照**：
  - topics.md：修 `extra/defensive-patterns.md` 断链（上游已拆分为目录，入口
    `defensive-patterns/general.md`）；补 session-control / contributing-system-messages /
    core-guidelines / web-server（remoteConnection）条目；索引数字 859。
  - kb/README.md：目录树、子系统页数、core-guidelines 条目。
  - 4 个技能：主技能路径前缀 / 大文件清单 / 数字；upgrade-assistant 改查 dist-tags
    三 tag（latest / next / alpha 可能相差多个预发布版本）+ Node 运行环境门槛 +
    兼容闸门先读 `engines.dsh` 再读 peer 的现行优先级；sandbox 补 Node 门槛坑表行；
    starter 补 `engines.dsh` 声明规则（声明了就只看它、忽略 peer）。
  - README 中英：**删掉会导致双挂载崩溃的「手动 insert」安装指引**（本插件自带 bundle，
    `dsh plugin add` 自动挂载）；统计数字 198 / 658 / 859；「更新知识库」改为
    `npm run refresh-kb` 一键流程 + 每周 Action；英文版补 kb sync badge、
    相关插件表移除已弃用的 workbench、补 future-session 与 agentos（npm 已发布、
    GitHub 仓库未公开）、dsh-notify 描述去掉托盘字样（对 npm 0.1.7 与未发布的 0.2.0 都成立）。
  - cordis.patch.yml 注释修正（「插件无 JS 代码」早已过时）。

## [1.8.4] - 2026-11-19

- 全文校对批（宿主已升级到 dsh 0.2.2-rc.5，dist-tags：latest=rc.1 / next=rc.5）：
  - **dsh-upgrade-assistant 技能**：目标版本不再只看 `npm view … version`（`latest` tag
    停在 rc.1，会误导追预发布的用户）→ 改查 `dist-tags`（`next`）；当前版本明确
    「desktop 形态以关于页/版本横幅（app.asar 探测）为准，profile 层共享副本会落后」。
  - **dsh-dev-sandbox 技能**：补实测配方——与主力 desktop 并行时共写 `~/.dsh` 会锁竞争挂死，
    设独立 `DSH_HOME` 或直接 `node …/lib/bin.js` 启动；常见坑表补对应行。
  - 主技能树与 topics.md 补漏掉的 guide 页：plugin-market（插件市场与收录）、
    desktop-uninstall-cleanup。
  - README（中英）检索索引描述 314 → 400 文件（实测中文索引 400 文件 / 57ms；
    805 为 search-index.json 双语总量，索引按语言分册是设计行为）。
- 工具（dsh_kb_search / dsh_kb_read）与 starter 技能逐字核对，无变化。

## [1.8.3] - 2026-11-19

- **版本感知横幅支持 desktop 形态真实版本**：新增零依赖 app.asar 探测——从宿主进程可执行文件
  附近找 `resources/app.asar`，直接解析 asar 头读壳内 `@deepseek-ai/dsh` 的真实版本，
  优先于 profile 层共享 node_modules 副本（后者实测落后于桌面壳真实核心，横幅会误报旧版本）。
  非 desktop 形态（node 直跑/沙箱）该探测安全落空，回退原有目录逐层查找，行为不变；
  `dsh_kb_search` / `dsh_kb_read` 输出的横幅来源标注变为 `desktop app.asar`。
- selfcheck 新增合成最小 asar 的解析单元断言（含壳自身 package.json 诱饵，验证选中 @deepseek-ai/dsh）。
- **refresh-kb.yml 防 Action 撞车**：checkout 改 `fetch-depth: 0`，push 前先
  `git pull --rebase -X theirs origin main`（本地手动同步刚推过时自动 rebase，冲突以新鲜同步为准；
  2026-11-19 本地同步即撞上 11-16 的 Action 自动提交，此前需手工处理）。
- 过时文案修正：topics.md 检索索引 373 → 805 文件、upgrade-guide 清单改为「以目录实际清单为准」
  并补充 0.2.2-rc.3/rc.4 要点（working-directory 工具移除、create_worktree 合并为 enter/exit_worktree）、
  子系统速查补 `account.md`（DeepSeek 账号/凭据）；主技能 subsystems 计数 46+ → 47（含 account）；
  dsh-upgrade-assistant 技能去掉会过时的版本区间硬编码。

## [1.8.2] - 2026-11-19

- **知识库内容同步至上游 master `2e39e70`**（2026-11-19）：`site/` 全量刷新（194 页不变，
  54 个文件内容更新，含 tool-catalog 大改、多篇 subsystems 参考、quickstart/providers/
  plugin-market/python-sdk/schedule 等 guide 页）；`extra/` 以发布清单差集重建 **554 → 608 篇**
  （新增 v0.2.2-rc.3 升级指南 22 篇变更、v0.2.2-rc.4 升级指南 3 篇变更、account 子系统中英文档、
  2026-11-13 workspace-root/change 持久化变更——Host 移动 Session 目录改记新事件，
  旧读者会拒绝含该行的日志）；索引与 INDEX.md 已重建（805 文件）。
- 技能/README/工具描述统计数字同步更新（194 页 / 608 篇 / 805 文件）；
  修复 refresh-kb.mjs 对 kb/README.md「站点页面」行的正则失配（此前停留在 192）。

## [1.8.1] - 2026-11-14

- **知识库内容同步至上游 master `39163dd`**（2026-11-14）：`site/` 全量刷新 **192 → 194 页**
  （新增 desktop-uninstall-cleanup 中英指南）；`extra/` 以发布清单差集重建 **468 → 554 篇**
  （新增 office-kit 子系统、v0.2.1-rc.4 ~ v0.2.2-rc.2 升级指南、2026-11-05 timeline-priority 持久化变更等）；
  索引与 INDEX.md 已重建（751 文件）。
- 技能/README/工具描述统计数字同步更新（194 页 / 554 篇 / 751 文件）。

## [1.8.0] - 2026-11-07

- **新增 `dsh_kb_read` 工具**：知识库局部阅读——按知识库相对路径 + 行号窗口（`path`/`offset`/`limit`，
  单窗口上限 400 行）读原文，输出带行号，自动防大文件整读、拒绝目录越界与非 .md 文件；
  自动提示中英对照版本的对应路径（`site/` ↔ `site/en/`、`extra/*.zh.md` ↔ `extra/*.md`）与续读位置。
  与 `dsh_kb_search` 形成检索→阅读闭环，替代用通用 read 工具手动定位。
- **新增版本感知横幅**（`lib/kb-version.js`）：宿主加载插件时探测 `@deepseek-ai/dsh`（或 dsh-base）
  实际版本，`dsh_kb_search` / `dsh_kb_read` 输出自带「知识库快照同步自上游 master，可能领先宿主」
  提示 + 对应 `extra/upgrade-guide/<vX.Y.Z>` 指南路径（精确命中优先，否则取 ≤ 宿主版本的最大指南目录）。
  探测失败安全（拿不到版本只少横幅，不影响工具可用性）。
- **新增 `dsh-plugin-starter` 技能**：从零新建合规 dsh 插件的脚手架指南——骨架文件清单
  （package.json 含 `dsh.bundle.patch` 与 peer 显式预发布范围、cordis.patch.yml、双语 README
  含安装命令/双标题/相关插件段、selfcheck、CHANGELOG）、命名与 needsConfig 反向检测红线、
  GitHub description/homepage/topics 补齐命令、沙箱冒烟验证闭环（与 dsh-dev-sandbox 联动）。
- `scripts/selfcheck.mjs` 扩展 1.8.0 断言（kb_read 注册 / 版本探测接入 / starter 技能完整性）；
  新增 `scripts/smoke.mjs` 离线冒烟（假 harness 真执行两个工具的 execute，26 项断言）。
- 主技能正文使用流程更新为「search → kb_read → 文件工具兜底」三段式。

## [1.7.0] - 2026-11-07

- **新增 `dsh-upgrade-assistant` 技能**：升级 dsh 版本时的迁移助手。agent 按标准流程工作——
  确定当前/目标版本 → 读取知识库 `extra/upgrade-guide/` 区间内逐版本官方升级指南与
  `extra/persistence-changes/` 持久化变更 → 输出备份/变更摘要/插件兼容闸门预判/回滚方案四段式
  检查清单 → 升级后按「skipping profile bundle」警告与旧会话加载情况逐条验证。
  明确红线：未备份不动 profile、不擅自用 allow-version 绕过兼容闸门、知识库快照缺目标版本时如实告知而非编造。

## [1.6.1] - 2026-11-07

- **知识库内容同步至上游 master `fcc0ad4`**（2026-11-07）：`site/` 全量刷新（192 页不变，内容更新）；
  `extra/` 以发布清单差集重建 **439 → 468 篇**（删除 191 篇过时文档，新增 0.2.1/0.2.2 系列升级指南、
  2026-10/11 持久化变更记录、forge / computer-use / mcp 等子系统文档）；索引与 INDEX.md 已重建（663 文件）。
- **新增 `npm run refresh-kb` 一键刷新脚本**（`scripts/refresh-kb.mjs`）：克隆上游 → 站点投影 →
  覆盖 site/extra → 重建索引与 `meta/source.json`，全流程自动化。
- **新增 GitHub Action 每周自动同步**（`.github/workflows/refresh-kb.yml`）：每周一从上游 master
  刷新知识库，有变更即自动提交；README 顶部新增「kb sync」动态 badge（数据来自 `meta/source.json`）。
- README（中英）统计更新，新增「30 秒验证装好了」段。

## [1.6.0] - 2026-10-30

- **新增 `dsh_kb_search` 工具**：知识库本地打分检索（零 token、毫秒级、零运行时依赖）。
  一次调用返回命中文件路径 + 行号 + 上下文片段（每文件最多 3 处，前后各 2 行），替代
  agent 多轮 grep/read 检索 634 文件知识库。
  - 参数：`query`（空白分词多词；空或 `"topics"` 返回主题导航）、`scope`（`api` 只搜
    API 签名/目录类文档：tool-catalog / config-catalog / capability-seams / cordis-api /
    subsystems 等）、`lang`（zh 默认；en 首次调用现场建索引）、`maxResults`（默认 8）。
  - 打分：标题 ×8、路径 ×4、正文行命中平方和（多词同现加权）、路径子词弱匹配
    （`ctx.tools.register` → tool.md）、`site/develop|guide/` 教程优先 +2。
  - 索引惰性构建（首次调用时，~60ms / 314 个中文文件）、内存缓存、只读不写；
    `searchTool: false` 可关闭。
  - 技能 `dsh-plugin-dev-kb` 检索指南同步改为「工具优先，文件工具兜底」。

## [1.5.2] - 2026-10-21

- `dsh-dev-sandbox` 技能去掉固定 `dev` profile 约定：**沙箱 profile 名由 agent 按任务自定**
  （建议 `sb-<插件名>`），建前检查不与现有 profile（尤其主力）重名，端口同样自选空闲高位端口；
  新增沙箱「用完即删、不留残留」的收尾说明。

## [1.5.1] - 2026-10-21

- **知识库同步上游 master `687f282e`（2026-10-17）**：
  - 站点镜像 188 → **192 页**（中英各 96），全量刷新；`kb/extra/` 补充文档 182 → **439 篇**
    （上游 `docs/` 大幅扩充，按 docs.ts 发布清单差集重建）；索引 373 → **634 文件**。
  - 修复 `kb/meta/source.json` 历史 bug：自始以 GBK 编码提交（含 BOM + 控制字符），
    JSON.parse 恒失败、中文字段永久乱码；现重写为 UTF-8 无 BOM。

## [1.5.0] - 2026-10-21

- **定位升级为「dsh 插件辅助」**（插件 id / 包名 `dsh-plugin-dev-kb` 不变，避免破坏挂载与市场收录）。
- 新增 `dsh-dev-sandbox` 技能：独立 dev profile 开发沙箱工作流——开发中的插件隔离装进
  `~/.dsh/profiles/dev`（默认名，用户可指定），agent 自主后台启动（`dsh web --profile dev
  --port 3081`，npx 拉与主力同版本的 dsh CLI）、自主重启（查端口 PID → Stop-Process → 起回）、
  读 `skipping profile bundle` 警告与崩溃栈、headless 冒烟验证；插件崩了只崩沙箱，
  绝不影响主力 dsh，全程不要求用户重启。含初始化（`plugin --profile dev add file:` /
  `link:` 挂载 / 兼容闸门 / 双挂载禁令）与进主力 profile 的收尾流程。
- `lib/index.js` 无需改动：skills/ 目录自动扫描，新技能文件即插即用。

## [1.4.0] - 2026-10-10

- 知识库同步至上游 master `5badb150`（2026-10-10，对应 dsh `0.2.0-rc.2` / `0.2.1-alpha` 时期）：
  站点镜像维持 188 页（中英 94/94），全部页面内容刷新；页面集合变化：
  `subsystems/code-runtime` → `subsystems/ptc-runtime`（dsh 0.2.0 更名）、`subsystems/invariants`
  移除、新增 `guide/public-deployments`（公共部署，中英一对）、新增 `subsystems/sidebar-right`
  与 `subsystems/client-resources`（中英一对）。
- 补充文档 62 → 182 篇：新增 `upgrade-guide/`（0.1.7-rc.2 / 0.2.0-rc.2 升级指南，
  schedule-bundle-retired / remove-runtime-invariants / subpath-plugin-display-manifest 等）、
  `persistence-changes/`（持久化格式变更记录与历史格式）、`cookbook/reviewing-persistence-type-changes`、
  `subsystems/`（boot / browser-use / claude-code-mods / computer-use / deliverables / mcp /
  office-to-pdf / otel / product-telemetry / ssh / voice-input 等）。
- 更新 `kb/meta/source.json` 与 `site-pages.txt`；重建检索索引（253 → 373 文件）与 INDEX.md；
  `topics.md` 新增「版本升级与持久化变更」主题，子系统速查同步 ptc-runtime 更名与新页面。

## [1.3.0] - 2026-09-10

- 修复：移除每次加载覆写 `state.json` 的调试残留（纯数据插件本不需要持久化状态）；
- 改进：日志改用 `ctx.logger` 标准输出；
- 改进：清理逻辑改为 `ctx.effect` 标准模式（插件卸载自动撤销，零残留）；
- 文档：相关插件段补齐 dsh-plugin-context-trim 行（修复表格断行）；npm files 补 `docs/`（README 引用的 banner）。

## [1.2.0] - 2026-09-10

- 知识库同步至上游 master `aa8262ec`（2026-09-10，距上次基线 `d347e703` 跨 1167 个 commit）：
  站点镜像 184 → 188 页（中英 94/94）；上游 docs 重构进 `docs/user/` 子目录（发布清单
  `website/docs.ts` 照常投影，站点路由不变）。
- 补充文档 58 → 62 篇：新增 `cookbook/adding-a-session-format-version`（会话格式版本号新增流程，
  中英一对）与 `session-format-status`（会话格式状态，中英一对）。
- 更新 `kb/meta/source.json` 与 `site-pages.txt`；重建检索索引（245 → 253 文件）与 INDEX.md。

## [1.1.0] - 2026-09-05

- 知识库同步至上游 master `d347e703`（2026-09-05，对应 dsh `0.1.2-rc.1`）：站点镜像 182 → 184 页
  （中英 92/92），89 页内容更新（config-catalog / tool-catalog / api-gateway / 全部 46 个子系统页 /
  cookbook 3 篇 / guide providers+schedule / cordis-tutorial 07 / llm-adapter 等）；
  新增 `guide/network-proxy`（代理后运行 DSH，中英一对）。
- 补充文档 56 → 58 篇：新增 `cookbook/adding-a-remote-api`（ctx.remote 端点五步操作，中英一对）。
- 更新 `kb/meta/source.json` 与 `site-pages.txt`；重建检索索引（241 → 245 文件）与 INDEX.md；
  `topics.md` 新增 network-proxy 入口与 adding-a-remote-api 扩展条目。

## [1.0.9] - 2026-08-30

- 知识库同步至上游 master `cd5ef814`（2026-08-30）：站点镜像 168 → 182 页（中英 91/91），
  101 页内容更新；新增 `guide/github-review`、`guide/schedule`、`guide/mcp-memory`、
  `develop/practice/dynamic-cordis`、`reference/api-gateway`、`reference/subsystems/conversation|slots|web-client`
  （各中英一对）；移除上游已下线的 `reference/cookbook/adding-a-conversation-node`。
- 补充文档 52 → 56 篇：`api-gateway` 升入站点，新增 `deepseek-llm-api-wire-extensions`、
  `subsystems/todo`、`subsystems/webhook`（各中英一对）。
- 更新 `kb/meta/source.json` 与 `site-pages.txt`；重建检索索引（223 → 241 文件）与 INDEX.md；
  `topics.md` 修复断链并新增「API Gateway 与服务接入」「使用指南进阶」主题。

## [1.0.8] - 2026-08-29

- 文档：首屏数字带（168 页 · 52 篇 · 223 索引 · 0 依赖）；安装 yaml 标注「唯一的一步，复制即用」；新增「5 分钟验证」节；
- 元数据：description/keywords 搜索工程（keywords 10 → 17）；
- 新增英文版 README.en.md 与双语切换行。
## [1.0.7] - 2026-08-25

- 相关插件段新增 dsh-plugin-windows-guard（Windows 环境防坑守则 skill 插件，互相引流）。


## [1.0.6] - 2026-08-21

- 整理：package.json 补 `selfcheck` / `rebuild-index` npm 脚本（发布前可一键自检）；
  `.gitignore` 补 `*.tgz` / `*.orig` / `*.rej` / `.vscode/`；README 新增「自检」小节。

## [1.0.5] - 2026-08-21

- README 新增「相关插件」互相引用段（列出同系列已发布插件，npm / GitHub 链接 + 一句话说明），互相引流。

## [1.0.4] - 2026-08-21

- 知识库同步至上游 master `b150a551`（2026-08-21，对应 dsh `0.1.1-rc.2`）：站点镜像 104 个页面内容更新
  （config-catalog、tool-catalog、capability-seams、persistence-catalog、cookbook、subsystems 若干页等）；
  补充文档 32 篇内容更新（module-graph、event-producer-consumer、i18n、postmortem、subsystems 扩展等）。
  页面结构与中英 84/84 分档不变，仅内容对齐新版本。
- 更新 `kb/meta/source.json` 的 commit 与抓取时间；重建检索索引与 INDEX.md。

## [1.0.3] - 2026-08-20

- 修复知识库路径硬编码：技能正文中的 `D:\dsh\plugins\dsh-plugin-dev-kb\kb\` 改为
  `{{KB_ROOT}}` 占位符，`lib/index.js` 挂载时按插件实际安装位置动态注入绝对路径，
  并声明 `resourceBase`（directory）让 skill 工具渲染相对资源引导——第三方用户
  从 npm 安装后技能同样能正确定位知识库（此前发布版会指向不存在的机器路径）。
- 修复 `kb/meta/topics.md` 断链：删除对不存在的 `site/reference/subsystems/README.md`
  的引用；顶部的知识库绝对路径一并改为相对表述。

## [1.0.2] - 2026-08-20

- 知识库刷新至上游 master `141eb6f`（2026-08-19）：站点镜像 32 个页面（16 页 × 中英）内容更新
  （tool-catalog、capability-seams、architecture、subsystems 若干页等）；补充文档由 50 篇增至
  52 篇（新增 `extra/subsystems/agent-team` 中英一对）；`tool-execution-pipeline` 等页面已在上
  游最新清单内。
- 更新方法改为调用 `scripts/project-doc-site.ts` 的 `projectDocs()`（上游已移除 `run-projector.ts`）。

## [1.0.1] - 2026-08-19

- 官方文档站点完整镜像（中英 168 页）+ 仓库补充文档（50 篇）+ 主题导航与检索。
- 发布 npm、GitHub topics、dsh-market 收录（issue #39/#43）。
