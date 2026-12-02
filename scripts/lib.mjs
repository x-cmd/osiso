// 共享工具：读 YAML、解析模板、算下载 URL。
// 三方消费者（x osiso / 站点 Worker / app）都只认 catalog.json ——
// YAML 是给人改的，JSON 是给机器读的。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const SRC = join(ROOT, 'src')

/** 遍历 src/ 下所有发行版 YAML，返回 [{ rel, abs }] */
export function listReleaseFiles() {
  const out = []
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name)
      if (statSync(abs).isDirectory()) walk(abs)
      else if (name.endsWith('.yml')) out.push({ rel: relative(SRC, abs), abs })
    }
  }
  walk(SRC)
  return out
}

/** 读一个发行版文件 */
export function loadRelease(abs) {
  return parse(readFileSync(abs, 'utf8'))
}

/** 读全部发行版，按 distro 分组 */
export function loadAll() {
  const releases = []
  for (const { rel, abs } of listReleaseFiles()) {
    const doc = loadRelease(abs)
    doc.__rel = rel
    releases.push(doc)
  }
  return releases
}

/** 源在这个架构下的 base；没有专门的就用默认 base */
export function baseFor(source, arch) {
  return (source.bases && source.bases[arch]) || source.base
}

/** 展开模板占位符 */
export function expand(tpl, { release, version, arch }) {
  return String(tpl)
    .replaceAll('%{release}', release ?? '')
    .replaceAll('%{version}', version ?? '')
    .replaceAll('%{point}', version ?? '')
    .replaceAll('%{arch}', arch ?? '')
}

/**
 * 某个文件在某个源下的完整 URL。
 * 文件的 path 是相对 base 的；base 由架构决定。
 */
export function fileUrl(source, file, release) {
  const arch = file.arch && file.arch[0]
  const base = expand(baseFor(source, arch), { release: release.release, version: file.version, arch })
  return base.replace(/\/+$/, '') + '/' + file.path.replace(/^\/+/, '')
}

/** 一个发行版里，所有 (源 × 文件) 的组合 */
export function resolve(release) {
  const sources = new Map(release.sources.map((s) => [s.id, s]))
  const out = []
  for (const file of release.files || []) {
    for (const sid of file['carried-by'] || (release.sources || []).map((s) => s.id)) {
      const source = sources.get(sid)
      if (!source) continue
      out.push({ source, file, url: fileUrl(source, file, release) })
    }
  }
  return out
}

/** 某个发行版在指定地区应该用哪个源 */
export function defaultSource(release, region) {
  const id = region === 'cn' ? release['cn-default'] : release.default
  return (release.sources || []).find((s) => s.id === id) || null
}

/** 给用户看的直链：默认源 → 文件 */
export function preferredUrl(release, file, region = 'global') {
  const src = defaultSource(release, region)
  if (!src) return null
  return fileUrl(src, file, release)
}
