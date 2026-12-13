/**
 * kb-search — 知识库本地打分检索（零依赖，纯函数）。
 *
 * 为 dsh_kb_search 工具提供两段式能力：
 *   buildIndex(kbDir, lang, log)  扫描 kb/ 构建内存索引（每文件：相对路径、标题、行数组、
 *                           BM25 统计用的词项频次/字段长度；全索引：词项表、文档频率、平均长度）。
 *                           中文索引（默认）：site/ 下除 en/ 外全部 + extra/ 下 *.zh.md
 *                           + extra/ 下没有中文对照的英文原文（如 extra/i18n/terminology.md，
 *                           不并入就永远召不回）+ meta/topics.md；英文索引（lang=en）：
 *                           site/en/** + extra/ 下无 .zh 后缀的英文原文 + meta/topics.md
 *                           （按需惰性构建）。
 *   search(index, query, opts)  分词打分：英文/API 词按空白整词，CJK 连续段做二元切分
 *                           （怎么给插件加设置页 → 怎么/么给/…/设置/置页，整段作弱匹配），
 *                           词项经虚词表整词过滤。打分用 BM25（k1=1.2、b=0.75）+
 *                           字段加权（标题 4 / 路径 2.5 / 正文 1），IDF 与平均长度按
 *                           当前语言索引实测；另有「中英术语对照表（lib/kb-glossary.js）的
 *                           双向跨语言扩展」（正文 0.35、名字 0.9 低权重）、「升级指南版本
 *                           感知加权」与「API 标识符类查询的文档类别权重」（1.9.0，见
 *                           classifyQuery）三个有基准支撑的小先验。返回 top N 文件，每文件附
 *                           命中行号与上下文片段（每文件最多 maxSnippets 处）。
 *
 * 设计约束：
 *   - 只读 kb/，绝不写任何文件；索引在内存，宿主重启重建（中文索引五百余个文件实测约 0.4s）。
 *   - 原文出处（1.9.0）：buildIndex 期建好 site→文档站 / extra→GitHub blob 的 URL 映射
 *     （kb/INDEX.md 权威对照 + kb/meta/source.json 的 commit/siteBase），检索与阅读零额外读盘。
 *   - 大文件不整读返回：只回片段 + 行号，模型再按行号 read 局部。
 *   - 输出总量截断保护（renderChars），超出提示用文件工具局部读。
 *   - 失败安全：任何文件读不了就跳过并计数警告，绝不让索引构建抛错崩掉宿主。
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
// 版本比较复用宿主版本探测模块（同一套预发布序规则，不另写一份）
import { compareVersions } from './kb-version.js'
// 跨语言检索：中英术语对照表（查询期低权重双向扩展，见 buildQueryTerms）
import { expandGlossary, expandGlossaryPhrase } from './kb-glossary.js'

/** 单文件大小上限（1.5MB）：超过则跳过正文索引，只保留标题/路径（防止异常大文件拖慢启动）。 */
const MAX_FILE_BYTES = 1_500_000

// ---------------------------------------------------------------------------
// 原文出处映射（1.9.0）：site/ 文档 → 线上文档站 URL；extra/ 文档 → GitHub blob URL
// ---------------------------------------------------------------------------
// 映射在 buildIndex 阶段一次性建好（kb/INDEX.md 是权威 URL↔文件对照，含别名路由），
// 单次检索/阅读不再读盘。INDEX.md 或 source.json 缺失/损坏时按下述规则退化，
// 绝不抛错（最差只是没有 url，或 extra 链接回退 master 分支并在输出里标注）。

/** 线上文档站基址兜底（source.json 缺 siteBase 时用；与 scripts/rebuild-index.mjs 的 BASE 一致）。 */
const DEFAULT_SITE_BASE = 'https://deepseek-harness.github.io/deepseek-harness'
/** GitHub 仓库兜底（source.json 缺 repository 时用）。 */
const DEFAULT_REPOSITORY = 'https://github.com/deepseek-ai/deepseek-harness'
/** source.json 缺 commit 时的分支兜底（此时 extra 链接为 blob/master/...，并在输出里标注）。 */
const DEFAULT_BRANCH = 'master'
/** 合法 URL（只收 http/https；顺带挡住 INDEX.md 里的相对链接与占位串）。 */
const HTTP_URL_RE = /^https?:\/\/[^\s)]+$/
/** 合法 git commit（7–40 位十六进制；40 位为完整 sha，短 sha 也放行）。 */
const GIT_COMMIT_RE = /^[0-9a-f]{7,40}$/i
/** INDEX.md 表格行：取 URL（[url](url) 的链接）与反引号里的本地 site/ 路径。 */
const INDEX_URL_RE = /\((https?:\/\/[^\s)]+)\)/
const INDEX_FILE_RE = /`(site\/[^`\s]+\.md)`/

/** 去尾部斜杠（避免拼出 `base//path`）。 */
function stripTrailingSlash(s) {
  return s.replace(/\/+$/, '')
}

/**
 * 读 source.json（站点基址 / 仓库 / commit）。缺失静默退化，损坏只警告不抛错。
 * @returns {{siteBase:string, repository:string, commit:string}}
 */
