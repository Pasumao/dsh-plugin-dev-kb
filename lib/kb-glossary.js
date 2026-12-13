/**
 * kb-glossary — 中英术语对照表（跨语言检索扩展，零依赖、纯数据 + 纯函数）。
 *
 * 用途：知识库是「中文主文档 + 英文原文/英文镜像」的双语结构，检索索引按语言分开建。
 * 纯字面 BM25 下，中文问法（「服务怎么注入」）无法把英文标题/路径（service.md）当证据，
 * 反向也一样（英文问法「browser automation」碰不到中文正文）。本表给出插件开发高频词的
 * 中英对照，由 lib/kb-search.js 在查询期做「低权重双向扩展」：
 *   - 中文查询 → 追加对应的英文整词（设置 → settings）；
 *   - 英文自然语言查询 → 追加对应的中文词（plugin → 插件）。
 * 扩展词只作补充召回，权重由 kb-search 统一压低（正文 ×0.35、标题/路径 ×0.9），永远低于原词；
 * 英文标识符类查询（ctx.tools.register / SessionEventMap）不做扩展，避免 API 名被稀释。
 *
 * 表规模刻意保持小而精：只收插件开发文档里反复出现、且中英两套文档用词稳定的领域词。
 * 每条 = [中文词, [英文词...]]；英文词只收小写单词形态（与文档词表口径一致，无短语）。
 * 反查（英文 → 中文）自动派生，无需重复维护。
 *
 * ⚠️ 英文侧优先写「作为文档名字真实出现的形态」，单复数别重复堆：一条中文词的英文证据会
 * 同时命中路径与正文，单复数都写等于把证据翻倍——实测 plugins 会把只复述英文词的长篇升级
 * 说明（…/settings-section-plugins-page/…）顶到 settings.md 前面，中文排序被稀释；event
 * 又会把 extra/persistence-changes/*-event.zh.md 这类流水账顶到 events.md 前面。
 * 所以「插件」只留 plugin、「事件」只留 events（文档名本身是复数），其余按文档名取舍。
 */

/**
 * 中英对照表（顺序无关，重复维护同一英文词会合并）。
 * 约定：英文侧只写「文档里真实出现的单词」——文档词表不 stemming，需要复数就单独写；
 * 中文侧长度不限（英文查中文时会自动按二元切分匹配）。
 */
export const GLOSSARY = [
  // ── 核心对象 ───────────────────────────────────────────────
  ['插件', ['plugin']],
  ['技能', ['skill', 'skills']],
  ['会话', ['session', 'sessions']],
  ['事件', ['events']],
  ['工具', ['tool', 'tools']],
  ['服务', ['service', 'services']],
  ['配置', ['config', 'configuration']],
  ['设置', ['settings']],
  ['提示词', ['prompt', 'prompts']],
  ['系统提示词', ['system', 'prompt']],
  ['上下文', ['context']],
  ['工作区', ['workspace']],
  ['子代理', ['subagent', 'subagents']],
  ['子进程', ['subprocess']],
  ['终端', ['terminal']],
  ['附件', ['attachment']],
  ['模型', ['model']],
  ['网关', ['gateway']],
  ['存储', ['storage']],
  ['凭据', ['credentials']],
  ['账户', ['account']],
  // ── 机制与流程 ─────────────────────────────────────────────
  ['注册', ['register', 'registration']],
  ['工具注册', ['register', 'registration']],
  ['依赖注入', ['inject', 'injection']],
  ['注入', ['inject', 'injection']],
  ['沙箱', ['sandbox']],
  ['审批', ['approval', 'approve']],
  ['权限', ['permission', 'permissions']],
  ['升级', ['upgrade']],
  ['迁移', ['migration', 'migrate', 'upgrade']],
  ['压缩', ['compaction', 'compact']],
  ['持久化', ['persistence', 'persist']],
  ['流式', ['streaming', 'stream']],
  ['定时', ['schedule']],
  ['定时任务', ['schedule']],
  ['计划', ['plan']],
  ['发布', ['publish']],
  ['安装', ['install']],
  ['适配器', ['adapter']],
  ['市场', ['market']],
  ['生命周期', ['lifecycle']],
  ['超时', ['timeout']],
  ['重试', ['retry']],
  ['回滚', ['rollback']],
  // ── 检索、翻译与通用工程词（跨语言召回英文文件名/术语表时用到）─────────────
  ['术语', ['term', 'terms', 'terminology']],
  ['术语表', ['glossary', 'terminology']],
  ['翻译', ['translation', 'translate']],
  ['模板', ['template', 'templates']],
  ['文档', ['doc', 'docs', 'documentation']],
  ['规范', ['guideline', 'guidelines', 'standard']],
  ['测试', ['test', 'tests', 'testing']],
  ['日志', ['log', 'logs', 'logging']],
  ['检索', ['search', 'retrieval']],
  ['索引', ['index', 'indexing']],
  ['缓存', ['cache', 'caching']],
  ['队列', ['queue']],
  ['参数', ['argument', 'parameter']],
  ['错误', ['error', 'errors']],
  ['并发', ['concurrency', 'concurrent']],
  ['钩子', ['hook', 'hooks']],
  ['插槽', ['slot', 'slots']],
]

