#!/usr/bin/env node
// 从 src/**.yml 生成机器可读的 catalog.json 与人看的 index.yml。
// 源在 YAML，产物在这里 —— 改数据改 YAML，然后跑这个。

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, loadAll, fileUrl } from './lib.mjs'

const releases = loadAll()

// ---- catalog.json：给 x osiso / 站点 / app 用的完整数据 -------------------
const catalog = {
  generated_by: 'scripts/build-catalog.mjs',
  // 不要手改这个文件 —— 它由 src/**.yml 生成
  releases: releases.map((r) => {
    const files = (r.files || []).map((f) => {
      // **每个文件单独算 URL** —— 不能整个发行版算一次就套用:
      // 同一发行版里每个文件的 path 不同,URL 也就不同。
      // (曾经在这儿算错 —— 只算了第一个文件的 URL 就套给全发行版,
      //  结果除首个文件外全部指向首个文件的地址。)
      const carried = f['carried-by'] || (r.sources || []).map((s) => s.id)
      const perSource = {}
      for (const sid of carried) {
        const source = (r.sources || []).find((s) => s.id === sid)
        if (!source) continue
        perSource[sid] = fileUrl(source, f, r)
      }
      return {
        id: f.id,
        name: f.name,
        version: f.version,
        arch: f.arch,
        path: f.path,
        size: f.size,
        sha256: f.sha256,
        'carried-by': carried,
        urls: perSource,
        url: perSource[r['cn-default']] || perSource[r.default] || Object.values(perSource)[0],
        'url-cn': perSource[r['cn-default']] || null,
      }
    })
    const sources = (r.sources || []).map((s) => ({
      id: s.id,
      region: s.region,
      name: s.name,
      base: s.base,
      bases: s.bases,
      note: s.note,
    }))
    return {
      id: r.id,
      distro: r.distro,
      release: r.release,
      name: r.name,
      codename: r.codename,
      released: r.released,
      eol: r.eol,
      homepage: r.homepage,
      arch: r.arch,
      default: r.default,
      'cn-default': r['cn-default'],
      note: r.note,
      sources,
      files,
    }
  }),
}

writeFileSync(join(ROOT, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n')

// ---- index.yml：发行版目录（给人看） --------------------------------------
const byDistro = new Map()
for (const r of releases) {
  if (!byDistro.has(r.distro)) byDistro.set(r.distro, [])
  byDistro.get(r.distro).push(r)
}

const lines = [
  '# 发行版索引 —— 由 scripts/build-catalog.mjs 从 src/**.yml 生成。',
  '# 不要手改:改 src/ 下的 YAML,然后重新生成。',
  '',
  'distros:',
]
for (const [distro, rs] of [...byDistro].sort()) {
  const newest = rs[0]
  lines.push(`  ${distro}:`)
  lines.push(`    name: ${JSON.stringify(newest.name)}`)
  lines.push(`    homepage: ${newest.homepage}`)
  lines.push(`    releases:`)
  for (const r of rs) {
    lines.push(`      - id: ${r.id}`)
    lines.push(`        release: ${JSON.stringify(r.release)}`)
    lines.push(`        files: ${(r.files || []).length}`)
    lines.push(`        cn-source: ${r['cn-default']}`)
  }
}
lines.push('')

writeFileSync(join(ROOT, 'index.yml'), lines.join('\n'))

const totalFiles = releases.reduce((n, r) => n + (r.files || []).length, 0)
console.log(`catalog.json: ${releases.length} 个发行版, ${totalFiles} 个镜像文件`)
console.log(`index.yml:    ${byDistro.size} 个发行版`)