function loadSiteMeta(kbDir, warn) {
  const meta = { siteBase: DEFAULT_SITE_BASE, repository: DEFAULT_REPOSITORY, commit: '' }
  let raw
  try {
    raw = readFileSync(join(kbDir, 'meta', 'source.json'), 'utf8')
  } catch {
    return meta // 文件缺失/读不了：全部走兜底值，静默（精简 kb 属正常形态）
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch (err) {
    warn(`kb/meta/source.json 解析失败，extra 原文链接回退 ${DEFAULT_BRANCH}：${err?.message ?? err}`)
    return meta
  }
  if (!data || typeof data !== 'object') return meta
  if (typeof data.siteBase === 'string' && HTTP_URL_RE.test(data.siteBase.trim())) {
    meta.siteBase = stripTrailingSlash(data.siteBase.trim())
  }
  if (typeof data.repository === 'string' && HTTP_URL_RE.test(data.repository.trim())) {
    meta.repository = stripTrailingSlash(data.repository.trim()).replace(/\.git$/, '')
  }
  if (typeof data.commit === 'string' && GIT_COMMIT_RE.test(data.commit.trim())) {
    meta.commit = data.commit.trim()
  }
  return meta
}

/**
 * 解析 kb/INDEX.md 的「站点 URL ↔ 本地文件」对照（权威映射，含别名路由）。
 * 文件缺失/损坏返回空 Map，由路径规则回退推导。
 * @returns {Map<string, string>} site/ 相对路径 → 站点 URL
 */
function loadIndexUrlMap(kbDir, warn) {
  const map = new Map()
  let text
  try {
    text = readFileSync(join(kbDir, 'INDEX.md'), 'utf8')
  } catch {
    return map // 缺失：静默，按路径推导
  }
  try {
    for (const line of text.split(/\r?\n/)) {
      const file = INDEX_FILE_RE.exec(line)
      if (!file) continue
      const url = INDEX_URL_RE.exec(line)
      if (!url) continue
      const clean = stripTrailingSlash(url[1])
      if (!HTTP_URL_RE.test(clean)) continue
      if (!map.has(file[1])) map.set(file[1], clean)
    }
  } catch (err) {
    warn(`kb/INDEX.md 解析失败，站点 URL 按路径推导：${err?.message ?? err}`)
    map.clear()
  }
  return map
}

/**
 * 站点路径推导（INDEX.md 缺失/查不到时的回退）：
 *   site/index.md → 站点根；site/x/index.md → /x；site/x/y.md → /x/y。
 * 与 scripts/rebuild-index.mjs 的 routeToUrl 同规则，末尾不产生斜杠/双斜杠。
 * @param {string} siteBase 已去尾斜杠的站点基址
 * @param {string} siteRel site/ 之后的相对路径（如 'reference/subsystems/session.md'）
 */
export function siteRouteUrl(siteBase, siteRel) {
  let p = String(siteRel ?? '').replace(/\.md$/, '')
  if (p === 'index') p = ''
  else if (p.endsWith('/index')) p = p.slice(0, -'/index'.length)
  return p ? `${siteBase}/${p}` : siteBase
}

/**
 * 构建原文出处解析器（buildIndex 时一次性建好并挂在索引上，检索/阅读零额外读盘）。
 *   - site/**：优先 kb/INDEX.md 映射，查不到按路径推导；
 *   - extra/**：`<repository>/blob/<commit>/docs/<extra 后的相对路径>`，commit 缺失回退 master；
 *   - 其它（meta/topics.md 等）无线上出处，返回 undefined。
 * @param {string} kbDir 知识库根
 * @param {{warn:(...a:any[])=>void}} [log]
 */
export function buildUrlResolver(kbDir, log) {
  const warn = log?.warn ?? (() => {})
  const meta = loadSiteMeta(kbDir, warn)
  const indexMap = loadIndexUrlMap(kbDir, warn)
  const commitFallback = !meta.commit
  const gitBlobBase = `${meta.repository}/blob/${meta.commit || DEFAULT_BRANCH}/docs/`
  const urlOf = (rel) => {
    if (typeof rel !== 'string' || !rel) return undefined
    if (rel.startsWith('site/')) {
      return indexMap.get(rel) ?? siteRouteUrl(meta.siteBase, rel.slice('site/'.length))
    }
    if (rel.startsWith('extra/')) {
      const sub = rel.slice('extra/'.length)
      return sub ? gitBlobBase + sub : undefined
    }
    return undefined
  }
  return {
    urlOf,
    siteBase: meta.siteBase,
    /** 实际使用的 revision（commit 或 master），便于输出里标注。 */
    revision: meta.commit || DEFAULT_BRANCH,
    commitFallback,
    indexRows: indexMap.size,
  }
}

/**
 * 取某个知识库相对路径的原文出处（read 工具用；不存在则 undefined，绝不抛错）。
 * @param {object} index buildIndex 产物
 * @param {string} rel 知识库相对路径
 */
export function urlForRel(index, rel) {
  try {
    return index?.urls?.urlOf?.(rel)
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// BM25 相关度排序参数（1.9.0 起取代「命中行数平方累加 + 固定加分」）
// ---------------------------------------------------------------------------

/** BM25 词频饱和度（k1）：越大越奖励重复出现。 */
const BM25_K1 = 1.2
/** BM25 长度归一化强度（b）：1 = 完全按文档长度归一化，0 = 不看长度。 */
const BM25_B = 0.75
/**
 * 字段权重：标题 > 路径 > 正文。含义是「该字段命中一次最多贡献多少 idf」，
 * 具体数值由 scripts/kb-eval.mjs 基准集调出，不再用无依据的固定加分。
 */
const FIELD_WEIGHT = { title: 4, path: 2.5, body: 1 }
/** 复合标识符（ctx.tools.register）拆出的子词权重：整词命中优先，子词只作补充召回。 */
const QUERY_PART_WEIGHT = 0.5
/**
 * 带分隔符标识符的「整串命中」加权（1.9.0）：a.b.c 型查询的整串命中必须压过拆开的子词。
 * 原因是子词会撞上路径字段（site/reference/subsystems/tools.md 的 tools 走 2.5 倍路径权重），
 * 0.5 的子词权重乘下来能顶到 1.25，反而盖过正文里一次整串命中（1.0），拆词噪声就主导了排序。
 * 整串命中乘 1.6 后严格高于「子词 × 路径权重」，且只有真含该标识符的文件受益。
 */
const IDENTIFIER_EXACT_BOOST = 1.6
/**
 * 跨语言扩展词权重（P1-7）：知识库是「中文主文档 + 英文原文/英文镜像」双语结构，索引按语言
 * 分开建；纯字面 BM25 下中文问法（「服务怎么注入」）拿不到英文标题/路径（service.md）的证据，
 * 英文自然语言问法也碰不到中文正文。处理办法：查询词项经 lib/kb-glossary.js 的中英对照表
 * 做**低权重双向扩展**（中文 → 对应英文整词；英文自然语言 → 对应中文词）。
 *
 * 为什么必须压低而不是与原词同权：扩展词覆盖面天然更宽（「插件」→ plugin 会命中大量
 * 路径/标题），同权会把真正的原词命中稀释掉。两个系数分开（见 scoreFile），且都 < 1：
 *   - 正文 0.35：一条扩展词在正文里命中的证据量只有原词的三分之一，只够把「语义正确但
 *     换了语言用词」的文档从后排提到前排；
 *   - 标题/路径 0.9：标题与路径是概念在该语言里的「名字」，中文问「设置页」命中 settings.md
 *     的路径属精确概念命中，名字证据几乎不打折（压到 0.7 以下实测会把只复述英文词的长篇
 *     升级说明顶到 settings.md 前面：「设置页」首位由 1 掉到 5，基准回归）。
 */
const EXPANDED_TERM_WEIGHT = 0.35
const EXPANDED_NAME_WEIGHT = 0.9
/** 单次查询最多引入多少扩展词项 id（防止长句 × 多义词把 qterms 撑爆、拖慢打分）。 */
const MAX_EXPANDED_TERMS = 24
/**
 * 文档类型先验：extra/upgrade-guide 是逐版本迁移说明（changelog 性质），
 * 通用「怎么做」查询里不应压过 site/ 主文档；查询本身在问升级时不吃这个折扣。
 */
const UPGRADE_GUIDE_PENALTY = 0.6
const UPGRADE_QUERY_RE = /升级|upgrade|迁移|migrat|版本|rc\.\d|alpha|beta|breaking/i

// ---------------------------------------------------------------------------
// 升级指南的版本感知加权（1.9.0）：把「目录版本 ↔ 宿主版本」关系乘进 BM25 得分
// ---------------------------------------------------------------------------
// 目录语义（见 lib/kb-version.js）：extra/upgrade-guide/vX 收录的是「X 之后引入」的变更。
// 知识库快照同步自上游 master，可能领先宿主（如快照已含 v0.3.0-alpha.1 指南、宿主仍是 0.2.2-rc.5），
// 所以「比宿主新」的指南对当前宿主只是预告，与宿主相关（≤ 宿主、尤其是精确相等）的指南
// 才是正在生效的迁移说明；查询自己点名了版本时，被点名的目录才是主目标。
// 系数由 scripts/kb-eval.mjs 的版本感知基准调出，乘在 BM25 得分上。
const UPGRADE_GUIDE_PREFIX = 'extra/upgrade-guide/'
/** 合法版本串（可带 v 前缀与预发布段）：0.2.2-rc.5 / v0.3.0-alpha.1。 */
const VERSION_TEXT_RE = /^v?(\d+\.\d+\.\d+(?:-[a-z]+\.?\d+)?)$/i
/** query 里被点名的第一个版本号（前面不能紧跟字母数字，避免把 abc1.2.3 当版本）。 */
const QUERY_VERSION_RE = /(?:^|[^0-9a-z])(v?\d+\.\d+\.\d+(?:-[a-z]+\.?\d+)?)/i
/** 指南文档的得分系数。 */
const GUIDE_WEIGHT = {
  /** 非升级类查询：指南统一低权重（changelog 压不过「怎么做」主文档）。 */
  plain: UPGRADE_GUIDE_PENALTY,
  /** 升级类查询但宿主版本未知：退回旧行为（不罚不奖）。 */
  unversioned: 1,
  /** 查询点名了这个版本（含其预发布目录）：它就是主目标。 */
  queryVersion: 2.2,
  /** 目录版本 = 宿主版本：正在生效的迁移说明。 */
  hostEqual: 2,
  /** 目录版本 < 宿主版本（主次版本相同）：宿主已走完的相邻版本。 */
  hostOlder: 1.6,
  /** 目录版本远旧于宿主（主次版本都不同）：只略有参考价值。 */
  hostOlderFar: 1.3,
  /** 目录版本 > 宿主版本：知识库领先宿主，给低但非零权重（不能完全藏掉）。 */
  hostNewer: 0.8,
}

/** 规范版本串（去 v 前缀、小写）；不合法返回 null。 */
function normVersion(text) {
  const m = VERSION_TEXT_RE.exec(String(text ?? '').trim())
  return m ? m[1].toLowerCase() : null
}

/** 指南文档所属目录的版本串（extra/upgrade-guide/v0.2.2-rc.5/x/guide.zh.md → 0.2.2-rc.5）；非指南返回 null。 */
function guideDirVersion(rel) {
  if (typeof rel !== 'string' || !rel.startsWith(UPGRADE_GUIDE_PREFIX)) return null
  return normVersion(rel.slice(UPGRADE_GUIDE_PREFIX.length).split('/')[0])
}

/**
 * 造「指南文档路径 → 得分系数」的函数（非指南路径恒为 1）。
 * 宿主版本缺失/不合法或非升级类查询时不抛错、按旧逻辑给系数。
 * @param {string} query 原始查询
 * @param {string} [hostVersion] 宿主 dsh 版本（探测失败时由调用方传 null/undefined）
 * @returns {(rel:string)=>number}
 */
function guideWeighter(query, hostVersion) {
  const upgradeQuery = UPGRADE_QUERY_RE.test(query)
  const host = upgradeQuery ? normVersion(hostVersion) : null
  const named = upgradeQuery ? QUERY_VERSION_RE.exec(query) : null
  const queryVersion = named ? normVersion(named[1]) : null
  const hostParts = host ? host.split('-')[0].split('.').map(Number) : []
  const cache = new Map() // 目录版本 → 系数（同目录的指南共用，避免逐文件重复比较）
  const weightOfVersion = (version) => {
    // 非升级类查询：指南统一低权重；升级类查询但宿主未知：退回旧行为（不罚不奖）
    if (!upgradeQuery) return GUIDE_WEIGHT.plain
    if (!host) return GUIDE_WEIGHT.unversioned
    if (queryVersion) {
      // 点名正式版（0.3.0）时该版本的预发布目录（v0.3.0-alpha.1）也算主目标；
      // 点名预发布（0.2.2-rc.5）时只认同一串（其它 rc/alpha 是别的快照）。
      const exact = compareVersions(version, queryVersion) === 0
      const sameCore = !queryVersion.includes('-') &&
        compareVersions(version.split('-')[0], queryVersion) === 0
      if (exact || sameCore) return GUIDE_WEIGHT.queryVersion
    }
    const cmp = compareVersions(version, host)
    if (cmp === 0) return GUIDE_WEIGHT.hostEqual
    if (cmp < 0) {
      const dirParts = version.split('-')[0].split('.').map(Number)
      const far = dirParts[0] !== hostParts[0] || dirParts[1] !== hostParts[1]
      return far ? GUIDE_WEIGHT.hostOlderFar : GUIDE_WEIGHT.hostOlder
    }
    return GUIDE_WEIGHT.hostNewer
  }
  return (rel) => {
    const version = guideDirVersion(rel)
    if (!version) return 1 // 非升级指南文档：不加权
    let weight = cache.get(version)
    if (weight === undefined) {
      weight = weightOfVersion(version)
      cache.set(version, weight)
    }
    return weight
  }
}
/** 命中行上限（每文件返回的 hitLines 条数）与扫描时的行缓冲上限。 */
const MAX_HIT_LINES = 12
const MAX_HIT_LINE_SCAN = 50

// ---------------------------------------------------------------------------
// 查询分词（CJK 二元切分：修「中文自然语言查询零命中」——中文用户不在字之间加空格）
// ---------------------------------------------------------------------------

/** CJK 字符区间（假名 + 谚文 + 汉字基本区/扩展A/兼容区），用于按书写系统切段。 */
const CJK_CLASS = '\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\uac00-\\ud7af'
/** 把 query 切成「纯 CJK 段 / 纯非 CJK 段」交替的片段。 */
const SEGMENT_RE = new RegExp(`[${CJK_CLASS}]+|[^${CJK_CLASS}]+`, 'g')
/** 单个字符是否 CJK（段首字符即可判定整段）。 */
const CJK_START_RE = new RegExp(`[${CJK_CLASS}]`)
/** 词项是否含字/数字（用来丢弃「？」「，」这类纯标点段，不影响 ctx.tools.register）。 */
const HAS_WORD_CHAR_RE = /[\p{L}\p{N}]/u

/** 词项总数上限：长句不至于把每个文件每行跑几十个正则（中文索引五百余个文件规模下实测仍在亚秒级）。 */
const MAX_TERMS = 32
/** 整个 CJK 段的权重：低于二元词（1）。文档词表只有二元词，故它不参与 BM25 打分，
 *  只用于命中行扫描与术语桥（定时任务 → schedule）这类整段匹配。 */
const CJK_SEGMENT_WEIGHT = 0.4

/**
 * 中文虚词/停用词（只按「整词完全相等」过滤 —— 「设置」「事件」「发布」这类实词
 * 绝不会被误删：中文没有空格，单字虚词只有整个词项恰好等于它时才命中）。
 */
const CJK_STOPWORDS = new Set([
  '的', '了', '吗', '呢', '吧', '啊', '呀', '么', '是', '在', '和', '与', '或', '就', '都', '也', '还', '又', '要',
  '怎么', '怎样', '如何', '什么', '为何', '哪些', '哪个', '多少', '请问', '我想', '帮我', '可以', '能否', '是否',
  '一个', '一下', '这个', '那个', '这些', '那些', '以及', '然后', '如果', '因为', '所以', '但是', '而且', '需要',
  '有没有', '怎样做', '怎么弄'
])

/** 词项转正则安全串（含 . * + ? 等元字符时按字面匹配）。 */
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ---------------------------------------------------------------------------
// 查询分类 + 文档类别权重（1.9.0）：修正「API 标识符类查询」被规范/复盘类文档挤占
// ---------------------------------------------------------------------------
// 实测问题（同一套 BM25 下）：
//   - 搜 ctx.tools.register：第一名是 extra/core-guidelines/prompt.zh.md（讲「怎么写提示词」，
//     只因正文大段贴了 ctx.tools.register 示例），tools 子系统参考只排第三；
//   - 搜 SessionEventMap：第一名是 36 行的 extra/subsystems/todo.zh.md（正文顺手提了一次），
//     1831 行的 session 子系统参考被 BM25 的长度归一化压下去。
// 这类「查 API 名字」的查询要的是「定义/签名在哪」的参考文档，不是「怎么写代码」的规范、
// 复盘或本地化规则；而后者恰恰最爱大段复述 API 名当示例，纯字面 BM25 会被带偏。
// 处理办法：只对标识符类查询乘一张按文档类别表的系数；中文自然语言查询走原打分，行为不变。

/** 含中文即按自然语言查询处理（中文分词、术语桥、版本加权原样保留）。 */
const HAS_CJK_RE = new RegExp(`[${CJK_CLASS}]`)
/**
 * 带分隔符标识符的判定：整个 token 必须是 a.b.c / settings_scope 形态（字母开头、整串匹配），
 * 这样版本号（0.2.2-rc.5、v1.2.3）与纯数字点号不会被误判成 API 名。
 */
const SEPARATED_IDENTIFIER_RE = /^[A-Za-z][A-Za-z0-9]*(?:[._][A-Za-z0-9]+)+$/
/** 纯字母数字单词（单个英文标识符 / 驼峰判定用）。 */
const PLAIN_WORD_RE = /^[A-Za-z][A-Za-z0-9]*$/

/**
 * 查询分类：
 *   - 'identifier'：API 标识符类查询 —— 含点号/下划线标识符（ctx.tools.register、settings_scope）、
 *     驼峰/帕斯卡单词（SettingsForms、SessionEventMap、AgentCancelCause）、或单个英文单词（settings、tool）；
 *   - 'natural'：其余（含任何中文；带小数点的版本号查询如「0.2.2-rc.5 升级」也算自然语言，
 *     以便版本感知的升级指南加权照常生效）。
 * 纯函数、无副作用；导出便于冒烟单测。
 * @param {string} query
 * @returns {'identifier'|'natural'}
 */
export function classifyQuery(query) {
  const raw = String(query ?? '').trim()
  if (!raw) return 'natural'
  if (HAS_CJK_RE.test(raw)) return 'natural' // 中文查询：保持原行为
  if (QUERY_VERSION_RE.test(raw)) return 'natural' // 版本号里的点是小数点，不是 API 名
  const tokens = raw.split(/\s+/).filter(Boolean)
  if (tokens.some((t) => SEPARATED_IDENTIFIER_RE.test(t))) return 'identifier'
  // 驼峰/帕斯卡：同一 token 里同时有大小写字母（SessionEventMap）
  if (tokens.some((t) => PLAIN_WORD_RE.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t))) return 'identifier'
  // 单个英文标识符（settings / tool）；连字符 slug（persistence-changes）不算——它是文档名问法
  if (tokens.length === 1 && PLAIN_WORD_RE.test(tokens[0])) return 'identifier'
  return 'natural'
}

/**
 * API 参考类文档（标识符查询的主目标；英文镜像 site/en/reference/… 同样适用）：
 *   - site/reference/subsystems/**  宿主子系统参考（会话、工具、设置……）
 *   - site/reference/cordis-api/**  cordis 框架 API
 *   - site/reference/<目录页>.md    工具/配置/网关/缝合点/持久化/生命周期等目录与签名页
 */
const API_REFERENCE_RE = new RegExp(
  '^site/(?:en/)?reference/(?:subsystems|cordis-api)/' +
  '|^site/(?:en/)?reference/(?:tool-catalog|config-catalog|api-gateway|capability-seams|persistence-catalog' +
  '|experimental-persistence-catalog|agent-lifecycle|tool-execution-pipeline|cordis-primer)\\.md$'
)
/** 参考区实践手册（cookbook，如 adding-a-tool）：也是「照着 API 做」，略高于普通正文。 */
const REFERENCE_COOKBOOK_RE = /^site\/(?:en\/)?reference\/cookbook\//
/**
 * 低信号文档类别：规范/准则、事故复盘、防坑清单、本地化规则。它们靠「大段复述 API 名」
 * 举例，查某个 API 名时会把排名带偏；这里只降权、不排除（仍可能是好上下文）。
 * 表按前缀匹配，顺序即优先级；未列出的目录权重 1（含 extra/subsystems 等补充参考）。
 */
const LOW_SIGNAL_DOCS = [
  ['extra/core-guidelines/', 0.5],
  ['extra/postmortem/', 0.5],
  ['extra/defensive-patterns/', 0.6],
  ['extra/i18n/', 0.6],
]
/** 标识符查询的类别系数（与升级指南系数相乘，互不覆盖）。 */
const IDENTIFIER_CATEGORY_WEIGHT = { apiReference: 1.4, cookbook: 1.15 }

/** 文档类别系数（只给标识符查询用；未列出的类别返回 1，即不改动）。 */
function docCategoryWeight(rel) {
  if (API_REFERENCE_RE.test(rel)) return IDENTIFIER_CATEGORY_WEIGHT.apiReference
  if (REFERENCE_COOKBOOK_RE.test(rel)) return IDENTIFIER_CATEGORY_WEIGHT.cookbook
  for (const [prefix, weight] of LOW_SIGNAL_DOCS) {
    if (rel.startsWith(prefix)) return weight
  }
  return 1
}

/**
 * query 分词（零依赖，无第三方分词库）：
 *   - 按 CJK / 非 CJK 分段；非 CJK 段仍按空白切词 —— 英文词与 API 名（ctx.tools.register）
 *     保持整词，纯标点段（全角问号等）丢弃；
 *   - CJK 连续段做二元切分：怎么给插件加设置页 → 怎么/么给/给插/插件/件加/加设/设置/置页；
 *     单字段落保留单字；整段另作弱匹配词（权重 0.4，用于命中行扫描与术语桥整段键）；
 *   - 词项与虚词表「整词相等」才丢弃；若因此清空则退回未过滤列表（不会误报 0 命中）；
 *   - 词项数上限 MAX_TERMS（超长句按出现顺序截断）。
 * @param {string} query
 * @returns {Array<{text:string, weight:number}>} text 未转义，调用方按需 escapeRe
 */
export function tokenize(query) {
  const q = String(query ?? '').toLowerCase()
  const terms = []
  const seen = new Set()
  const push = (text, weight) => {
    if (!text || seen.has(text)) return
    seen.add(text)
    terms.push({ text, weight })
  }
  for (const seg of q.match(SEGMENT_RE) ?? []) {
    if (CJK_START_RE.test(seg)) {
      // 间隔符/代理对安全：按码点切
      const chars = Array.from(seg)
      if (chars.length === 1) {
        push(chars[0], 1)
      } else {
        for (let i = 0; i + 1 < chars.length; i++) push(chars[i] + chars[i + 1], 1)
        // 整段只作弱匹配（2 字段时与二元词同形，已去重）
        if (chars.length >= 3) push(seg, CJK_SEGMENT_WEIGHT)
      }
    } else {
      for (const t of seg.split(/\s+/)) {
        if (!HAS_WORD_CHAR_RE.test(t)) continue
        push(t, 1)
      }
    }
  }
  const kept = terms.filter((t) => !CJK_STOPWORDS.has(t.text))
  return (kept.length ? kept : terms).slice(0, MAX_TERMS)
}

// ---------------------------------------------------------------------------
// 文档侧词项统计（索引构建时一次做完；查询期只做 BM25 加权，不再逐行跑正则打分）
// ---------------------------------------------------------------------------

/** 文档词项扫描：CJK 连续段 + 英文/API 段。 */
const DOC_TOKEN_RE = new RegExp(`[${CJK_CLASS}]+|[A-Za-z0-9_.\\-]+`, 'g')
/** 标识符分隔符（ctx.tools.register / dsh-plugin-dev-kb）。 */
const IDENT_SEPARATOR_RE = /[._\-/\\]+/
/** 标识符首尾的 ._- 去掉（句子末尾的 "settings." 不应变成 "settings." 词项）。 */
const IDENT_TRIM_RE = /^[._\-]+|[._\-]+$/g

/** 累加一次词项出现。 */
function addTerm(counts, text) {
  if (!text) return
  counts.set(text, (counts.get(text) ?? 0) + 1)
}

/**
 * 统计一段文本的词项频次（与 query tokenize 同口径）：
 *   - CJK 连续段：二元切分（单字段落保留单字），与 tokenize 一致；
 *   - 英文/API 段：整词（小写）+ camelCase（SettingsForms → settings/forms）与
 *     ._-/ 分隔（ctx.tools.register → ctx/tools/register）拆出的子词（长度 ≥ 2），
 *     这样 "settings" 也能命中正文里的 SettingsForms、"tools" 也能命中 ctx.tools.register。
 * @param {string} text
 * @param {Map<string, number>} counts 词项 → 频次
 * @returns {number} 词项总数（文档长度，BM25 长度归一化用）
 */
function countTerms(text, counts) {
  let total = 0
  DOC_TOKEN_RE.lastIndex = 0
  let m
  while ((m = DOC_TOKEN_RE.exec(text)) !== null) {
    let seg = m[0]
    if (CJK_START_RE.test(seg)) {
      if (seg.length === 1) {
        addTerm(counts, seg)
        total++
        continue
      }
      // 二元切分：只保留相邻两字，长度 L 的段产生 L-1 个词项
      let prev = ''
      for (const ch of seg) {
        if (prev) {
          addTerm(counts, prev + ch)
          total++
        }
        prev = ch
      }
      continue
    }
    seg = seg.replace(IDENT_TRIM_RE, '')
    if (!seg) continue
    const lower = seg.toLowerCase()
    addTerm(counts, lower)
    total++
    for (const rawChunk of seg.split(IDENT_SEPARATOR_RE)) {
      if (!rawChunk) continue
      for (const part of rawChunk.split(/(?=[A-Z])/)) {
        const sub = part.toLowerCase()
        if (sub.length >= 2 && sub !== lower) {
          addTerm(counts, sub)
          total++
        }
      }
    }
  }
  return total
}

/** 路径字段词项：按非字母数字切（site/reference/subsystems/settings.md → site/reference/... 5 词）。 */
function countPathTerms(rel, counts) {
  let total = 0
  for (const part of rel.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!part) continue
    addTerm(counts, part)
    total++
  }
  return total
}

/** 把「词项 → 频次」压成按词项 id 升序的紧凑数组（检索期二分查找，内存比嵌套 Map 小得多）。 */
function packField(counts) {
  const ids = Uint32Array.from(counts.keys())
  ids.sort()
  const tf = new Uint16Array(ids.length)
  for (let i = 0; i < ids.length; i++) tf[i] = counts.get(ids[i])
  return { ids, tf }
}

/** 在升序词项 id 数组里取 tf（不存在返回 0）。 */
function tfOf(ids, tf, id) {
  let lo = 0
  let hi = ids.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    const v = ids[mid]
    if (v === id) return tf[mid]
    if (v < id) lo = mid + 1
    else hi = mid - 1
  }
  return 0
}

