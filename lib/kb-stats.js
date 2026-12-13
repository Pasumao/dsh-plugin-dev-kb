/**
 * kb-stats.js — 技能正文里的知识库统计数字：占位符 + 运行时实测填充。
 *
 * 背景：skills/*.md 会被原样注入给模型，但知识库每次 `npm run refresh-kb` 同步后
 * 页数 / 篇数 / 索引条目 / commit 都会变，正文写死数字必然过期。改为占位符后，
 * 挂载时从 kb/meta/ 实测填充（口径与 kb/README.md「统计」一致）：
 *
 *   {{KB_PAGES}}        站点文档页数    ← source.json 的 publishedMarkdownPages
 *   {{KB_EXTRA}}        补充文档篇数    ← source.json 的 extraFiles
 *   {{KB_INDEX_FILES}}  检索索引条目数  ← search-index.json 的数组长度
 *   {{KB_COMMIT_SHORT}} 上游 commit     ← source.json 的 commit 前 7 位
 *   {{KB_FETCHED_AT}}   快照抓取日期    ← source.json 的 fetchedAt 日期部分
 *
 * 容错：source.json / search-index.json 缺失、JSON 损坏或字段缺失都不抛错，
 * 对应占位符降级为「若干」（数量）/「未知」（commit / 日期），技能照常注入；
 * 未知的 KB_* 占位符（拼错 / 旧版残留）也清成「未知」，绝不把原始占位符裸露
 * 给模型。{{KB_ROOT}} 不归本模块管（由 lib/index.js 替换为实际 kb/ 路径）。
 *
 * 只读本地文件、不联网、零运行时依赖。
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** 本模块负责的占位符清单（{{KB_ROOT}} 除外）。 */
export const KB_STAT_PLACEHOLDERS = [
  '{{KB_PAGES}}',
  '{{KB_EXTRA}}',
  '{{KB_INDEX_FILES}}',
  '{{KB_COMMIT_SHORT}}',
  '{{KB_FETCHED_AT}}'
]

/** 数量类占位符的降级文本。 */
const COUNT_FALLBACK = '若干'
/** commit / 日期类占位符的降级文本。 */
const TEXT_FALLBACK = '未知'
/** 合法 git commit（7–40 位十六进制，短 sha 也放行）。 */
const GIT_COMMIT_RE = /^[0-9a-f]{7,40}$/i
/** 日期前缀（YYYY-MM-DD；fetchedAt 可能带 T 时间部分）。 */
const DATE_PREFIX_RE = /^\d{4}-\d{2}-\d{2}(?!\d)/

/**
 * 读一个 JSON 文件：缺失静默返回 undefined（降级由调用方处理），
 * JSON 损坏只警告不抛错（与 kb-search 对 source.json 的容错口径一致）。
 */
function readJson(file, warn, label) {
  let raw
  try {
    raw = readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
  try {
    return JSON.parse(raw)
  } catch (err) {
    warn(`${label} 解析失败，技能统计占位符降级：${err?.message ?? err}`)
    return undefined
  }
}

/** 数量归一：正有限数（含数字字符串）截断为整数，其余 → null。 */
function toCount(raw) {
  const n = typeof raw === 'string' ? Number(raw.trim()) : raw
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null
}

/**
 * 实测知识库统计（不抛错）。
 * @param {string} kbDir 知识库根目录（插件内 kb/）
 * @param {(msg:string)=>void} [warn] 损坏告警回调（缺省静默）
 * @returns {{pages:number|null, extra:number|null, indexFiles:number|null, commit:string|null, fetchedAt:string|null}}
 *   不可用的字段为 null，由 fillSkillPlaceholders 降级。
 */
export function readKbStats(kbDir, warn = () => {}) {
  const metaDir = join(kbDir, 'meta')
  const source = readJson(join(metaDir, 'source.json'), warn, 'kb/meta/source.json')
  const index = readJson(join(metaDir, 'search-index.json'), warn, 'kb/meta/search-index.json')
  const commit = typeof source?.commit === 'string' ? source.commit.trim() : ''
  const fetchedAt = typeof source?.fetchedAt === 'string' ? source.fetchedAt.trim() : ''
  return {
    pages: toCount(source?.publishedMarkdownPages),
    extra: toCount(source?.extraFiles),
    indexFiles: Array.isArray(index) ? index.length : null,
    commit: GIT_COMMIT_RE.test(commit) ? commit.slice(0, 7) : null,
    fetchedAt: DATE_PREFIX_RE.test(fetchedAt) ? fetchedAt.slice(0, 10) : null
  }
}

/**
 * 把技能文本里的统计占位符替换为实测值；不可用字段降级为「若干」/「未知」。
 * 未知 KB_* 占位符（拼错 / 旧版残留）一并清成「未知」，但保留 {{KB_ROOT}}
 * 交给 lib/index.js 处理。绝不抛错。
 * @param {string} text 原始技能文本（正文 / description / whenToUse）
 * @param {ReturnType<typeof readKbStats>} [stats] readKbStats 的返回值
 * @returns {string}
 */
export function fillSkillPlaceholders(text, stats) {
  const values = {
    '{{KB_PAGES}}': stats?.pages ?? COUNT_FALLBACK,
    '{{KB_EXTRA}}': stats?.extra ?? COUNT_FALLBACK,
    '{{KB_INDEX_FILES}}': stats?.indexFiles ?? COUNT_FALLBACK,
    '{{KB_COMMIT_SHORT}}': stats?.commit ?? TEXT_FALLBACK,
    '{{KB_FETCHED_AT}}': stats?.fetchedAt ?? TEXT_FALLBACK
  }
  let out = String(text ?? '')
  for (const [token, value] of Object.entries(values)) out = out.replaceAll(token, String(value))
  return out.replace(/\{\{KB_(?!ROOT\}\})[A-Z0-9_]+\}\}/g, TEXT_FALLBACK)
}
