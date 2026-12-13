// 标准问题回归基准（零依赖、只读）：验证 dsh_kb_search 的相关度排序。
//   node scripts/kb-eval.mjs      —— 单独跑，逐条打印首位命中
// 被 scripts/smoke.mjs 复用（import { CASES, runCases }），失败即冒烟失败。
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * 基准用例。约定：
 *   q       真实问法/关键词（中文自然语言、中文短词、英文/API 名）
 *   expect  期望命中的文件：字符串按路径完全相等，RegExp 按正则匹配；数组内任一命中即算过
 *   top     期望文件必须出现在前 N 名（默认 3）
 *   first   可选：第一名路径必须匹配的正则（用于「设置页第一名必须是 settings/config 文档」）
 *   before  可选：[A, B] 两个正则 —— 结果里 A 必须排在 B 之前（B 完全没进结果也算过，
 *           因为那意味着 B 排在返回列表之后）。用于表达「参考文档必须压过规范/补充文档」。
 *   hostVersion 可选：传给 search 的宿主版本（验证升级指南的版本感知加权；缺省 = 不传）
 *   note    宽松理由 / 为什么期望这个文件
 */
export const CASES = [
  {
    q: '怎么给插件加设置页',
    expect: ['site/reference/subsystems/settings.md', 'site/reference/cookbook/adding-a-settings-card.md'],
    top: 3,
    note: '中文自然语言；settings 子系统（插件配置表单）与「设置卡片」实践指南都算正解',
  },
  {
    q: '如何监听事件',
    expect: ['site/develop/framework/events.md', 'site/reference/cordis-api/events.md'],
    top: 3,
    note: '中文自然语言；框架事件指南与 cordis 事件 API 都应进前排',
  },
  {
    q: '插件怎么发布到 npm',
    expect: ['site/develop/basic/publish.md'],
    top: 3,
    note: '中文自然语言；打包与安装插件是唯一直接讲发布的文档',
  },
  {
    q: '怎么接大模型适配器',
    expect: ['site/develop/practice/llm-adapter.md', 'site/reference/cookbook/adding-an-llm-adapter.md'],
    top: 3,
    note: '中文自然语言；LLM 适配器指南与实践手册',
  },
  {
    q: '设置页',
    expect: ['site/reference/subsystems/settings.md', 'site/reference/cookbook/adding-a-settings-card.md'],
    top: 3,
    first: /(^|\/)([^/]*settings[^/]*|[^/]*config[^/]*)\.md$/,
    note: '中文短词；第一名必须是 settings/config 相关文档（旧打分的第一名曾是 site/guide/providers.md）',
  },
  {
    q: '升级指南',
    expect: [/^extra\/upgrade-guide\/.+\/guide\.zh\.md$/],
    top: 3,
    note: '中文短词；逐版本升级指南目录。不传宿主版本时第 1 名是 extra/development.zh.md（它说明指南目录位置），指南本身在 top-3 内',
  },
  {
    q: '升级指南',
    hostVersion: '0.2.2-rc.5',
    expect: [/^extra\/upgrade-guide\/.+\/guide\.zh\.md$/],
    top: 3,
    first: /^extra\/upgrade-guide\//,
    note: '带宿主版本：与宿主相关（≤ 0.2.2-rc.5）的指南加权后必须压过 extra/development.zh.md（不带版本信息时它排第 1）',
  },
  {
    q: '0.2.2-rc.5 升级',
    hostVersion: '0.2.2-rc.5',
    expect: [/^extra\/upgrade-guide\/v0\.2\.2-rc\.5\//],
    top: 3,
    note: '带宿主版本且查询点名宿主版本：目录版本与宿主精确相等的指南权重最高，top-3 应为该目录',
  },
  {
    q: '0.3.0 升级',
    hostVersion: '0.2.2-rc.5',
    expect: [/^extra\/upgrade-guide\/v0\.3\.0-alpha\.1\//],
    top: 3,
    note: '查询点名比宿主新的版本（0.3.0-alpha.1 领先宿主）：被点名目录的指南必须进 top-3，不能被「≤ 宿主」的指南挤掉',
  },
  {
    q: 'SettingsForms',
    expect: ['site/reference/subsystems/settings.md'],
    top: 3,
    first: /^site\/reference\/subsystems\/settings\.md$/,
    note: '英文 API 名；SettingsForms 只出现在 settings 子系统文档里（标识符查询必须首位就是参考文档）',
  },
  {
    q: 'ctx.tools.register',
    expect: [
      'site/reference/subsystems/tools.md',
      'site/develop/basic/tool.md',
      'site/reference/cordis-api/context.md',
    ],
    top: 3,
    // API 名查询的主目标是参考/手册（子系统签名、目录页、新增工具手册），不是提示词规范
    first: /^site\/reference\/(subsystems\/tools|tool-catalog|cookbook\/adding-a-tool)\.md$/,
    before: [/^site\/reference\//, /^extra\/core-guidelines\//],
    note: 'API 全名；修复前第一名是只讲「怎么写提示词」的 extra/core-guidelines/prompt.zh.md（正文贴了大段示例），' +
      '现在 API 参考类文档加权 + 规范类降权，tools 子系统参考必须首位且排在规范文档之前',
  },
  {
    q: 'SessionEventMap',
    expect: ['site/reference/subsystems/session.md', 'site/reference/cordis-api/events.md'],
    top: 3,
    first: /^site\/reference\//,
    before: [/^site\/reference\/subsystems\/session\.md$/, /^extra\/subsystems\/todo\.zh\.md$/],
    note: '驼峰 API 名；修复前第一名是 36 行的 extra/subsystems/todo.zh.md（顺手提了一次这个类型），' +
      '1831 行的 session 子系统参考被 BM25 长度归一化压低——现在参考文档加权后必须排到 todo 之前',
  },
  {
    q: 'AgentCancelCause',
    expect: ['site/reference/subsystems/core.md', 'site/reference/subsystems/session.md'],
    top: 3,
    first: /^site\/reference\/subsystems\//,
    note: '驼峰类型名；定义在 core 子系统参考里，标识符查询首位必须是子系统参考文档',
  },
  {
    q: 'agent.cancel',
    expect: ['site/reference/subsystems/core.md', 'site/reference/agent-lifecycle.md'],
    top: 3,
    first: /^site\/reference\//,
    note: '点号小写标识符；core 子系统（agent API）与 agent 生命周期参考应在前排',
  },
  {
    q: 'workspace 权限',
    expect: ['site/reference/subsystems/permission-presets.md'],
    top: 3,
    note: '中英混合；workspace 权限相关的是权限预设子系统文档',
  },
  {
    q: '配置',
    expect: ['site/develop/basic/config.md', 'site/develop/cordis-tutorial/05-config.md'],
    top: 3,
    note: '中文短词；配置指南与 cordis 教程第 5 课',
  },
  {
    q: '插件市场',
    expect: ['site/guide/plugin-market.md'],
    top: 3,
    note: '中文短词；插件索引/收录指南',
  },
  {
    q: '定时任务',
    expect: ['site/guide/schedule.md', 'site/reference/subsystems/schedule.md'],
    top: 3,
    note: '中文短词；Schedule 使用指南与宿主级 Schedule 子系统',
  },
  {
    q: '子代理',
    expect: ['site/reference/subsystems/subagent.md'],
    top: 3,
    note: '中文短词；子代理子系统文档',
  },
  {
    q: '沙箱',
    expect: ['site/reference/subsystems/sandbox.md'],
    top: 3,
    note: '中文短词；进程沙箱子系统文档',
  },
  {
    q: '系统提示词',
    expect: ['site/reference/subsystems/system-prompt.md'],
    top: 3,
    note: '中文短词；系统提示词组装子系统文档',
  },
  {
    q: '插件怎么注册一个工具',
    expect: ['site/develop/basic/tool.md', 'site/reference/cookbook/adding-a-tool.md'],
    top: 3,
    note: '中文自然语言；工具开发指南与新增工具实践手册',
  },
  {
    q: '怎么给工具加参数校验',
    expect: ['site/reference/subsystems/tools.md', 'site/reference/cookbook/adding-a-tool.md'],
    top: 3,
    note: '中文自然语言；工具子系统（schema/校验）与新增工具实践手册',
  },
  {
    q: '如何持久化会话数据',
    expect: ['site/reference/subsystems/persistence.md'],
    top: 3,
    note: '中文自然语言；持久化子系统文档',
  },
  {
    q: 'settings page',
    expect: ['site/reference/subsystems/settings.md', 'site/reference/cookbook/adding-a-settings-card.md'],
    top: 3,
    note: '英文自然语言；与中文「设置页」对照，验证双语召回',
  },
  // ── 跨语言检索（P1-7）：中文查询 → 只有英文原文的文档；英文查询 → 中文特色文档 ──
  // extra/i18n/ 下的 terminology.md / style-samples.md / translation-prompt.md 只有英文文件名
  // （没有 .zh.md 对照），P1-7 之前根本不进中文索引，中文问法无论如何都召不回（实测 top-8 全空）。
  {
    q: '翻译术语表怎么统一译法',
    expect: ['extra/i18n/terminology.md'],
    top: 3,
    note: '中文自然语言 → 只有英文文件名的术语表（修复前进不了中文索引，召不回）',
  },
  {
    q: '翻译语体样例',
    expect: ['extra/i18n/style-samples.md'],
    top: 3,
    first: /^extra\/i18n\/style-samples\.md$/,
    note: '中文自然语言 → 翻译语体样例（英文文件名 style-samples，修复前召不回）',
  },
  {
    q: '翻译提示词模板',
    expect: ['extra/i18n/translation-prompt.md'],
    top: 3,
    note: '中文自然语言 → 翻译流水线 prompt 模板（英文文件名 translation-prompt；' +
      '「提示词」是 3 字词，靠多字条目子串扩展才连到路径里的 prompt）',
  },
  {
    q: 'browser automation',
    expect: ['extra/subsystems/browser-use.zh.md'],
    top: 3,
    note: '英文自然语言 → 中文正文的浏览器操作文档（英文只出现在路径/标题；反向扩展不回归）',
  },
]

/** 单条期望是否命中（字符串全等 / 正则匹配）。 */
function matchesExpected(path, expect) {
  return expect.some((e) => (typeof e === 'string' ? path === e : e.test(path)))
}

/**
 * 跑全部基准用例。
 * @param {(index:object, query:string, opts:object)=>object} searchFn 一般是 lib/kb-search.js 的 search
 * @param {object} index buildIndex 产物（中文索引）
 * @returns {Array<{q:string, hostVersion?:string, first:string|undefined, paths:string[], pass:boolean, note?:string}>}
 */
export function runCases(searchFn, index) {
  return CASES.map((c) => {
    const top = c.top ?? 3
    // renderChars 放到无限大：基准只看排序，不受输出预算截断影响
    const result = searchFn(index, c.q, {
      maxResults: Math.max(top, 8),
      renderChars: Number.MAX_SAFE_INTEGER,
      // 不带 hostVersion 的用例保持缺省（验证宿主未知时的旧排序仍可用）
      ...(c.hostVersion ? { hostVersion: c.hostVersion } : {}),
    })
    const paths = (result.files ?? []).map((f) => f.path)
    const inTop = paths.slice(0, top).some((p) => matchesExpected(p, c.expect))
    const firstOk = !c.first || (paths.length > 0 && c.first.test(paths[0]))
    // before: A 必须排在 B 之前；B 没有出现在返回结果里时视为 B 更靠后（算过），A 缺失算失败
    let beforeOk = true
    if (c.before) {
      const [aRe, bRe] = c.before
      const aAt = paths.findIndex((p) => aRe.test(p))
      const bAt = paths.findIndex((p) => bRe.test(p))
      beforeOk = aAt >= 0 && (bAt < 0 || aAt < bAt)
    }
    return {
      q: c.q,
      hostVersion: c.hostVersion,
      first: paths[0],
      paths: paths.slice(0, top),
      pass: result.kind === 'hits' && inTop && firstOk && beforeOk,
      note: c.note,
    }
  })
}

// 直接运行时：构建真实中文索引，逐条打印首位命中与 top-N，全部通过才退出 0。
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { buildIndex, search } = await import('../lib/kb-search.js')
  const kbDir = join(root, 'kb')
  const t0 = performance.now()
  const index = buildIndex(kbDir, 'zh')
  const buildMs = performance.now() - t0
  console.log(`索引：${index.files.length} 个文件 / ${index.vocab.size} 个词项，构建 ${buildMs.toFixed(0)}ms`)
  const rows = runCases(search, index)
  let failed = 0
  for (const row of rows) {
    const mark = row.pass ? '✅' : '❌'
    if (!row.pass) failed++
    console.log(`${mark} ${row.q}${row.hostVersion ? `（宿主 ${row.hostVersion}）` : ''}\n    首位：${row.first ?? '(无命中)'}\n    top-${row.paths.length}：${row.paths.join(' | ')}`)
  }
  // 单次检索耗时（取 3 次中位数，避免首次 JIT 抖动）
  const times = []
  for (let i = 0; i < 3; i++) {
    const s = performance.now()
    search(index, '怎么给插件加设置页', {})
    times.push(performance.now() - s)
  }
  times.sort((a, b) => a - b)
  console.log(`\n单次检索中位耗时：${times[1].toFixed(1)}ms（${times.map((t) => t.toFixed(1)).join(' / ')}ms）`)
  if (failed) {
    console.error(`\n${failed} 条基准未通过`)
    process.exit(1)
  }
  console.log(`\n[PASS] ${rows.length} 条基准全部通过`)
}