/** 单个字段的 BM25 词频项（k1 饱和 + b 长度归一化），tf > 0。 */
function bm25Tf(tf, len, avgLen) {
  const ratio = avgLen > 0 ? len / avgLen : 1
  const norm = BM25_K1 * (1 - BM25_B + BM25_B * ratio)
  return (tf * (BM25_K1 + 1)) / (tf + norm)
}

/** 递归收集目录下全部 .md 文件（相对路径，正斜杠）。 */
function listMarkdownFiles(dir, base) {
  const out = []
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      out.push(...listMarkdownFiles(full, base))
    } else if (e.isFile() && e.name.endsWith('.md')) {
      out.push(relative(base, full).split(sep).join('/'))
    }
  }
  return out
}

/**
 * 判断相对路径是否纳入指定语言的索引。
 * 中文索引额外收「`extra/` 下没有中文对照的英文原文」（快照里如 extra/i18n/terminology.md
 * 只有英文件名、正文却是中文术语表）：这类文档不并入中文索引的话，中文查询永远召不回它们
 * ——跨语言扩展词再准也没有可打分的目标（P1-7 实测的三个漏召回都属这一类）。
 * @param {string} rel 知识库相对路径
 * @param {'zh'|'en'} lang
 * @param {Set<string>} [relSet] 全部 md 相对路径（判断有无中文对照用；缺省时退回旧规则）
 */
