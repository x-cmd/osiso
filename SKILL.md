---
name: osiso-catalog
description: The osiso catalog of distribution images — releases, architectures, image files, checksums and download mirrors (including China-region mirrors). Use when looking up which ISO to flash, where to download it from, or how to add a distribution, a release or a mirror to the catalog.
---

# osiso 镜像目录

这个仓是 osiso 生态的**唯一事实源**:哪个发行版、哪个版本、哪个架构、哪个镜像文件、
校验和是多少、去哪下(中国区另有源)。

- 源:`src/<发行版>/<版本>.yml` —— 人改的是这里
- 产物:`catalog.json` —— 程序读的是这里

## 1. 查

```sh
# 全部发行版
node -e "const c=require('./catalog.json');c.releases.forEach(r=>console.log(r.id,r.name.en,r['cn-default']))"

# 某个发行版的下载链接（中国区优先）
node -e "
const c=require('./catalog.json'),r=c.releases.find(x=>x.id==='ubuntu-24.04');
r.files.forEach(f=>console.log(f.id, f['url-cn']||f.url, f.sha256.slice(0,16)+'…'))"
```

`catalog.json` 里每个文件都有:

| 字段 | 是什么 |
| --- | --- |
| `urls.<source-id>` | 该源提供的完整 URL |
| `url` | 默认源(位置未知时) |
| `url-cn` | 中国区源的 URL |
| `size` / `sha256` | 字节数与校验和 |

**位置未知就用 `url`;知道读者在中国就用 `url-cn`;想按地区挑就按
`sources[].region` 选 `global` 还是 `cn`。**

## 2. 加一个发行版或版本

```sh
# 1. 写 src/<distro>/<release>.yml(字段见 CONTRIBUTING.md)
# 2. 抓上游的大小与校验和
node scripts/sync.mjs
# 3. 全量核对:每个 URL 可达、大小对得上、校验和与上游一致
node scripts/check.mjs --online
# 4. 重新生成 catalog.json / index.yml
node scripts/build-catalog.mjs
```

**两条硬规矩:**

1. **每个发行版必须有一个 `region: cn` 的源**,且 `cn-default` 指向它。
   TUNA 优先;它不收的发行版(FreeBSD、Debian 的 CD 归档、Ubuntu 的 arm64)
   用其他国内源,并在 `note` 里写明。
2. **校验和只能来自上游清单。** `scripts/manifests.mjs` 里已经认得三种格式:
   - `<sha256> *<file>` — Ubuntu
   - `<sha256>  <file>` — Debian
   - `SHA256 (<file>) = <hash>` — FreeBSD / OpenBSD / Fedora

   新发行版就在那儿加一个解析器。

## 3. 改镜像源

改 `sources[]` 里那一项的 `base` 即可 —— 文件清单是全局的,镜像站复制的是同一棵树,
文件名一样。

某个源不提供某个文件时,在文件上写 `carried-by: [official, tuna]` 明确列出。

## 4. 什么时候找 owner

- 一个发行版要不要收、镜像源要不要收 —— 判据在 [CONTRIBUTING.md](CONTRIBUTING.md),
  但**判断权在 owner**。
- 目录长什么样、跟别的仓怎么分 —— 总工部
  ([osiso-dev/mneme](https://github.com/osiso-dev/mneme)),那个仓是私有的,
  但公开仓的约定都写在各仓的 `AGENTS.md` 里。

## 5. 相关

- 站点:<https://x-cmd.com/osiso/> —— 文章库与镜像目录页
- 应用:<https://github.com/osiso-dev/app> —— 图形化烧录器
- 命令行:`x osiso`