/**
 * 中文词 → 英文词（小写整词）的只读映射（中文查询期发这些英文扩展词）。
 * @type {Map<string, string[]>}
 */
export const ZH_TO_EN = new Map(GLOSSARY.map(([zh, en]) => [zh, en]))

/**
 * 英文词 → 中文词（反查；同一英文词可对多个中文词，如 register ← 注册/工具注册）。
 * @type {Map<string, string[]>}
 */
export const EN_TO_ZH = (() => {
  const map = new Map()
  for (const [zh, ens] of GLOSSARY) {
    for (const en of ens) {
      const list = map.get(en)
      if (list) {
        if (!list.includes(zh)) list.push(zh)
      } else {
        map.set(en, [zh])
      }
    }
  }
  return map
})()

/** 中文词按「检索词表口径」切成可匹配的形态：≤2 字原样，>2 字拆相邻二元（子代理 → 子代/代理）。 */
function zhMatchForms(zh) {
  const chars = Array.from(zh)
  if (chars.length <= 2) return [zh]
  const out = []
  for (let i = 0; i + 1 < chars.length; i++) out.push(chars[i] + chars[i + 1])
  return out
}

/**
 * 多字中文条目（≥3 字：子代理 / 系统提示词 / 工具注册 / 依赖注入 / 定时任务…）。
 * 它们没法靠二元词表命中（分词只产出相邻二元词，3 字词的整词只作弱匹配段），
 * 所以改在查询整句上做子串匹配，见 expandGlossaryPhrase。
 */
export const GLOSSARY_PHRASES = GLOSSARY.filter(([zh]) => Array.from(zh).length > 2)

/**
 * 查一个查询词项的中英扩展词（双向）。
 *   - 中文词项：返回对应英文整词；
 *   - 英文词项：返回对应中文词（长词拆成检索词表口径的二元词）。
 * 不在表里返回空数组。纯函数、无副作用，导出便于冒烟单测。
 * @param {string} term 已小写的查询词项
 * @returns {string[]} 扩展词（已去重，可能为空）
 */
export function expandGlossary(term) {
  if (typeof term !== 'string' || !term) return []
  const direct = ZH_TO_EN.get(term)
  if (direct) return [...new Set(direct)]
  const reverse = EN_TO_ZH.get(term)
  if (!reverse) return []
  const out = []
  for (const zh of reverse) out.push(...zhMatchForms(zh))
  return [...new Set(out)]
}

/**
 * 在整句里找多字中文条目（子代理、系统提示词、工具注册……），返回对应英文整词。
 * 中文没有词边界，长句里的「提示词」只会被切成 提示/示词，匹配不到整词键；
 * 这里直接对原文做子串判定（表里只有几十条，代价可忽略）。
 * @param {string} query 原始查询（大小写不敏感）
 * @returns {string[]} 扩展词（已去重）
 */
export function expandGlossaryPhrase(query) {
  const raw = String(query ?? '').toLowerCase()
  if (!raw) return []
  const out = []
  for (const [zh, ens] of GLOSSARY_PHRASES) {
    if (raw.includes(zh)) out.push(...ens)
  }
  return [...new Set(out)]
}

/** 表规模（中文条目数 / 英文词条数），便于冒烟与文档核对。 */
export const GLOSSARY_SIZE = GLOSSARY.length
export const GLOSSARY_EN_SIZE = EN_TO_ZH.size