function includeForLang(rel, lang, relSet) {
  if (lang === 'en') {
    // 英文：site/en/** 或 extra 下无 .zh.md 对应的英文原文；topics 导航保留（中文但导航有效）
    if (rel.startsWith('site/en/')) return true
    if (rel.startsWith('extra/')) return !isZhPair(rel)
    if (rel === 'meta/topics.md') return true
    return false
  }
  // 中文：site/ 下除 en/ 外全部；extra/ 下 *.zh.md + 无中文对照的英文原文；meta/topics.md
  if (rel.startsWith('site/en/')) return false
  if (rel.startsWith('site/')) return true
  if (rel.startsWith('extra/')) {
    if (rel.endsWith('.zh.md')) return true
    // 无中文对照（relSet 缺省时视为有对照，保持旧行为）：把英文原文并入中文索引
    return relSet ? !relSet.has(`${rel.slice(0, -'.md'.length)}.zh.md`) : false
  }
  if (rel === 'meta/topics.md') return true
  return false
}

/** rel 是否为 extra 下成对的中文版（*.zh.md）——中文索引收 .zh.md，英文索引收无后缀原文。 */
function isZhPair(rel) {
  return rel.endsWith('.zh.md')
}

/** 读文件并切行；读失败返回 null。 */
function readLines(absPath) {
  try {
    const st = statSync(absPath)
    if (st.size > MAX_FILE_BYTES) return null
    return readFileSync(absPath, 'utf8').split(/\r?\n/)
  } catch {
    return null
  }
}

