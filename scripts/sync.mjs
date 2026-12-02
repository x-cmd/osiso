#!/usr/bin/env node
// 从上游刷新 size 与 sha256，并重新生成 catalog.json / index.yml。
//
//   node scripts/sync.mjs              # 全部
//   node scripts/sync.mjs ubuntu/24.04 # 只同步一个（按 src/ 下的相对路径）
//
// 只改 YAML 里的 size 与 sha256 两行，别的行一个都不动 —— 格式与注释保持原样。

import { readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT, SRC, listReleaseFiles, loadRelease, resolve } from './lib.mjs'
import { MANIFESTS, remoteSize } from './manifests.mjs'

const only = process.argv[2]
const all = listReleaseFiles()
const targets = all.filter((f) => !only || f.rel === only)

if (!targets.length) {
  console.error(`没有匹配的文件: ${only}`)
  process.exit(1)
}

/** 在 YAML 文本里，定位某个文件块，改它的 size / sha256 两行 */
function patchFile(text, fileId, { size, sha256 }) {
  const lines = text.split('\n')
  let inBlock = false
  let changed = false
  for (let i = 0; i < lines.length; i++) {
    const idLine = lines[i].match(/^(\s*)-\s+id:\s*(\S+)\s*$/)
    if (idLine) {
      inBlock = idLine[2] === fileId
    } else if (inBlock && /^\s{0,2}\S/.test(lines[i])) {
      // 下一个顶层键 —— 文件块结束
      inBlock = false
    }
    if (!inBlock) continue
    if (size != null) {
      const m = lines[i].match(/^(\s*size:\s*)(\S+)\s*$/)
      if (m && m[2] !== String(size)) { lines[i] = m[1] + size; changed = true }
    }
    if (sha256) {
      const m = lines[i].match(/^(\s*sha256:\s*)(\S+)\s*$/)
      if (m && m[2] !== sha256) { lines[i] = m[1] + sha256; changed = true }
    }
  }
  return { text: lines.join('\n'), changed }
}

for (const { rel, abs } of targets) {
  const release = loadRelease(abs)
  console.log(`\n=== ${rel} ===`)

  let manifest = new Map()
  const fn = MANIFESTS[release.distro]
  if (!fn) {
    console.log(`  跳过: 不认识 ${release.distro} 的清单格式`)
    continue
  }
  try {
    manifest = await fn(release)
  } catch (e) {
    console.log(`  跳过: 拿不到上游清单 (${e.message})`)
    continue
  }

  let text = readFileSync(abs, 'utf8')
  let dirty = false

  for (const { source, file, url } of resolve(release)) {
    const base = file.path.split('/').pop()
    const upstream = manifest.get(base)
    if (!upstream) {
      console.log(`  ? ${file.id}: 上游清单里没有 ${base} —— 保留原值`)
      continue
    }
    let size = file.size
    try {
      size = await remoteSize(url)
    } catch (e) {
      console.log(`  ? ${file.id}: 取不到大小 (${e.message}) —— 保留原值`)
    }
    const r = patchFile(text, file.id, { size, sha256: upstream })
    text = r.text
    if (r.changed) {
      dirty = true
      console.log(`  ~ ${file.id}: size ${file.size} → ${size}, sha256 → ${upstream.slice(0, 16)}…`)
    } else {
      console.log(`  = ${file.id}: 已是最新`)
    }
  }

  if (dirty) {
    writeFileSync(abs, text)
    console.log(`  → 已更新 ${relative(ROOT, abs)}`)
  }
}

// 重新生成
execFileSync(process.execPath, [join(ROOT, 'scripts/build-catalog.mjs')], { cwd: ROOT })
console.log('\ncatalog.json / index.yml 已重新生成')
