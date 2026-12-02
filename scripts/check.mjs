#!/usr/bin/env node
// 校验数据。CI 必跑。
//
//   node scripts/check.mjs           # 结构 + 规则 + 生成物是否最新
//   node scripts/check.mjs --online  # 再加上：每个 URL 可达、大小对得上、校验和与上游一致

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, loadAll, resolve, defaultSource, fileUrl } from './lib.mjs'
import { MANIFESTS, remoteSize } from './manifests.mjs'

const online = process.argv.includes('--online')

const problems = []
const warnings = []
const fail = (msg) => problems.push(msg)
const warn = (msg) => warnings.push(msg)

const HEX64 = /^[0-9a-f]{64}$/
const LANGS = ['en', 'cn', 'ja']

const releases = loadAll()

if (!releases.length) fail('src/ 下没有发行版文件')

const seenIds = new Set()

for (const r of releases) {
  const where = r.__rel

  // ---- 必填字段 ----
  for (const k of ['id', 'distro', 'release', 'name', 'homepage', 'arch', 'default', 'cn-default']) {
    if (r[k] === undefined || r[k] === null || r[k] === '') fail(`${where}: 缺字段 ${k}`)
  }
  if (!r.sources?.length) { fail(`${where}: 没有 sources`); continue }
  if (!r.files?.length) fail(`${where}: 没有 files`)

  // ---- 多语言名字 ----
  for (const field of ['name']) {
    for (const lang of LANGS) {
      if (!r[field]?.[lang]) fail(`${where}: ${field} 缺 ${lang}`)
    }
  }

  // ---- id 唯一 ----
  if (seenIds.has(r.id)) fail(`${where}: id 重复 (${r.id})`)
  seenIds.add(r.id)

  // ---- 源 ----
  const sourceIds = new Set()
  for (const s of r.sources) {
    if (!s.id) { fail(`${where}: 有源没有 id`); continue }
    if (sourceIds.has(s.id)) fail(`${where}: 源 id 重复 (${s.id})`)
    sourceIds.add(s.id)
    if (!['global', 'cn'].includes(s.region)) fail(`${where}: 源 ${s.id} 的 region 必须是 global 或 cn`)
    if (!s.base) fail(`${where}: 源 ${s.id} 没有 base`)
    else if (!s.base.endsWith('/')) fail(`${where}: 源 ${s.id} 的 base 必须以 / 结尾`)
    for (const lang of LANGS) {
      if (!s.name?.[lang]) fail(`${where}: 源 ${s.id} 的 name 缺 ${lang}`)
    }
  }

  // ---- 中国区：硬规矩 ----
  const cnSources = r.sources.filter((s) => s.region === 'cn')
  if (!cnSources.length) {
    fail(`${where}: 没有 region: cn 的源 —— 每个发行版都必须有中国区镜像`)
  }
  const cnDefault = r.sources.find((s) => s.id === r['cn-default'])
  if (!cnDefault) fail(`${where}: cn-default 指向了不存在的源 (${r['cn-default']})`)
  else if (cnDefault.region !== 'cn') fail(`${where}: cn-default 指向的源 ${cnDefault.id} 不是 region: cn`)
  const def = r.sources.find((s) => s.id === r.default)
  if (!def) fail(`${where}: default 指向了不存在的源 (${r.default})`)

  // ---- 文件 ----
  const fileIds = new Set()
  for (const f of r.files || []) {
    if (!f.id) { fail(`${where}: 有文件没有 id`); continue }
    if (fileIds.has(f.id)) fail(`${where}: 文件 id 重复 (${f.id})`)
    fileIds.add(f.id)
    if (!f.path) fail(`${where}: 文件 ${f.id} 没有 path`)
    if (typeof f.size !== 'number' || f.size <= 0) fail(`${where}: 文件 ${f.id} 的 size 不是正整数`)
    if (!f.sha256 || !HEX64.test(f.sha256)) fail(`${where}: 文件 ${f.id} 的 sha256 不是 64 位十六进制`)
    for (const lang of LANGS) {
      if (!f.name?.[lang]) fail(`${where}: 文件 ${f.id} 的 name 缺 ${lang}`)
    }
    const carried = f['carried-by']
    if (carried) {
      for (const sid of carried) {
        if (!sourceIds.has(sid)) fail(`${where}: 文件 ${f.id} 的 carried-by 指向了不存在的源 (${sid})`)
      }
    }
  }

  // ---- URL 必须逐文件算对 ----
  //
  // 同一个发行版里每个文件的 path 不同,URL 也就不同。
  // 生成器曾经把首个文件的 URL 套给了整个发行版 —— 这条就是防它再犯。
  for (const f of r.files || []) {
    const carried = f['carried-by'] || (r.sources || []).map((s) => s.id)
    for (const sid of carried) {
      const source = (r.sources || []).find((s) => s.id === sid)
      if (!source) continue
      const want = fileUrl(source, f, r)
      if (!want.endsWith('/' + f.path)) {
        fail(`${where}: 文件 ${f.id} 在源 ${sid} 上的 URL 应以 /${f.path} 结尾,算出来是 ${want}`)
      }
    }
  }

  // ---- 每个文件至少要有一个源提供 ----
  for (const f of r.files || []) {
    const carried = f['carried-by'] || [...sourceIds]
    if (!carried.length) fail(`${where}: 文件 ${f.id} 没有任何源提供`)
  }
}