/** 取文件首个 ATX 标题作为 title。 */
function firstHeading(lines) {
  for (const line of lines) {
    const m = /^#{1,6}\s+(.+)$/.exec(line)
    if (m) return m[1].trim()
  }
  return ''
}

/**
 * 构建索引（含 BM25 统计：词项表、文档频率、各字段长度与平均长度）。
 * @param {string} kbDir 知识库根（插件内 kb/ 绝对路径）
 * @param {'zh'|'en'} [lang] 中文索引（默认）：site/ 非 en + extra/*.zh.md + extra 无中文对照的
 *                           英文原文 + topics；英文索引：site/en/** + extra/ 无 .zh 后缀原文。
 * @param {{warn:(...a:any[])=>void}} [log]
 * @returns {{ kbDir: string, lang: string, files: Array<object>,
 *             vocab: Map<string, number>, idf: Float64Array,
 *             avgLen: {title:number, path:number, body:number},
 *             urls: object, urlNote: (string|undefined) }}
 */
export function buildIndex(kbDir, lang = 'zh', log) {
  const warn = log?.warn ?? (() => {})
  // 原文出处映射：索引构建期建好（INDEX.md + source.json 各读一次），检索/阅读零额外读盘
  const urls = buildUrlResolver(kbDir, log)
  const files = []
  const vocab = new Map() // 词项 → 词项 id（全语言索引共用一份）
  const docFreq = [] // 词项 id → 出现该词项的文件数（IDF 用）
  const newTermId = (term) => {
    let id = vocab.get(term)
    if (id === undefined) {
      id = docFreq.length
      vocab.set(term, id)
      docFreq.push(0)
    }
    return id
  }
  let sumTitleLen = 0
  let sumPathLen = 0
  let sumBodyLen = 0
  const rels = listMarkdownFiles(kbDir, kbDir)
  // 有中文对照判定（extra 下英文原文是否并入中文索引）一次建好，逐文件 O(1) 查询
  const relSet = new Set(rels)
  for (const rel of rels) {
    if (!includeForLang(rel, lang, relSet)) continue
    const lines = readLines(join(kbDir, ...rel.split('/')))
    if (!lines) {
      warn(`索引跳过（读取失败或过大）：${rel}`)
      continue
    }
    const title = firstHeading(lines)
    const bodyCounts = new Map()
    const titleCounts = new Map()
    const pathCounts = new Map()
    const bodyLen = countTerms(lines.join('\n'), bodyCounts)
    const titleLen = countTerms(title, titleCounts)
    const pathLen = countPathTerms(rel, pathCounts)
    // 词项字符串在统计阶段是 key，这里统一换成 id，再压成紧凑数组
    const toIds = (counts) => {
      const byId = new Map()
      for (const [term, tf] of counts) byId.set(newTermId(term), tf)
      return byId
    }
    const bodyById = toIds(bodyCounts)
    const titleById = toIds(titleCounts)
    const pathById = toIds(pathCounts)
    // 文档频率：同一文件里同一词项只计一次（跨字段去重）
    for (const id of bodyById.keys()) docFreq[id]++
    for (const id of titleById.keys()) if (!bodyById.has(id)) docFreq[id]++
    for (const id of pathById.keys()) if (!bodyById.has(id) && !titleById.has(id)) docFreq[id]++
    const body = packField(bodyById)
    const titleField = packField(titleById)
    const pathField = packField(pathById)
    sumTitleLen += titleLen
    sumPathLen += pathLen
    sumBodyLen += bodyLen
    files.push({
      rel,
      abs: join(kbDir, ...rel.split('/')),
      url: urls.urlOf(rel),
      title,
      lines,
      bodyIds: body.ids,
      bodyTf: body.tf,
      titleIds: titleField.ids,
      titleTf: titleField.tf,
      pathIds: pathField.ids,
      pathTf: pathField.tf,
      titleLen,
      pathLen,
      bodyLen,
    })
  }
  const n = files.length
  // IDF：Lucene 形态 log(1 + (N - df + 0.5) / (df + 0.5))，恒为正，不会出现负 idf
  const idf = new Float64Array(vocab.size)
  for (let id = 0; id < idf.length; id++) {
    const df = docFreq[id] ?? 0
    idf[id] = Math.log(1 + (n - df + 0.5) / (df + 0.5))
  }
  // topics.md 永远排最前候选位（搜索无结果时兜底展示）
  files.sort((a, b) => (a.rel === 'meta/topics.md' ? -1 : b.rel === 'meta/topics.md' ? 1 : a.rel < b.rel ? -1 : 1))
  return {
    kbDir,
    lang,
    files,
    vocab,
    idf,
    urls,
    // source.json 缺 commit 时 extra 链接按 master 给出，输出里显式标注（不静默）
    urlNote: urls.commitFallback ? `extra 原文链接按 ${DEFAULT_BRANCH} 分支给出（kb/meta/source.json 缺 commit）` : undefined,
    avgLen: {
      title: n ? sumTitleLen / n : 0,
      path: n ? sumPathLen / n : 0,
      body: n ? sumBodyLen / n : 0,
    },
  }
}

