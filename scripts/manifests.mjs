// 各发行版的上游校验和清单。
// 规矩：校验和只从这里来。手打的一律不信。

import { expand } from './lib.mjs'

const UA = 'osiso-catalog/1.0 (+https://x-cmd.com/osiso)'

/** 把源里的 base 模板展开成真实 URL */
function baseOf(release, id) {
  const src = release.sources.find((s) => s.id === id)
  if (!src) throw new Error('没有这个源: ' + id)
  return expand(src.base, { release: release.release, version: release.release, arch: release.arch?.[0] })
}

async function text(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.text()
}

/** 解析 `<sha256> *<file>` (Ubuntu 风格) 与 `<sha256>  <file>` (Debian 风格) */
function parseSha256sums(body) {
  const map = new Map()
  for (const line of body.split('\n')) {
    const m = line.match(/^([0-9a-f]{64})\s+[* ]?(.+?)\s*$/)
    if (m) map.set(m[2].split('/').pop(), m[1])
  }
  return map
}

/** 解析 `SHA256 (<file>) = <hash>` (FreeBSD / OpenBSD / Fedora 风格) */
function parseSigned(body) {
  const map = new Map()
  for (const line of body.split('\n')) {
    const m = line.match(/^SHA256\s*\((.+?)\)\s*=\s*([0-9a-f]{64})\s*$/)
    if (m) map.set(m[1].split('/').pop(), m[2])
  }
  return map
}

/**
 * 每个发行版怎么找它的上游清单。
 * 返回 Map<文件名, sha256>
 */
export const MANIFESTS = {
  async ubuntu(release) {
    const map = new Map()
    const rel = release.release
    for (const url of [
      `https://releases.ubuntu.com/${rel}/SHA256SUMS`,
      `https://cdimage.ubuntu.com/releases/${rel}/release/SHA256SUMS`,
    ]) {
      try {
        for (const [k, v] of parseSha256sums(await text(url))) map.set(k, v)
      } catch { /* 这一份没有就跳过，arm64 可能还没出 */ }
    }
    return map
  },

  async debian(release) {
    return parseSha256sums(await text(baseOf(release, 'official') + 'SHA256SUMS'))
  },

  async fedora(release) {
    const base = baseOf(release, 'official')
    const listing = await text(base)
    // 目录里的校验和文件带构建号：Fedora-Workstation-45-1.4-x86_64-CHECKSUM
    const m = listing.match(/href="([^"]*-CHECKSUM)"/)
    if (!m) throw new Error('找不到 CHECKSUM 文件: ' + base)
    return parseSigned(await text(base + m[1]))
  },

  async freebsd(release) {
    const base = baseOf(release, 'official')
    const arch = release.arch[0]
    const name = `CHECKSUM.SHA256-FreeBSD-${release.release}-RELEASE-${arch}`
    return parseSigned(await text(base + name))
  },

  async openbsd(release) {
    const arch = release.arch[0]
    return parseSigned(await text(baseOf(release, 'official') + arch + '/SHA256'))
  },
}

/** 文件大小：HEAD 一下 */
export async function remoteSize(url) {
  const res = await fetch(url, { method: 'HEAD', headers: { 'user-agent': UA } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const len = res.headers.get('content-length')
  return len ? Number(len) : null
}