// ---- 生成物是否最新 ----
{
  const { execFileSync } = await import('node:child_process')
  const before = new Map()
  for (const name of ['catalog.json', 'index.yml']) {
    try { before.set(name, readFileSync(join(ROOT, name), 'utf8')) } catch { before.set(name, null) }
  }
  execFileSync(process.execPath, [join(ROOT, 'scripts/build-catalog.mjs')], { cwd: ROOT })
  for (const [name, old] of before) {
    let now = null
    try { now = readFileSync(join(ROOT, name), 'utf8') } catch { /* 没有就是没有 */ }
    if (old !== now) fail(`${name}: 与 src/ 不同步 —— 跑 node scripts/build-catalog.mjs 并提交`)
  }
}

// ---- 在线核对 ----
if (online) {
  for (const r of releases) {
    let manifest = null
    try {
      const fn = MANIFESTS[r.distro]
      if (fn) manifest = await fn(r)
    } catch (e) {
      warn(`${r.__rel}: 拿不到上游清单 (${e.message}) —— 跳过校验和比对`)
    }

    for (const { source, file, url } of resolve(r)) {
      let size = null
      try {
        size = await remoteSize(url)
      } catch (e) {
        fail(`${r.__rel}: ${source.id}/${file.id} 取不到 (${e.message})\n    ${url}`)
        continue
      }
      if (size !== file.size) {
        fail(`${r.__rel}: ${source.id}/${file.id} 大小对不上: 清单 ${file.size}, 实际 ${size}`)
      }
      if (manifest) {
        const upstream = manifest.get(file.path.split('/').pop())
        if (!upstream) warn(`${r.__rel}: 上游清单里没有 ${file.path}`)
        else if (upstream !== file.sha256) {
          fail(`${r.__rel}: ${file.id} 校验和与上游不一致\n    清单 ${file.sha256}\n    上游 ${upstream}`)
        }
      }
    }
  }
}

// ---- 报告 ----
for (const w of warnings) console.warn(`warn  ${w}`)
for (const p of problems) console.error(`FAIL  ${p}`)

const totalFiles = releases.reduce((n, r) => n + (r.files || []).length, 0)
console.log(`\n${releases.length} 个发行版, ${totalFiles} 个镜像文件, ${problems.length} 个问题, ${warnings.length} 个提醒`)
process.exit(problems.length ? 1 : 0)