/**
 * 查询词项 → 索引词项 id，含复合标识符补充召回与跨语言扩展：
 *   - tokenize 的词项按原权重计入（整词命中优先），带分隔符的标识符（a.b.c）整串再乘
 *     IDENTIFIER_EXACT_BOOST——保证「完整串命中」高于「拆开的子词」；
 *   - 非 CJK 词项再按 ._-/ 拆出子词（ctx.tools.register → ctx/tools/register），
 *     权重 ×QUERY_PART_WEIGHT，只用于补充召回，不改变「查 API 全名」的第一名；
 *   - 跨语言扩展（P1-7）：每个词项经 kb-glossary 查中英对照，追加反语言词（设置 → settings、
 *     plugin → 插件）；整句里出现的多字中文条目（子代理/系统提示词/工具注册）按子串匹配
 *     补英文词——分词只产出二元词，3 字以上的条目靠词项匹配不到。扩展项标记 expanded=true，
 *     由 scoreFile 按字段打折（正文 ×0.35，标题/路径不打折）；下列情况不加扩展，
 *     避免稀释原词排序：
 *       ① 查询是英文标识符类（classifyQuery=identifier，如 ctx.tools.register / SessionEventMap）；
 *       ② 扩展词本身已作为原查询词出现（否则同一 id 权重翻倍，反而压过原词）；
 *       ③ 该 id 已有原词命中，或已由别的词扩展过（一人一次）。
 *   - 不在当前语言索引词表里的词项（整段 CJK 弱匹配词、标记语等）直接跳过，贡献 0。
 * @param {Array<{text:string, weight:number}>} terms tokenize 产物
 * @param {Map<string, number>} vocab 词项 → id
 * @param {{expand?: boolean, raw?: string}} [opts] expand=false 时不做跨语言扩展（标识符查询）；
 *   raw = 原始查询（多字中文条目的子串匹配用）
 * @returns {Array<{id:number, weight:number, expanded:boolean}>}
 */
