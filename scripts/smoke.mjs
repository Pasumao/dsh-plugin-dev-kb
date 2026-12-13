// 离线冒烟：假 harness 调 apply()，真实执行 dsh_kb_search / dsh_kb_read 的 execute。
// node scripts/smoke.mjs —— 零依赖、只读，不改任何仓库文件（临时文件都在 .smoke-tmp/，退出时清理）。
import { mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const TMP = join(root, '.smoke-tmp')
const kbDir = join(root, 'kb')
const failures = []
let passed = 0
const check = (ok, label) => { console.log(`${ok ? '✅' : '❌'} ${label}`); if (ok) passed++; else failures.push(label) }
process.on('exit', () => { try { rmSync(TMP, { recursive: true, force: true }) } catch { /* 清理失败不影响结果 */ } })

// ── kb-version 单元：版本比较与指南匹配 ─────────────────────────
const { compareVersions, detectHostVersion, matchUpgradeGuide, versionBanner, snapshotAgeDays, snapshotBanner } =
  await import('../lib/kb-version.js')
check(compareVersions('0.2.0-rc.2', '0.2.0-rc.10') === -1, 'compareVersions rc.2 < rc.10')
check(compareVersions('0.2.1-alpha.1', '0.2.0-rc.2') === 1, 'compareVersions 0.2.1-alpha > 0.2.0-rc')
check(compareVersions('v0.2.0-rc.2', '0.2.0-rc.2') === 0, 'compareVersions v 前缀等价')
check(compareVersions('1.0.0', '1.0.0-rc.1') === 1, 'compareVersions 正式版 > rc')
check(compareVersions('0.2.3-alpha.1', '0.2.3-alpha.2') === -1, 'compareVersions alpha.1 < alpha.2')
check(compareVersions('0.2.3-alpha.1', '0.2.2-rc.5') === 1, 'compareVersions 0.2.3-alpha > 0.2.2-rc')

// ── 宿主版本探测：源码目录 / 祖先副本 / CLI 入口 / 桌面 asar ───────
// 源码目录没装进任何 profile，当前进程也不是 dsh 入口 → null 是设计内行为（见 detectHostVersion JSDoc）
const host = detectHostVersion(root)
console.log(`   （信息）源码目录探测: ${host ? host.version + ' @ ' + host.source : 'null（设计内：未装进 profile 且非 dsh 入口进程）'}`)
check(host === null || (!!host.version && !!host.source), 'detectHostVersion(源码目录) 返回 null 或形态合法')

// 造一个伪安装：../node_modules/@deepseek-ai/dsh 存在 → 祖先副本策略命中
const fakeRoot = join(TMP, 'plugin')
const fakePkgDir = join(fakeRoot, 'node_modules', '@deepseek-ai', 'dsh')
mkdirSync(fakePkgDir, { recursive: true })
writeFileSync(join(fakePkgDir, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.2.0-rc.2' }))
const host2 = detectHostVersion(fakeRoot)
check(host2?.version === '0.2.0-rc.2' && host2?.source === '@deepseek-ai/dsh', `detectHostVersion 命中祖先目录里的伪安装（${host2?.version} @ ${host2?.source}）`)
check(matchUpgradeGuide(kbDir, host2.version) === 'v0.2.0-rc.2', 'matchUpgradeGuide 精确命中 v0.2.0-rc.2')
check(matchUpgradeGuide(kbDir, '0.2.1-rc.99') === 'v0.2.1-rc.4', 'matchUpgradeGuide 取 ≤ 宿主的最大指南（rc.99 → rc.4）')
check(matchUpgradeGuide(kbDir, '0.2.2-rc.5') === 'v0.2.2-rc.5', 'matchUpgradeGuide 精确命中 v0.2.2-rc.5')
check(matchUpgradeGuide(kbDir, '0.2.3-alpha.9') === 'v0.2.3-alpha.4', 'matchUpgradeGuide 预发布序取 ≤ 宿主的最大指南（alpha.9 → alpha.4）')
const banner = versionBanner(kbDir, host2)
check(!!banner && banner.includes('0.2.0-rc.2') && banner.includes('upgrade-guide/v0.2.0-rc.2/'), 'versionBanner 含版本 + 指南路径')
check(banner.includes('之后引入的变更'), 'versionBanner 说明指南目录记录的是该版本之后的变更')

// CLI 形态：当前宿主把 bundle 固定从 dsh 安装目录解析、profile 里没有核心包副本，
// 只能从宿主进程入口（process.argv[1] 落在核心包内）取真实运行版本
const fakeCliPkg = join(TMP, 'cli', 'node_modules', '@deepseek-ai', 'dsh')
mkdirSync(join(fakeCliPkg, 'lib'), { recursive: true })
writeFileSync(join(fakeCliPkg, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.2.1-rc.9' }))
const fakeOtherPkg = join(TMP, 'other', 'node_modules', '@deepseek-ai', 'dsh-desktop-host')
mkdirSync(join(fakeOtherPkg, 'lib'), { recursive: true })
writeFileSync(join(fakeOtherPkg, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-desktop-host', version: '0.2.1-rc.9' }))
const savedArgv1 = process.argv[1]
try {
  process.argv[1] = join(fakeCliPkg, 'lib', 'bin.js')
  const viaCli = detectHostVersion(fakeRoot, null)
  check(viaCli?.version === '0.2.1-rc.9' && viaCli?.source === 'cli entry', `detectHostVersion CLI 入口优先于祖先副本（${viaCli?.version} @ ${viaCli?.source}）`)
  process.argv[1] = join(fakeCliPkg, 'lib', 'nested', 'bin.js')
  check(detectHostVersion(fakeRoot, null)?.source === 'cli entry', 'detectHostVersion CLI 入口在包内两层子目录下仍可命中')
  process.argv[1] = join(fakeOtherPkg, 'lib', 'cli.js')
  check(detectHostVersion(fakeRoot, null)?.source === '@deepseek-ai/dsh', 'detectHostVersion 入口属于非核心包时不采信、回退祖先副本')
} finally {
  process.argv[1] = savedArgv1
}

// ── desktop 分支端到端：注入合成 app.asar ───────────────────────
// fakeRoot 里的 0.2.0-rc.2 充当「落后的 profile 层副本」：壳内读到核心时必须以壳为准；
// 壳在却读不到核心时才回退，且必须在来源里说明（1.8.3–1.8.4 是静默回退，横幅把旧副本当成真实版本）。
const { packAsar } = await import('./asar-fixture.mjs')
const pkgOf = (version) => Buffer.from(JSON.stringify({ version }))
const tmpAsar = join(TMP, 'shell.asar')
mkdirSync(TMP, { recursive: true })
writeFileSync(tmpAsar, packAsar({
  'package.json': pkgOf('9.9.9'),
  'node_modules/@deepseek-ai/dsh-brand/package.json': pkgOf('0.0.0'),
  'dsh/node_modules/@deepseek-ai/dsh/package.json': pkgOf('0.2.2-rc.5'),
}))
const host3 = detectHostVersion(fakeRoot, tmpAsar)
check(host3?.version === '0.2.2-rc.5' && host3?.source === 'desktop app.asar',
  `detectHostVersion 壳内核心优先于 profile 副本（${host3?.version} @ ${host3?.source}）`)
check(versionBanner(kbDir, host3).includes('upgrade-guide/v0.2.2-rc.5/'), '壳内版本 rc.5 的横幅指向 v0.2.2-rc.5 指南')
writeFileSync(tmpAsar, packAsar({ 'package.json': pkgOf('9.9.9') }))
const host4 = detectHostVersion(fakeRoot, tmpAsar)
check(host4?.version === '0.2.0-rc.2' && host4?.source.includes('已回退'),
  `detectHostVersion 壳内读不到核心包时回退并说明来源（${host4?.source}）`)

// ── 假 harness 跑 apply ─────────────────────────────────────────
function runApply(config) {
  const reg = { skills: [], tools: {} }
  const ctx = {
    logger: { info: () => {}, warn: (m) => console.log('   [warn]', m) },
    skills: { register: (def) => { reg.skills.push(def); return () => {} } },
    tools: { register: (def) => { reg.tools[def.name] = def; return () => {} } },
    effect: (fn) => fn(),
  }
  return import('../lib/index.js').then(({ apply }) => { apply(ctx, config); return reg })
}
const SKILL_NAMES = ['dsh-plugin-dev-kb', 'dsh-plugin-starter', 'dsh-upgrade-assistant', 'dsh-dev-sandbox']
const def = await runApply(undefined)
const registered = def
check(SKILL_NAMES.every((n) => def.skills.some((s) => s.name === n)), `技能注册齐全（${def.skills.map((s) => s.name).join(' / ')}）`)
check(def.skills.every((s) => s.source === 'runtime' && s.resourceBase?.kind === 'directory' && typeof s.resourceBase?.path === 'string'),
  '技能定义：source=runtime + resourceBase(directory)')
check(def.skills.every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.name)), '技能名为 kebab-case（skill 工具按 kebab-case 名寻址）')
const kbRootFwd = kbDir.replaceAll('\\', '/')
check(def.skills.every((s) => !s.content.includes('{{KB_ROOT}}') && s.content.includes(kbRootFwd)),
  '{{KB_ROOT}} 已替换为实际 kb/ 绝对路径（正斜杠，4 个技能）')
check(!!def.tools.dsh_kb_search && !!def.tools.dsh_kb_read, '工具注册: dsh_kb_search + dsh_kb_read（默认配置）')
// 两个开关相互独立（1.8.6 修复：此前 readTool 开启时 searchTool:false 不生效）
const onlyRead = await runApply({ searchTool: false })
check(!onlyRead.tools.dsh_kb_search && !!onlyRead.tools.dsh_kb_read, 'searchTool:false → 只注册 dsh_kb_read')
const onlySearch = await runApply({ readTool: false })
check(!!onlySearch.tools.dsh_kb_search && !onlySearch.tools.dsh_kb_read, 'readTool:false → 只注册 dsh_kb_search')
const none = await runApply({ searchTool: 'false', readTool: false })
check(Object.keys(none.tools).length === 0 && none.skills.length === 4, '两个开关都关（含字符串 "false"）→ 只保留技能')
check(!!def.tools.dsh_kb_read && def.tools.dsh_kb_read.parameters.properties.offset?.type === 'integer', 'kb_read schema: offset')
check(def.tools.dsh_kb_read.parameters.properties.limit?.type === 'integer', 'kb_read schema: limit')
check(!/站点\s*\d+\s*页/.test(def.tools.dsh_kb_search.description), 'kb_search 描述不写死页数（随知识库同步会过时）')
{
  // path 参数描述里的示例路径必须真实存在（1.8.6 修复：此前示例 extra/upgrade-guide/v0.2.0-rc.2/guide.zh.md 不存在）
  const examples = [...def.tools.dsh_kb_read.parameters.properties.path.description.matchAll(/"((?:site|extra|meta)\/[^"]+\.md)"/g)].map((m) => m[1])
  check(examples.length > 0 && examples.every((p) => existsSync(join(kbDir, ...p.split('/')))), `kb_read path 参数描述里的示例路径真实存在（${examples.length} 个）`)
}

// ── 技能统计占位符：加载时从 kb/meta/ 实测填充 ───────────────────
// 正文写作 {{KB_PAGES}} / {{KB_EXTRA}} / {{KB_INDEX_FILES}} / {{KB_COMMIT_SHORT}} /
// {{KB_FETCHED_AT}}，apply() 时从 source.json + search-index.json 实测填充，
// 口径与 kb/README.md「统计」一致（站点页 = publishedMarkdownPages，
// 补充 = extraFiles，索引 = search-index.json 条目数，commit 取前 7 位）。
const { KB_STAT_PLACEHOLDERS, readKbStats, fillSkillPlaceholders } = await import('../lib/kb-stats.js')
const realSourceRaw = readFileSync(join(kbDir, 'meta', 'source.json'), 'utf8')
const realSource = JSON.parse(realSourceRaw)
const realIndexCount = JSON.parse(readFileSync(join(kbDir, 'meta', 'search-index.json'), 'utf8')).length
const devKbSkillText = def.skills.find((s) => s.name === 'dsh-plugin-dev-kb')?.content ?? ''
check(devKbSkillText.includes(`中英双语 ${realSource.publishedMarkdownPages} 页`),
  `技能正文页数 = source.json 实时值（${realSource.publishedMarkdownPages} 页）`)
check(devKbSkillText.includes(`补充文档（${realSource.extraFiles} 篇`),
  `技能正文补充篇数 = source.json 实时值（${realSource.extraFiles} 篇）`)
check(devKbSkillText.includes(`全量检索索引（${realIndexCount} 文件`),
  `技能正文索引条数 = search-index.json 实测（${realIndexCount} 文件）`)
check(devKbSkillText.includes(`commit \`${realSource.commit.slice(0, 7)}\``) && devKbSkillText.includes(`抓取于 ${realSource.fetchedAt}`),
  `技能正文 commit（前 7 位 ${realSource.commit.slice(0, 7)}）与抓取日期（${realSource.fetchedAt}）= source.json 实时值`)
check(def.skills.every((s) => !KB_STAT_PLACEHOLDERS.some((p) => s.content.includes(p)) && !/\{\{KB_(?!ROOT)/.test(s.content)),
  '4 个技能正文均无未替换的统计占位符（不把 {{KB_*}} 裸给模型）')

// 单元容错：readKbStats / fillSkillPlaceholders（临时目录，不碰真实 kb）
const statKb = (name, sourceRaw, indexRaw) => {
  const dir = join(TMP, 'stats-' + name)
  mkdirSync(join(dir, 'meta'), { recursive: true })
  if (sourceRaw !== undefined) writeFileSync(join(dir, 'meta', 'source.json'), sourceRaw)
  if (indexRaw !== undefined) writeFileSync(join(dir, 'meta', 'search-index.json'), indexRaw)
  return dir
}
const statWarns = []
const missingStats = readKbStats(join(TMP, 'stats-none'), (m) => statWarns.push(m))
check(Object.values(missingStats).every((v) => v === null) && statWarns.length === 0,
  'readKbStats：目录/文件缺失 → 各字段 null、静默不抛错')
const goodStats = readKbStats(
  statKb('good',
    JSON.stringify({ publishedMarkdownPages: 7, extraFiles: '9', commit: 'abcdef1234567', fetchedAt: '2026-01-02T03:04:05Z' }),
    JSON.stringify([{}, {}, {}])),
  (m) => statWarns.push(m))
check(goodStats.pages === 7 && goodStats.extra === 9 && goodStats.indexFiles === 3 &&
  goodStats.commit === 'abcdef1' && goodStats.fetchedAt === '2026-01-02',
  `readKbStats：数字字段/数字字符串归一、索引取数组长度、commit 截 7 位、日期取日期部分（${goodStats.pages}/${goodStats.extra}/${goodStats.indexFiles}/${goodStats.commit}/${goodStats.fetchedAt}）`)
const badStats = readKbStats(statKb('bad', '{ not json', 'not json either'), (m) => statWarns.push(m))
check(Object.values(badStats).every((v) => v === null) && statWarns.filter((m) => m.includes('解析失败')).length === 2,
  'readKbStats：JSON 损坏 → 字段 null + 两条告警（不抛错）')
const emptyStats = readKbStats(statKb('empty', JSON.stringify({ commit: 'zzz', fetchedAt: 42, publishedMarkdownPages: -1 }), '[]'))
check(emptyStats.pages === null && emptyStats.extra === null && emptyStats.indexFiles === 0 &&
  emptyStats.commit === null && emptyStats.fetchedAt === null,
  'readKbStats：字段非法（负数/非 sha/非日期）→ 对应字段 null；空索引用 0 条')
check(fillSkillPlaceholders(KB_STAT_PLACEHOLDERS.join('/'), missingStats) === '若干/若干/若干/未知/未知',
  'fillSkillPlaceholders：统计不可用时降级为「若干」/「未知」')
check(fillSkillPlaceholders('{{KB_ROOT}} {{KB_TYPO}}', missingStats) === '{{KB_ROOT}} 未知',
  'fillSkillPlaceholders：未知 KB_* 占位符清成「未知」，{{KB_ROOT}} 留给 index.js')
check(fillSkillPlaceholders(undefined, undefined) === '' && fillSkillPlaceholders('无占位符') === '无占位符',
  'fillSkillPlaceholders：非法/无占位符入参不抛错')

// 端到端降级：临时移走 source.json（finally 恢复），apply 不崩、技能出现降级文本
const sourcePath = join(kbDir, 'meta', 'source.json')
const sourceBackup = join(TMP, 'source.json.bak')
mkdirSync(TMP, { recursive: true })
let degradedSkills
try {
  renameSync(sourcePath, sourceBackup)
  degradedSkills = (await runApply(undefined)).skills
} finally {
  renameSync(sourceBackup, sourcePath)
}
const degradedDevKb = degradedSkills.find((s) => s.name === 'dsh-plugin-dev-kb')?.content ?? ''
check(degradedSkills.length === 4 && degradedDevKb.includes('中英双语 若干 页') && degradedDevKb.includes('补充文档（若干 篇'),
  'source.json 移走：技能照常注册（4 个），页数/篇数降级为「若干」')
check(degradedDevKb.includes('commit `未知`') && degradedDevKb.includes('抓取于 未知'),
  'source.json 移走：commit / 抓取日期降级为「未知」')
check(degradedDevKb.includes(`全量检索索引（${realIndexCount} 文件`),
  'source.json 移走：索引条目数仍按 search-index.json 实测（不连带降级）')
check(!/\{\{KB_(?!ROOT)/.test(degradedDevKb), '降级路径同样不向模型裸露占位符')

// 端到端降级：source.json JSON 损坏（finally 恢复原字节），不抛错 + 告警
let corruptSkills
try {
  writeFileSync(sourcePath, '{ not json')
  corruptSkills = (await runApply(undefined)).skills
} finally {
  writeFileSync(sourcePath, realSourceRaw)
}
const corruptDevKb = corruptSkills.find((s) => s.name === 'dsh-plugin-dev-kb')?.content ?? ''
check(corruptSkills.length === 4 && corruptDevKb.includes('中英双语 若干 页') && corruptDevKb.includes('commit `未知`'),
  'source.json 损坏：注入不崩，统计降级为「若干」/「未知」')
check(readFileSync(sourcePath, 'utf8') === realSourceRaw, '降级测试后 source.json 已原样恢复')

// ── dsh_kb_read 真执行 ─────────────────────────────────────────
const read = async (args) => (await def.tools.dsh_kb_read.execute(args)).text
const r1 = await read({ path: 'site/develop/basic/tool.md', offset: 5, limit: 10 })
check(r1.includes('【知识库阅读】site/develop/basic/tool.md'), 'kb_read 正常窗口（中文文档）')
check(r1.includes('中英对照：site/en/develop/basic/tool.md'), 'kb_read 中→英对照提示')
const r2 = await read({ path: 'meta/topics.md' })
check(r2.includes('【知识库阅读】meta/topics.md'), 'kb_read 默认窗口')
check(!r2.includes('（未完：'), 'kb_read 默认窗口读完整文件时不出现续读提示')
const r2b = await read({ path: 'meta/topics.md', offset: 3, limit: 2 })
check(r2b.includes('窗口 L3-4') && r2b.includes('（未完：共 ') && r2b.includes('续读传 offset=5'), 'kb_read 长文件续读提示（窗口 L3-4 → offset=5）')
const r2c = await read({ path: 'meta/topics.md', offset: 3.9, limit: 2.7 })
check(r2c.includes('窗口 L3-4'), 'kb_read 非整数 offset/limit 截断为整数（3.9/2.7 → L3-4）')
const r3 = await read({ path: '../outside.md' })
check(r3.startsWith('【拒绝】路径越界'), 'kb_read 拒绝越界路径')
const r4 = await read({ path: 'not-exist.md' })
check(r4.startsWith('【读取失败】'), 'kb_read 拒绝不存在文件')
const r5 = await read({ path: 'site/../package.json' })
check(r5.startsWith('【拒绝】'), 'kb_read 拒绝非 .md（绕路径）')

// ── dsh_kb_search 真执行 ───────────────────────────────────────
const search = async (args) => def.tools.dsh_kb_search.execute(args)
const s1 = await search({ query: 'ctx.tools.register' })
check(s1.text.includes('【知识库检索】'), 'kb_search 正常命中')
check(!host || s1.text.includes('【版本提示】'), 'kb_search 输出含版本横幅（探测到宿主时）')
const s2 = await search({ query: 'SettingsForms', maxResults: 'abc' })
check(s2.kind === 'hits' && s2.text.includes('【知识库检索】'), 'kb_search 非数字 maxResults 回退默认值，不再误报「无命中」')
const s3 = await search({ query: 'SettingsForms', maxResults: 0 })
check(s3.kind === 'hits' && !s3.text.includes('另有'), 'kb_search maxResults=0 夹到 1')
const s4 = await search({ query: 'zzzz-no-such-term-zzzz' })
check(s4.kind === 'empty' && s4.text.includes('【无命中】'), 'kb_search 无命中时给出换词建议')
const s5 = await search({ query: 'topics' })
check(s5.kind === 'topics' && s5.text.includes('主题导航'), 'kb_search query=topics 返回主题导航')

// ── 中文自然语言查询：CJK 二元切分（1.9.0 修复中文无空格查询 0 命中）──
// tokenize 单元：切段规则、整词 API 名、虚词表、词项上限
const { tokenize, classifyQuery } = await import('../lib/kb-search.js')
const tApi = tokenize('ctx.tools.register')
check(tApi.length === 1 && tApi[0].text === 'ctx.tools.register', 'tokenize 不拆 API 名（ctx.tools.register 仍为整词）')
const tEn = tokenize('SettingsForms')
check(tEn.length === 1 && tEn[0].text === 'settingsforms', 'tokenize 英文词仍整词小写（SettingsForms）')
const tCjk = tokenize('怎么给插件加设置页').map((t) => t.text)
check(tCjk.includes('设置') && tCjk.includes('插件') && tCjk.includes('加设') && !tCjk.includes('怎么'),
  `tokenize CJK 二元切分且虚词「怎么」被过滤（${tCjk.join('/')}）`)
check(tokenize('怎么给插件加设置页').some((t) => t.text === '怎么给插件加设置页' && t.weight < 1), 'tokenize 整个 CJK 段保留为弱匹配词（权重 < 二元词）')
check(tokenize('的 了').length === 2, 'tokenize 虚词整词过滤清空后回退原词列表（不因停用词 0 命中）')
check(tokenize('设置').length === 1 && tokenize('设置')[0].text === '设置', 'tokenize 实词「设置」不被虚词表误删')
check(tokenize('怎么给插件加设置页'.repeat(10)).length <= 32, 'tokenize 词项上限 32（长句不把每文件每行跑几十条正则）')

// ── 查询分类：API 标识符类 vs 自然语言（1.9.0 文档类别权重只作用于前者）──
check(classifyQuery('ctx.tools.register') === 'identifier' && classifyQuery('agent.cancel') === 'identifier' &&
  classifyQuery('settings_scope') === 'identifier', '含点号/下划线的标识符 → identifier')
check(classifyQuery('SessionEventMap') === 'identifier' && classifyQuery('SettingsForms') === 'identifier' &&
  classifyQuery('AgentCancelCause') === 'identifier' && classifyQuery('agentCancel') === 'identifier',
  '驼峰/帕斯卡单词 → identifier')
check(classifyQuery('settings') === 'identifier' && classifyQuery('tool') === 'identifier' &&
  classifyQuery('TODO') === 'identifier', '单个英文标识符 → identifier')
check(classifyQuery('设置页') === 'natural' && classifyQuery('如何监听事件') === 'natural' &&
  classifyQuery('升级指南') === 'natural', '中文自然语言查询 → natural（原打分，不加类别权重）')
check(classifyQuery('settings page') === 'natural' && classifyQuery('workspace 权限') === 'natural' &&
  classifyQuery('工具 tool') === 'natural', '多词英文/中英混合查询 → natural')
check(classifyQuery('persistence-changes') === 'natural',
  '连字符 slug → natural（文档名问法，保持「原文在 extra/」的旧排序）')
check(classifyQuery('0.2.2-rc.5 升级') === 'natural' && classifyQuery('v0.3.0') === 'natural' &&
  classifyQuery('0.3.0 升级') === 'natural', '版本号（带小数点）→ natural，不误判成 API 名')
check(classifyQuery('') === 'natural' && classifyQuery(undefined) === 'natural' && classifyQuery(42) === 'natural',
  '空/缺省/非字符串查询 → natural，不抛错')

const zhSettings = await search({ query: '怎么给插件加设置页', maxResults: 20 })
check(zhSettings.kind === 'hits' && /settings|config/i.test(zhSettings.text),
  '中文查询「怎么给插件加设置页」有命中且含 settings/config 文档')
const zhEvents = await search({ query: '如何监听事件', maxResults: 20 })
check(zhEvents.kind === 'hits' && /events\.md/.test(zhEvents.text), '中文查询「如何监听事件」有命中且含 events 文档')
const zhSpaced = await search({ query: '事件 监听' })
check(zhSpaced.kind === 'hits' && /events\.md/.test(zhSpaced.text), '中文空格分词查询「事件 监听」行为不变')
const sfDoc = await search({ query: 'SettingsForms' })
check(sfDoc.kind === 'hits' && sfDoc.text.includes('site/reference/subsystems/settings.md'), '英文 API 查询仍命中 settings 子系统文档（不回归）')
const stopQuery = await search({ query: '怎么 的 了' })
check(stopQuery.kind === 'hits' && stopQuery.text.includes('【知识库检索】'), '纯虚词查询「怎么 的 了」不抛错、不误报无命中（回退原词表）')

// ── 跨语言术语表（P1-7）：中英对照 + 多字条目子串匹配 ───────────────────
const { expandGlossary, expandGlossaryPhrase, GLOSSARY_SIZE, GLOSSARY_EN_SIZE } =
  await import('../lib/kb-glossary.js')
check(GLOSSARY_SIZE >= 40 && GLOSSARY_EN_SIZE >= 50,
  `术语表规模：${GLOSSARY_SIZE} 条中文词 / ${GLOSSARY_EN_SIZE} 个英文词（双向派生，无需重复维护）`)
// 任务要求的高频词覆盖面（每组 = [中文, 英文]，必须能双向查到）
const REQUIRED_PAIRS = [
  ['插件', 'plugin'], ['会话', 'session'], ['事件', 'events'], ['工具', 'tool'], ['服务', 'service'],
  ['配置', 'config'], ['沙箱', 'sandbox'], ['审批', 'approval'], ['权限', 'permission'],
  ['子代理', 'subagent'], ['升级', 'upgrade'], ['迁移', 'migration'], ['压缩', 'compaction'],
  ['上下文', 'context'], ['提示词', 'prompt'], ['工作区', 'workspace'], ['定时', 'schedule'],
  ['计划', 'plan'], ['持久化', 'persistence'], ['流式', 'streaming'], ['工具注册', 'register'],
]
check(REQUIRED_PAIRS.every(([zh, en]) => expandGlossary(zh).includes(en)),
  `术语表覆盖插件开发高频词（${REQUIRED_PAIRS.length} 组全部可查）`)
check(expandGlossary('设置').includes('settings') && expandGlossary('插件').includes('plugin'),
  '术语桥：中文 → 英文（设置 → settings、插件 → plugin）')
check(expandGlossary('plugin').includes('插件') && expandGlossary('sandbox').includes('沙箱'),
  '术语桥：英文 → 中文（plugin → 插件、sandbox → 沙箱）')
check(expandGlossary('subagent').includes('子代') && expandGlossary('subagent').includes('代理'),
  '术语桥：英文 → 三字中文词按二元切分（subagent → 子代/代理，与文档词表口径一致）')
check(expandGlossaryPhrase('怎么用系统提示词').includes('prompt') &&
  expandGlossaryPhrase('怎么用系统提示词').includes('system'),
  '术语桥：整句里的多字中文条目（系统提示词 → system/prompt；分词只出二元词，靠子串匹配）')
check(expandGlossary('这是表外词').length === 0 && expandGlossary(undefined).length === 0 &&
  expandGlossaryPhrase('').length === 0 && expandGlossaryPhrase(undefined).length === 0,
  '术语桥：表外词 / 缺省 / 空串返回空数组，不抛错')

// ── BM25 相关度基准（scripts/kb-eval.mjs，1.9.0 起）────────────────
// 每条打印首位命中便于人工看回归；索引构建/单次检索耗时一并实测（只打印，不参与功能断言）。
const { runCases } = await import('./kb-eval.mjs')
const { buildIndex: buildKbIndex, search: rawSearch } = await import('../lib/kb-search.js')
const buildStart = process.hrtime.bigint()
const heapStart = process.memoryUsage().heapUsed
const evalIndex = buildKbIndex(kbDir, 'zh')
const buildMs = Number(process.hrtime.bigint() - buildStart) / 1e6
const heapDeltaMb = (process.memoryUsage().heapUsed - heapStart) / 1048576
console.log(`   （信息）BM25 索引：${evalIndex.files.length} 文件 / ${evalIndex.vocab.size} 词项 / 平均正文长度 ${evalIndex.avgLen.body.toFixed(0)}，构建 ${buildMs.toFixed(0)}ms，堆增量约 ${heapDeltaMb.toFixed(1)}MB`)

// ── 跨语言覆盖面（P1-7）：只有英文文件名的 extra 文档也要进中文索引 ──────
// 这五行文档没有 .zh.md 对照，此前被中文索引整体排除 ⇒ 中文问法永远召不回（术语表/语体样例/
// 翻译 prompt 模板）。收录与「不重复占位」（有中文版的英文原文仍只收中文版）都要锁住。
const zhRel = (rel) => evalIndex.files.find((f) => f.rel === rel)
check(['extra/i18n/terminology.md', 'extra/i18n/style-samples.md', 'extra/i18n/translation-prompt.md']
  .every((rel) => !!zhRel(rel)),
  '中文索引收录只有英文文件名的 extra 文档（terminology / style-samples / translation-prompt）')
check(!zhRel('extra/i18n/translation-rules.md') && !!zhRel('extra/i18n/translation-rules.zh.md'),
  '中文索引不收有 .zh.md 对照的英文原文（只收中文版，不重复占位）')
check(typeof zhRel('extra/i18n/terminology.md')?.url === 'string' &&
  zhRel('extra/i18n/terminology.md').url.endsWith('/docs/i18n/terminology.md'),
  '英文原文进中文索引后仍带 GitHub 原文 URL（url 契约不回退）')

// 扩展词权重的行为护栏：用临时小 kb 造「原词命中」与「只有扩展词命中」两篇，
// 原词文档必须排在前面（扩展词正文 0.35 / 名字 0.9，压不过原词 1.0）。
const gDir = join(TMP, 'kb-glossary')
mkdirSync(join(gDir, 'site'), { recursive: true })
mkdirSync(join(gDir, 'meta'), { recursive: true })
writeFileSync(join(gDir, 'site', 'zh-term.md'), '# 中文原名\n\n设置 设置\n')
writeFileSync(join(gDir, 'site', 'en-term.md'), '# English term\n\nSettings settings\n')
writeFileSync(join(gDir, 'meta', 'topics.md'), '# 主题\n')
const quietLog = { warn: () => {} }
const gIndex = buildKbIndex(gDir, 'zh', quietLog)
const gPaths = (q) => (rawSearch(gIndex, q, { maxResults: 5, renderChars: Number.MAX_SAFE_INTEGER }).files ?? [])
  .map((f) => f.path)
const gZh = gPaths('设置')
check(gZh.includes('site/en-term.md') && gZh.includes('site/zh-term.md'),
  `跨语言扩展生效：中文「设置」也能召回只有英文 settings 的文档（${gZh.join(' | ')}）`)
check(gZh.indexOf('site/zh-term.md') < gZh.indexOf('site/en-term.md'),
  '扩展词低权重：原词命中的文档排在「只靠扩展词命中」的文档之前（不被稀释）')
const gEn = gPaths('settings')
check(gEn.includes('site/en-term.md') && !gEn.includes('site/zh-term.md'),
  '英文标识符查询（settings）不做中英扩展：不会把只有中文「设置」的文档误召回')
check(rawSearch(gIndex, '设置', { maxResults: 5 }).files.find((f) => f.path === 'site/en-term.md')?.hitLines.length > 0,
  '只靠扩展词命中的文档仍有命中行号（片段扫描含扩展词，不是空片段）')


// ── 标识符类查询的排序修正（1.9.0）：API 参考文档优先于规范/复盘类文档 ────
// 修复前的实测错位：ctx.tools.register 首位是 extra/core-guidelines/prompt.zh.md（讲怎么写提示词），
// SessionEventMap 首位是 36 行的 extra/subsystems/todo.zh.md（官方 session 参考被长度归一化压低）。
const rankOf = (query, opts = {}) =>
  (rawSearch(evalIndex, query, { maxResults: 8, renderChars: Number.MAX_SAFE_INTEGER, ...opts }).files ?? [])
    .map((f) => f.path)
const atPath = (paths, rel) => paths.indexOf(rel)
const atRe = (paths, re) => paths.findIndex((p) => re.test(p))
{
  const paths = rankOf('ctx.tools.register')
  const toolsAt = atPath(paths, 'site/reference/subsystems/tools.md')
  const guidelineAt = atRe(paths, /^extra\/core-guidelines\//)
  check(toolsAt === 0, `ctx.tools.register：首位是 tools 子系统参考（${paths[0]}）`)
  check(guidelineAt < 0 || toolsAt < guidelineAt,
    `ctx.tools.register：tools 参考排在 core-guidelines 规范文档之前（规范${guidelineAt < 0 ? '未进前 8' : `第 ${guidelineAt + 1} 名`}）`)
  check(readFileSync(join(kbDir, 'site', 'reference', 'subsystems', 'tools.md'), 'utf8').includes('ctx.tools.register'),
    'ctx.tools.register：首位文件确实含整串标识符（整串命中压过拆开的子词）')
  check(rawSearch(evalIndex, 'ctx.tools.register', { maxResults: 3 }).queryKind === 'identifier',
    '标识符查询结果带 queryKind=identifier（排序可追溯）')
  check(rankOf('ctx.tools.register', { scope: 'api' })[0] === 'site/reference/subsystems/tools.md',
    'scope=api + 标识符查询：仍然只返回 API 文档且首位是 tools 子系统')
}
{
  const paths = rankOf('SessionEventMap')
  const sessionAt = atPath(paths, 'site/reference/subsystems/session.md')
  const todoAt = atPath(paths, 'extra/subsystems/todo.zh.md')
  check(sessionAt >= 0 && sessionAt < 3, `SessionEventMap：session 子系统参考进 top-3（${paths.slice(0, 3).join(' | ')}）`)
  check(todoAt < 0 || sessionAt < todoAt,
    `SessionEventMap：session 参考排在 extra/subsystems/todo.zh.md 之前（todo${todoAt < 0 ? '未进前 8' : `第 ${todoAt + 1} 名`}）`)
}
{
  const paths = rankOf('SettingsForms')
  check(paths[0] === 'site/reference/subsystems/settings.md', `SettingsForms：首位仍是 settings 子系统（${paths[0]}）`)
  const cause = rankOf('AgentCancelCause')
  check(cause[0] === 'site/reference/subsystems/core.md', `AgentCancelCause：首位是 core 子系统参考（${cause[0]}）`)
  const cancel = rankOf('agent.cancel')
  check(/^site\/reference\//.test(cancel[0] ?? ''), `agent.cancel：首位是 API 参考文档（${cancel[0]}）`)
}
{
  // 自然语言查询不吃类别权重：queryKind=natural，且排序与修复前一致（设置页 / 升级指南 / 提示词）
  const naturalCases = [
    ['设置页', 'site/reference/subsystems/settings.md'],
    ['如何监听事件', 'site/develop/framework/events.md'],
    ['怎么给插件加设置页', 'site/reference/subsystems/settings.md'],
    ['持久化', 'site/reference/subsystems/persistence.md'],
  ]
  for (const [q, expected] of naturalCases) {
    const r = rawSearch(evalIndex, q, { maxResults: 5, renderChars: Number.MAX_SAFE_INTEGER })
    check(r.queryKind === 'natural' && r.files?.[0]?.path === expected,
      `自然语言查询「${q}」不被类别权重影响（queryKind=natural，首位 ${r.files?.[0]?.path}）`)
  }
  // 版本号查询仍是自然语言：版本感知的指南加权照常生效
  const versioned = rawSearch(evalIndex, '0.2.2-rc.5 升级', { maxResults: 5, renderChars: Number.MAX_SAFE_INTEGER, hostVersion: '0.2.2-rc.5' })
  check(versioned.queryKind === 'natural' && versioned.files?.[0]?.path.startsWith('extra/upgrade-guide/v0.2.2-rc.5/'),
    `版本号查询不当作 API 名：「0.2.2-rc.5 升级」首位仍是 ${versioned.files?.[0]?.path}`)
  // 规范类文档只降权不排除：查 API 名时它仍能被召回（只是排到参考文档之后）
  check(rawSearch(evalIndex, 'ctx.tools.register', { maxResults: 20, renderChars: Number.MAX_SAFE_INTEGER })
    .files?.some((f) => f.path.startsWith('extra/core-guidelines/')),
    'core-guidelines 规范文档仍会被召回（低权重，不是排除）')
}
{
  // 英文镜像索引走同一套类别规则（site/en/reference/… 同样算 API 参考）
  const enIndex = buildKbIndex(kbDir, 'en')
  const enHit = rawSearch(enIndex, 'SessionEventMap', { maxResults: 3, renderChars: Number.MAX_SAFE_INTEGER })
  check(enHit.queryKind === 'identifier' && enHit.files?.[0]?.path === 'site/en/reference/subsystems/session.md',
    `英文索引：SessionEventMap 首位是英文 session 参考（${enHit.files?.[0]?.path}）`)
}

// ── 原文出处 URL 映射（1.9.0）：site → 线上文档站，extra → GitHub blob ──────
// 映射构建在索引里（INDEX.md 权威对照 + source.json 的 commit/siteBase），检索/阅读零额外读盘。
const sourceJson = JSON.parse(readFileSync(join(kbDir, 'meta', 'source.json'), 'utf8'))
const commit = sourceJson.commit
const siteBase = String(sourceJson.siteBase).replace(/\/+$/, '')
check(/^[0-9a-f]{40}$/.test(commit), `source.json commit 是 40 位 sha（${commit.slice(0, 7)}…）`)

const siteHit = rawSearch(evalIndex, '设置页', { maxResults: 3 })
const siteFirst = siteHit.files?.[0]
check(siteFirst?.path === 'site/reference/subsystems/settings.md' &&
  siteFirst?.url === 'https://deepseek-harness.github.io/deepseek-harness/reference/subsystems/settings',
  `中文 site 查询首位命中带文档站 URL（${siteFirst?.url}）`)
check(siteHit.files.every((f) => 'url' in f), '每个检索命中都有 url 字段（无线上出处时为 null）')
check(!siteHit.files.some((f) => f.url && f.url.replace(/^https?:\/\//, '').includes('//')),
  'URL 无重复斜杠（siteBase 尾斜杠已归一）')
check(siteHit.files.find((f) => f.path === 'extra/upgrade-guide/v0.2.2-rc.3/settings-section-plugins-page/guide.zh.md')?.url ===
  `https://github.com/deepseek-ai/deepseek-harness/blob/${commit}/docs/upgrade-guide/v0.2.2-rc.3/settings-section-plugins-page/guide.zh.md`,
  'extra 命中带 GitHub 原文 URL（blob/<commit>/docs/<相对路径>）')

const extraHit = rawSearch(evalIndex, 'persistence-changes', { maxResults: 3 })
const extraFirst = extraHit.files?.[0]
check(extraFirst?.path.startsWith('extra/') &&
  extraFirst?.url === `https://github.com/deepseek-ai/deepseek-harness/blob/${commit}/docs/${extraFirst.path.slice('extra/'.length)}`,
  `extra 查询首位命中带原文 URL（${extraFirst?.url}）`)
check(extraHit.files.filter((f) => f.path.startsWith('extra/')).every((f) => f.url.startsWith(`https://github.com/deepseek-ai/deepseek-harness/blob/${commit}/docs/`)),
  'extra 命中全部指向同一 commit 的 GitHub 原文')
check(extraHit.urlNote === undefined && evalIndex.urlNote === undefined, 'source.json 有 commit 时不出现 master 回退提示')

// 工具层：检索输出带「原文：」行（site 与 extra 各一），阅读输出同样带出处行
const searchUrlSite = await search({ query: '设置页', maxResults: 1 })
check(searchUrlSite.text.includes('原文：https://deepseek-harness.github.io/deepseek-harness/reference/subsystems/settings'),
  'kb_search 输出含 site 文档出处行')
const searchUrlExtra = await search({ query: 'persistence-changes', maxResults: 1 })
check(searchUrlExtra.text.includes(`原文：https://github.com/deepseek-ai/deepseek-harness/blob/${commit}/docs/cookbook/reviewing-persistence-type-changes.zh.md`),
  'kb_search 输出含 extra 文档出处行')
const readUrlSite = await read({ path: 'site/develop/basic/tool.md', offset: 5, limit: 3 })
check(readUrlSite.includes('原文：https://deepseek-harness.github.io/deepseek-harness/develop/basic/tool'),
  'kb_read site 文档输出含文档站出处行')
const readUrlSiteAlias = await read({ path: 'site/develop/basic/index.md', limit: 2 })
const sourceLine = (text) => text.split('\n').find((l) => l.startsWith('原文：')) ?? ''
check(sourceLine(readUrlSiteAlias) === '原文：https://deepseek-harness.github.io/deepseek-harness/develop/basic',
  'kb_read 使用 INDEX.md 的别名路由（index.md → 目录 URL，不带 /index）')
const readUrlSiteEn = await read({ path: 'site/en/index.md', limit: 2 })
check(sourceLine(readUrlSiteEn) === '原文：https://deepseek-harness.github.io/deepseek-harness/en',
  'kb_read 英文站点根（site/en/index.md → /en）')
const readUrlExtra = await read({ path: 'extra/glossary.zh.md', limit: 2 })
check(readUrlExtra.includes(`原文：https://github.com/deepseek-ai/deepseek-harness/blob/${commit}/docs/glossary.zh.md`),
  'kb_read extra 文档输出含 GitHub 出处行')
check(readUrlExtra.includes('中英对照：extra/glossary.md') && readUrlExtra.includes('（未完：'),
  'kb_read 出处行不影响原有续读/中英对照提示')
const readUrlMeta = await read({ path: 'meta/topics.md' })
check(!readUrlMeta.includes('原文：'), 'kb_read meta 文档无线上出处时不打印出处行')

// ── URL 映射容错：INDEX.md / source.json 缺失或损坏都不抛错（临时最小 kb）──
const { buildUrlResolver, siteRouteUrl, urlForRel } = await import('../lib/kb-search.js')
const minKb = (name) => {
  const dir = join(TMP, 'kb-' + name)
  for (const d of ['site/guide', 'extra/upgrade-guide/v1', 'meta']) mkdirSync(join(dir, ...d.split('/')), { recursive: true })
  writeFileSync(join(dir, 'site', 'index.md'), '# 首页\n')
  writeFileSync(join(dir, 'site', 'guide', 'install.md'), '# 安装\n\n指南正文\n')
  writeFileSync(join(dir, 'extra', 'upgrade-guide', 'v1', 'guide.zh.md'), '# 指南\n\n升级正文\n')
  writeFileSync(join(dir, 'meta', 'topics.md'), '# 主题\n')
  return dir
}
const minWarn = []
const minLog = { warn: (m) => minWarn.push(m) }
const fakeBase = 'https://docs.example.test/harness'
const indexRow = (dir, rel, url) => writeFileSync(join(dir, 'INDEX.md'),
  `# 索引\n\n| 页面 | 站点 URL | 本地文件 |\n| --- | --- | --- |\n| 安装 | [${url}](${url}) | \`${rel}\` |\n`)

// A. 完整映射：INDEX.md 别名路由优先，extra 用 commit
const kbA = minKb('full')
indexRow(kbA, 'site/guide/install.md', `${fakeBase}/guide/installation`)
writeFileSync(join(kbA, 'meta', 'source.json'), JSON.stringify({ siteBase: fakeBase + '/', commit: 'a'.repeat(40) }))
const idxA = buildKbIndex(kbA, 'zh', minLog)
check(idxA.files.find((f) => f.rel === 'site/guide/install.md')?.url === `${fakeBase}/guide/installation`, '临时 kb：INDEX.md 别名路由优先于路径推导')
check(idxA.files.find((f) => f.rel === 'extra/upgrade-guide/v1/guide.zh.md')?.url ===
  `https://github.com/deepseek-ai/deepseek-harness/blob/${'a'.repeat(40)}/docs/upgrade-guide/v1/guide.zh.md`,
  '临时 kb：extra 出处用 source.json 的 commit')
check(idxA.files.find((f) => f.rel === 'meta/topics.md')?.url === undefined && idxA.urlNote === undefined, '临时 kb：meta 文档无出处、有 commit 无回退提示')

// B. INDEX.md 缺失 + source.json 损坏 JSON：不抛错，路径推导 + master 回退并标注
const kbB = minKb('broken')
writeFileSync(join(kbB, 'meta', 'source.json'), '{ not json')
const idxB = buildKbIndex(kbB, 'zh', minLog)
check(idxB.files.find((f) => f.rel === 'site/guide/install.md')?.url === 'https://deepseek-harness.github.io/deepseek-harness/guide/install',
  'INDEX.md 缺失：site URL 按路径推导')
check(idxB.files.find((f) => f.rel === 'extra/upgrade-guide/v1/guide.zh.md')?.url ===
  'https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/upgrade-guide/v1/guide.zh.md',
  'source.json 损坏：extra URL 回退 master')
check(!!idxB.urlNote && idxB.urlNote.includes('master'), `source.json 损坏：输出标注（${idxB.urlNote}）`)
check(rawSearch(idxB, '安装', {}).urlNote === idxB.urlNote, 'source.json 损坏：检索结果带回退标注且不抛错')
check(minWarn.some((m) => m.includes('source.json')), 'source.json 损坏：warn 日志（不静默吞错）')

// C. INDEX.md 损坏 + source.json 缺失：仍不抛错
const kbC = minKb('no-source')
writeFileSync(join(kbC, 'INDEX.md'), '\u0000\u0001 === broken table without rows\n')
const idxC = buildKbIndex(kbC, 'zh', minLog)
check(idxC.files.find((f) => f.rel === 'site/guide/install.md')?.url === 'https://deepseek-harness.github.io/deepseek-harness/guide/install',
  'INDEX.md 损坏：不抛错，site URL 按路径推导')
check(urlForRel(idxC, 'extra/upgrade-guide/v1/guide.zh.md') ===
  'https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/upgrade-guide/v1/guide.zh.md',
  'source.json 缺失：urlForRel 回退 master')
const resolverC = buildUrlResolver(kbC, minLog)
check(resolverC.commitFallback === true && resolverC.revision === 'master', 'source.json 缺失：resolver 标注 master 回退')
check(siteRouteUrl(fakeBase, 'index.md') === fakeBase && siteRouteUrl(fakeBase, 'en/index.md') === `${fakeBase}/en`,
  'siteRouteUrl：站点根不带尾斜杠，/en/index.md → /en')
check(siteRouteUrl(fakeBase, 'guide/index.md') === `${fakeBase}/guide`, 'siteRouteUrl：嵌套 index.md 去 /index')
check(urlForRel({}, 'site/guide/install.md') === undefined && urlForRel(idxC, 'meta/topics.md') === undefined,
  'urlForRel：索引缺映射/无线上出处时安全返回 undefined')

// ── 快照新鲜度提示：source.json 的 fetchedAt 与本地「今天」比较，超过 14 天才提示 ──
// 只比较日期部分；全部用临时最小 kb（minKb）构造 source.json，不动真实 kb。
const localDate = (offsetDays) => {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
// sourceRaw 缺省 = 不写 source.json；字符串原样写入（便于造损坏 JSON）
const snapKb = (name, sourceRaw) => {
  const dir = minKb('snap-' + name)
  if (sourceRaw !== undefined) writeFileSync(join(dir, 'meta', 'source.json'), sourceRaw)
  return dir
}
const snapHost = { version: '1.0.0', source: 'test' }
const snapBanner = (dir) => versionBanner(dir, snapHost)
const fetched = (offsetDays) => JSON.stringify({ fetchedAt: localDate(offsetDays) })

// 年龄单元：按本地日期取整，时间点无关
check(snapshotAgeDays(localDate(-30)) === 30, '快照年龄：30 天前 = 30 天（只比较日期部分）')
check(snapshotAgeDays(localDate(0), new Date(new Date().setHours(23, 59, 59))) === 0,
  '快照年龄：今天任意时刻都算 0 天（23:59 也不会变 1 天）')
check(snapshotAgeDays(localDate(5)) === -5, '快照年龄：未来日期返回负数')
check(snapshotAgeDays('2026-02-31') === null && snapshotAgeDays('not-a-date') === null &&
  snapshotAgeDays(undefined) === null && snapshotAgeDays(20261213) === null,
  '快照年龄：非法日历日期 / 非日期字符串 / 缺失 / 非字符串 → null（不抛错）')

// 超过阈值：30 天前抓取 → 追加「快照提示」行，含抓取日期与天数
const staleBanner = snapBanner(snapKb('stale', fetched(-30)))
check(staleBanner.includes('【快照提示】') && staleBanner.includes(`知识库抓取于 ${localDate(-30)}，已 30 天未更新`),
  `快照提示：30 天前抓取 → 横幅出现「快照提示」且天数正确（${localDate(-30)} / 30 天）`)
check(staleBanner.includes('上游每周自动同步') && staleBanner.includes('npm run refresh-kb'),
  '快照提示：给出刷新办法（升级插件 / npm run refresh-kb）')
check(staleBanner.includes('【版本提示】') && staleBanner.includes('upgrade-guide/v1/'),
  '快照提示：原有横幅内容（宿主版本 + 指南路径）不受影响')
check(versionBanner(snapKb('stale-time', JSON.stringify({ fetchedAt: localDate(-30) + 'T08:00:00Z' })), snapHost)
  .includes('已 30 天未更新'), '快照提示：fetchedAt 带时间部分时只取日期部分')

// 阈值边界：14 天（含）以内不出现该行，第 15 天起出现
check(!snapBanner(snapKb('age14', fetched(-14))).includes('【快照提示】'),
  '快照提示：14 天（未超过阈值）不出现该行，其余横幅保持原样')
check(snapBanner(snapKb('age15', fetched(-15))).includes('已 15 天未更新'), '快照提示：第 15 天（超过 14 天）开始出现')
const todayBanner = snapBanner(snapKb('age0', fetched(0)))
check(todayBanner && !todayBanner.includes('【快照提示】'), '快照提示：今天抓取不提示')
const yestBanner = snapBanner(snapKb('age1', fetched(-1)))
check(yestBanner && !yestBanner.includes('【快照提示】'), '快照提示：昨天抓取不提示')

// 容错：source.json 缺失 / JSON 损坏 / fetchedAt 缺失、非字符串、非日期、非法日历 → 不抛错且不提示
const tolerateCases = [
  ['source.json 缺失', snapKb('missing')],
  ['JSON 损坏', snapKb('bad-json', '{ not json')],
  ['fetchedAt 缺失', snapKb('no-field', JSON.stringify({ commit: 'a'.repeat(40) }))],
  ['fetchedAt 非字符串', snapKb('non-string', JSON.stringify({ fetchedAt: 20261213 }))],
  ['fetchedAt 非日期字符串', snapKb('bad-format', JSON.stringify({ fetchedAt: 'last week' }))],
  ['fetchedAt 非法日历日期', snapKb('bad-calendar', JSON.stringify({ fetchedAt: '2026-02-31' }))],
]
const tolerateOk = tolerateCases.every(([, dir]) => {
  try {
    const b = versionBanner(dir, snapHost)
    return !b.includes('【快照提示】') && snapshotBanner(dir) === null && b.includes('【版本提示】')
  } catch {
    return false
  }
})
check(tolerateOk,
  `快照提示容错：${tolerateCases.map(([label]) => label).join(' / ')} → 不抛错且不提示（横幅其余部分照常）`)
const futureBanner = snapBanner(snapKb('future', fetched(10)))
check(futureBanner && !futureBanner.includes('【快照提示】'),
  '快照提示容错：未来日期不抛错且不提示（按策略视为「不算陈旧」，不去猜时钟问题）')

const evalRows = runCases(rawSearch, evalIndex)
for (const row of evalRows) {
  console.log(`   （基准）${row.q}${row.hostVersion ? `（宿主 ${row.hostVersion}）` : ''} → 首位 ${row.first ?? '(无命中)'}`)
  check(row.pass, `基准「${row.q}」${row.hostVersion ? `（宿主 ${row.hostVersion}）` : ''}期望文件在 top-${row.paths.length}（首位 ${row.first ?? '无命中'}）`)
}

// ── 升级指南的版本感知加权（1.9.0）：同一查询传/不传 hostVersion 的排序对比 ──
// 目录语义：upgrade-guide/vX 收录「X 之后引入」的变更；快照（0.3.0-alpha.1）领先宿主
// （0.2.2-rc.5），「比宿主新」的指南只该低权重，与宿主相关/被查询点名的才是主目标。
const HOST_VER = '0.2.2-rc.5'
const topPaths = (query, opts = {}) =>
  (rawSearch(evalIndex, query, { maxResults: 5, renderChars: Number.MAX_SAFE_INTEGER, ...opts }).files ?? [])
    .map((f) => f.path)
const guideAt = (paths) => paths.findIndex((p) => p.startsWith('extra/upgrade-guide/'))
const withHost = topPaths('升级指南', { hostVersion: HOST_VER })
const noHost = topPaths('升级指南')
check(guideAt(withHost) === 0, `hostVersion=${HOST_VER}：升级指南首位是 upgrade-guide（${withHost[0]}）`)
check(withHost.indexOf('extra/development.zh.md') > 0,
  `版本感知：指南压过 extra/development.zh.md（不传宿主版本时它排第 1，现在第 ${withHost.indexOf('extra/development.zh.md') + 1}）`)
check(noHost[0] === 'extra/development.zh.md' && guideAt(noHost) >= 0 && guideAt(noHost) < 3,
  '不传 hostVersion：升级指南回到旧排序（development 第 1，指南仍在 top-3）')
const rc5 = topPaths('0.2.2-rc.5 升级', { hostVersion: HOST_VER })
check(rc5[0].startsWith('extra/upgrade-guide/v0.2.2-rc.5/') &&
  rc5.slice(0, 3).filter((p) => p.startsWith('extra/upgrade-guide/v0.2.2-rc.5/')).length >= 2,
  `查询点名宿主版本：v0.2.2-rc.5 目录权重最高（top-3：${rc5.slice(0, 3).join(' | ')}）`)
const v030 = topPaths('0.3.0 升级', { hostVersion: HOST_VER })
check(v030.slice(0, 3).some((p) => p.startsWith('extra/upgrade-guide/v0.3.0-alpha.1/')),
  `查询点名比宿主新的版本：v0.3.0-alpha.1 目录进 top-3（${v030.slice(0, 3).join(' | ')}）`)
check(topPaths('0.3.0 升级').length > 0, '不传 hostVersion：「0.3.0 升级」正常返回、不抛错')
// 非法/缺失宿主版本：不抛错，且与缺省排序完全一致（行为退回旧逻辑）
const badHosts = [null, undefined, '', 'garbage', 42]
const badOk = badHosts.every((bad) => {
  try {
    return JSON.stringify(topPaths('升级指南', { hostVersion: bad })) === JSON.stringify(noHost)
  } catch {
    return false
  }
})
check(badOk, `非法/缺失 hostVersion 不抛错且排序与缺省一致（${badHosts.map(String).join(' / ')}）`)
// 非升级查询的首位不因版本加权变差（回归护栏）
for (const [q, expected] of [
  ['设置页', 'site/reference/subsystems/settings.md'],
  ['如何监听事件', 'site/develop/framework/events.md'],
]) {
  check(topPaths(q, { hostVersion: HOST_VER })[0] === expected, `非升级查询「${q}」首位不因版本加权改变（${expected}）`)
}
const apiPaths = (opts) => (rawSearch(evalIndex, '升级指南', { scope: 'api', maxResults: 5, ...opts }).files ?? []).map((f) => f.path)
check(JSON.stringify(apiPaths({ hostVersion: HOST_VER })) === JSON.stringify(apiPaths({})),
  'scope=api + hostVersion：结果与不传宿主版本一致（指南目录不属 API 文档集，加权不越界）')
// 接线：dsh_kb_search 的 execute 必须把探测到的宿主版本传给 search（否则加权永远不生效）
check(/hostVersion:\s*hostVersion\?\.version/.test(readFileSync(join(root, 'lib', 'index.js'), 'utf8')),
  'lib/index.js 把 detectHostVersion 的结果以 opts.hostVersion 传给 search')

const searchTimes = []
for (let i = 0; i < 3; i++) {
  const t0 = process.hrtime.bigint()
  rawSearch(evalIndex, '怎么给插件加设置页', {})
  searchTimes.push(Number(process.hrtime.bigint() - t0) / 1e6)
}
searchTimes.sort((a, b) => a - b)
const searchMedian = searchTimes[1]
console.log(`   （信息）单次检索中位耗时 ${searchMedian.toFixed(1)}ms（${searchTimes.map((t) => t.toFixed(1)).join(' / ')}ms），目标 ≤300ms`)
check(searchMedian < 300, `单次检索中位耗时 ${searchMedian.toFixed(1)}ms < 300ms`)

if (failures.length) {
  console.error(`\n${failures.length} 项失败`)
  process.exit(1)
}
console.log(`\n[PASS] 冒烟全绿（${passed} 项）`)
