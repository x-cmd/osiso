// 各发行版的上游校验和清单。
// 规矩：校验和只从这里来。手打的一律不信。

import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { expand } from './lib.mjs'

const UA = 'osiso-catalog/1.0 (+https://x-cmd.com/osiso)'

/**
 * 用 node:http 拿响应,不用 fetch。
 *
 * fetch(undici)的**连接超时只有 10 秒**,到国外站点上经常连不上 ——
 * 实测 dl.fedoraproject.org 用 curl 秒回 200,fetch 却 CONNECT_TIMEOUT。
 * core http 的超时能自己定,重定向也能跟。
 */
function rawRequest(url, { method = 'GET', timeout = 90_000, redirects = 5 } = {}) {
  return new Promise((resolve, reject) => {
    const doOne = (u, left) => {
      const mod = u.startsWith('http:') ? httpRequest : httpsRequest
      const req = mod(u, { method, headers: { 'user-agent': UA }, timeout }, (res) => {
        const status = res.statusCode || 0
        const loc = res.headers.location
        if (status >= 300 && status < 400 && loc && left > 0) {
          res.resume()
          doOne(new URL(loc, u).toString(), left - 1)
          return
        }
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => resolve({
          status,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        }))
      })
      req.on('timeout', () => req.destroy(new Error(`超时 ${url}`)))
      req.on('error', reject)
      req.end()
    }
    doOne(url, redirects)
  })
}

/** 拿文本;失败重试三次 —— 国外站点偶尔连不上。 */
async function fetchText(url, tries = 3) {
  let last = null
  for (let i = 0; i < tries; i++) {
    try {
      const r = await rawRequest(url)
      if (r.status < 200 || r.status >= 300) throw new Error(`${r.status} ${url}`)
      return r.body
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)))
    }
  }
  throw last
}

/** 把源里的 base 模板展开成真实 URL */
function baseOf(release, id) {
  const src = release.sources.find((s) => s.id === id)
  if (!src) throw new Error('没有这个源: ' + id)
  return expand(src.base, { release: release.release, version: release.release, arch: release.arch?.[0] })
}

async function text(url) {
  return fetchText(url)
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
  const r = await rawRequest(url, { method: 'HEAD' })
  if (r.status < 200 || r.status >= 300) throw new Error(`${r.status} ${url}`)
  const len = r.headers['content-length']
  return len ? Number(len) : null
}