function buildQueryTerms(terms, vocab, opts = {}) {
  const expand = opts.expand !== false
  const raw = String(opts.raw ?? '')
  const merged = new Map() // id → { weight, expanded }
  const add = (text, weight, expanded = false) => {
    const id = vocab.get(text)
    if (id === undefined) return false
    const prev = merged.get(id)
    if (!prev) {
      merged.set(id, { weight, expanded })
      return true
    }
    // 原词已在时绝不叠加扩展词：同一 id 权重相加会把扩展词抬到原词之上
    if (prev.expanded || expanded) return false
    prev.weight += weight
    return true
  }
  // 原查询词（含拆出的子词）：用于「扩展词已出现在原查询里就不再加」的判定
  const originalTexts = new Set()
  for (const { text, weight } of terms) {
    const known = vocab.has(text)
    // 整串标识符命中加权（只有词表里真有这个词才加，否则加了也没用）
    const exact = known && SEPARATED_IDENTIFIER_RE.test(text) ? weight * IDENTIFIER_EXACT_BOOST : weight
    originalTexts.add(text)
    add(text, exact)
    // 子词只在整词确实存在于词表时才拆：否则 "zzzz-no-such-term-zzzz" 会被
    // 拆成 no/such/term 误报命中，「无命中」提示永远出不来。
    if (!known || CJK_START_RE.test(text)) continue
    for (const part of text.split(IDENT_SEPARATOR_RE)) {
      if (part.length >= 2 && part !== text) {
        originalTexts.add(part)
        add(part, weight * QUERY_PART_WEIGHT)
      }
    }
  }
  // 跨语言扩展：只在自然语言查询里做（标识符查询不做，API 名必须保持字面精确）
  if (expand) {
    let added = 0
    // 整句里的多字中文条目（子代理 / 系统提示词 / 工具注册…）：按子串命中补英文词
    if (raw) {
      for (const alt of expandGlossaryPhrase(raw)) {
        if (added >= MAX_EXPANDED_TERMS) break
        if (originalTexts.has(alt)) continue
        if (add(alt, 1, true)) added++
      }
    }
    for (const { text, weight } of terms) {
      if (added >= MAX_EXPANDED_TERMS) break
      for (const alt of expandGlossary(text)) {
        if (added >= MAX_EXPANDED_TERMS) break
        if (originalTexts.has(alt)) continue // ② 已是原查询词
        if (add(alt, weight, true)) added++ // ③ add 内部保证原词/已扩展 id 不重复
      }
    }
  }
  return [...merged].map(([id, { weight, expanded }]) => ({ id, weight, expanded }))
}

/** 命中行扫描用的正则（沿用「找含查询词的行」的办法，不让 BM25 逐行打分）。
 *  自然语言查询把跨语言扩展词也收进来，否则「仅英文文档」命中后片段是空的（正文没有中文词）。 */
function buildLineRes(terms, expand = true, raw = '') {
  const out = []
  const seen = new Set()
  const add = (text) => {
    if (!text || seen.has(text)) return
    seen.add(text)
    out.push(new RegExp(escapeRe(text), 'i'))
  }
  for (const { text } of terms) {
    add(text)
    if (!CJK_START_RE.test(text)) {
      for (const part of text.split(IDENT_SEPARATOR_RE)) if (part.length >= 2) add(part)
    }
    if (expand) for (const alt of expandGlossary(text)) add(alt)
  }
  if (expand && raw) for (const alt of expandGlossaryPhrase(raw)) add(alt)
  return out
}

/**
 * 单文件 BM25 得分：各字段分别做 k1 饱和 + b 长度归一化，再乘字段权重与词项 idf。
 *
 * 跨语言扩展词（expanded）的权重在这里区分字段（P1-7），两者都低于原词的 1.0：
 *   - 标题/路径按 EXPANDED_NAME_WEIGHT（0.9）：标题与路径就是这个概念在该语言里的「名字」，
 *     中文问「设置页」命中 settings.md 的路径属精确概念命中，名字证据几乎不打折；
 *     压到 0.7 以下实测会把语义正解压到只会复述英文词的长篇升级说明后面
 *     （「设置页」首位从 settings.md 掉到第 5，「怎么给插件加设置页」首位也丢）；
 *   - 正文按 EXPANDED_TERM_WEIGHT（0.35）：扩展词在正文里命中面天然更宽，
 *     打折才能保证「只靠扩展词命中」的文档追不上「原词命中」的文档。
 */
function scoreFile(f, qterms, idf, avgLen) {
  let score = 0
  for (const { id, weight, expanded } of qterms) {
    const termIdf = idf[id]
    if (!(termIdf > 0)) continue
    const tfTitle = tfOf(f.titleIds, f.titleTf, id)
    const tfPath = tfOf(f.pathIds, f.pathTf, id)
    const tfBody = tfOf(f.bodyIds, f.bodyTf, id)
    if (!tfTitle && !tfPath && !tfBody) continue
    const nameW = expanded ? EXPANDED_NAME_WEIGHT : 1
    const bodyW = expanded ? EXPANDED_TERM_WEIGHT : 1
    let fieldScore = 0
    if (tfTitle) fieldScore += nameW * FIELD_WEIGHT.title * bm25Tf(tfTitle, f.titleLen, avgLen.title)
    if (tfPath) fieldScore += nameW * FIELD_WEIGHT.path * bm25Tf(tfPath, f.pathLen, avgLen.path)
    if (tfBody) fieldScore += bodyW * FIELD_WEIGHT.body * bm25Tf(tfBody, f.bodyLen, avgLen.body)
    score += weight * termIdf * fieldScore
  }
  return score
}

/** API 类文件（scope='api' 时只搜这些）：签名/目录/缝合点文档。 */
const API_PATH_RE = /(tool-catalog|config-catalog|capability-seams|cordis-api\/|subsystems\/|api-gateway|agent-lifecycle|persistence-catalog)/

/**
 * 检索。
 * @param {{kbDir:string, files:Array, vocab:Map, idf:Float64Array, avgLen:object}} index buildIndex 产物
 * @param {string} query 关键词（空白分隔多词）；空或 'topics' 返回主题导航
 * @param {{scope?:'all'|'api', maxResults?:number, maxSnippets?:number, renderChars?:number,
 *          hostVersion?:string|null}} [opts]
 *   hostVersion：宿主 dsh 版本（如 '0.2.2-rc.5'），用于升级指南的版本感知加权；
 *   缺省/无法解析时退回「升级查询豁免、非升级降权」的旧逻辑，绝不抛错。
 * 查询分类（classifyQuery）为 'identifier' 时（API 名/驼峰词/单个英文词）额外乘文档类别系数：
 *   site/reference 参考区 ×1.4（cookbook ×1.15），extra/core-guidelines|postmortem ×0.5、
 *   extra/defensive-patterns|i18n ×0.6；自然语言查询系数恒 1，排序与旧版一致。
 * 结果带 queryKind 字段便于排查排序；命中/无命中/主题导航三种契约不变。
 */
export function search(index, query, opts = {}) {
  // 入参兜底：原始 JSON Schema 工具的入参不经宿主校验（知识库
  // site/reference/cookbook/adding-a-tool.md），非数字的 maxResults 若不拦，
  // slice(0, NaN) 会把命中清空并误报「无命中」。
  const requested = Number(opts.maxResults ?? 8)
  const maxResults = Math.min(Math.max(Number.isFinite(requested) ? requested : 8, 1), 20)
  const maxSnippets = opts.maxSnippets ?? 3
  const renderChars = opts.renderChars ?? 12000
  const scope = opts.scope === 'api' ? 'api' : 'all'

  const raw = String(query ?? '').trim()
  if (!raw || raw.toLowerCase() === 'topics') {
    return topicsDigest(index, renderChars)
  }

  const terms = tokenize(raw)
  if (!terms.length) return topicsDigest(index, renderChars)
  // 查询分类：identifier = API 标识符类（吃文档类别权重）；natural = 原打分
  const queryKind = classifyQuery(raw)
  // 跨语言扩展只给自然语言查询（标识符查询保持字面精确，API 名不被中英文近义词稀释）
  const qterms = buildQueryTerms(terms, index.vocab, { expand: queryKind !== 'identifier', raw })
  // 所有词项都不在词表里（全是虚词/生造词）→ 与旧行为一致地报无命中
  if (!qterms.length) {
    return {
      kind: 'empty',
      query: raw,
      scope,
      queryKind,
      hint: `无命中。建议：① 换更短的关键词（如 "tool" "config" "event"）；② query 传 "topics" 看主题导航；③ 用文件工具 grep 知识库目录。`,
      topicsPath: absOf(index, 'meta/topics.md'),
    }
  }

  const scored = []
  const guideWeightOf = guideWeighter(raw, opts.hostVersion)
  // 标识符类查询才吃文档类别权重（API 参考加分、规范/复盘降权）；中文自然语言查询系数恒 1
  const categoryWeightOf = queryKind === 'identifier' ? docCategoryWeight : null
  for (const f of index.files) {
    if (scope === 'api' && !API_PATH_RE.test(f.rel)) continue
    let score = scoreFile(f, qterms, index.idf, index.avgLen)
    if (!(score > 0)) continue
    const guideWeight = guideWeightOf(f.rel)
    if (guideWeight !== 1) score *= guideWeight
    if (categoryWeightOf) {
      const categoryWeight = categoryWeightOf(f.rel)
      if (categoryWeight !== 1) score *= categoryWeight
    }
    scored.push({ file: f, score })
  }

  scored.sort((a, b) => b.score - a.score || (a.file.rel < b.file.rel ? -1 : 1))

  const lineRes = buildLineRes(terms, queryKind !== 'identifier', raw)
  const files = []
  let used = 0
  for (const s of scored.slice(0, maxResults)) {
    const f = s.file
    // 命中行（只给最终返回的候选文件扫描，中文索引五百余个文件规模下比全量逐行跑正则便宜得多）
    const hitLineNums = []
    for (let i = 0; i < f.lines.length && hitLineNums.length < MAX_HIT_LINE_SCAN; i++) {
      const line = f.lines[i]
      for (let k = 0; k < lineRes.length; k++) {
        if (lineRes[k].test(line)) {
          hitLineNums.push(i + 1)
          break
        }
      }
    }
    const snippets = []
    // 挑前 maxSnippets 个命中行，每个给前后各 2 行上下文
    for (const ln of hitLineNums.slice(0, maxSnippets)) {
      const from = Math.max(1, ln - 2)
      const to = Math.min(f.lines.length, ln + 2)
      const text = f.lines.slice(from - 1, to).join('\n')
      snippets.push({ line: ln, from, text })
    }
    const entry = {
      path: f.rel,
      absPath: f.abs.replaceAll('\\', '/'),
      // 原文出处（site → 文档站 URL；extra → GitHub blob；meta 等无线上出处为 null）
      url: f.url ?? null,
      title: f.title,
      score: Math.round(s.score * 100) / 100,
      hitLines: hitLineNums.slice(0, MAX_HIT_LINES),
      snippets,
    }
    // 预算控制：超过 renderChars 就不再多塞文件
    const est = JSON.stringify(entry).length
    if (used + est > renderChars && files.length > 0) break
    used += est
    files.push(entry)
  }

  if (!files.length) {
    return {
      kind: 'empty',
      query: raw,
      scope,
      queryKind,
      hint: `无命中。建议：① 换更短的关键词（如 "tool" "config" "event"）；② query 传 "topics" 看主题导航；③ 用文件工具 grep 知识库目录。`,
      topicsPath: absOf(index, 'meta/topics.md'),
    }
  }

  return {
    kind: 'hits',
    query: raw,
    scope,
    // 查询分类（identifier = 只看 API 参考类文档加权；natural = 原打分），便于排查排序
    queryKind,
    truncatedFiles: scored.length > files.length ? scored.length - files.length : 0,
    files,
    // 仅当 extra 链接回退 master 时出现（source.json 缺 commit），无回退则不带该字段
    ...(index.urlNote ? { urlNote: index.urlNote } : {}),
    hint: '用 read 工具按 absPath + 行号局部读取原文；大文件禁止整读。',
  }
}

/** 主题导航摘要（query 空 / 'topics' / 无命中兜底）。 */
function topicsDigest(index, renderChars) {
  const f = index.files.find((x) => x.rel === 'meta/topics.md')
  if (!f) {
    return {
      kind: 'topics',
      hint: '知识库缺 meta/topics.md；请直接用文件工具 grep 知识库目录。',
      kbRoot: index.kbDir.replaceAll('\\', '/'),
    }
  }
  return {
    kind: 'topics',
    topicsPath: f.abs.replaceAll('\\', '/'),
    text: f.lines.join('\n').slice(0, renderChars),
    hint: '按主题里的文件清单直接 read 对应文档。',
  }
}

function absOf(index, rel) {
  const f = index.files.find((x) => x.rel === rel)
  return f ? f.abs.replaceAll('\\', '/') : `${index.kbDir.replaceAll('\\', '/')}/${rel}`
}
