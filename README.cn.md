# osiso

**发行版镜像目录。** 哪个发行版、哪个版本、哪个架构、哪个镜像文件、去哪下载
（中国区另有源）、校验和是多少。

每个版本一个 YAML，放在 `src/` 下 —— 那是唯一事实源。
`catalog.json` 由它生成，程序读的是 `catalog.json`。

```yaml
# src/ubuntu/24.04.yml
id: ubuntu-24.04
distro: ubuntu
release: "24.04"
default: official        # 读者位置未知时从哪下
cn-default: tuna         # 读者在中国时从哪下
sources:
  - id: tuna
    region: cn
    base: https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/%{release}/
files:
  - id: desktop-amd64
    path: ubuntu-24.04.5.1-desktop-amd64.iso
    size: 6250332160
    sha256: 4da4a0c9035da8e68a59a838674f403f0a54472c78a83b4fb7f78d03588f85a7
```

## 为什么要有这个仓

三个东西读同一份目录，它们之间**不能有分歧**：

| 读它的 | 在哪 |
| --- | --- |
| `x osiso` 命令行 | [x-cmd/x-cmd](https://github.com/x-cmd/x-cmd) |
| 站点 —— x-cmd.com/osiso | [osiso-dev/osiso](https://github.com/osiso-dev/osiso) |
| 图形化烧录器 | [osiso-dev/app](https://github.com/osiso-dev/app) |

一份数据，三个读者。镜像清单在别处**没有第二份**，以后也不会有。

## 中国区的规矩

每个发行版必须至少有一个 `region: cn` 的源，且 `cn-default` 指向它。
`scripts/check.mjs` 会在没有时直接报错。

TUNA（清华大学开源软件镜像站）是首选，它有 Ubuntu、Debian、Fedora、OpenBSD。
它**没有** FreeBSD、没有 Debian 的 CD 归档、没有 Ubuntu 的 arm64 镜像 ——
那几条走别的国内源，并在文件的 `note` 里写明。

## 目录结构

```
src/<发行版>/<版本>.yml   唯一事实源 —— 一个版本一个文件
catalog.json              生成物：给程序读的完整目录
index.yml                 生成物：发行版索引
scripts/
  build-catalog.mjs       src/**.yml → catalog.json + index.yml
  check.mjs               校验数据与规则
  sync.mjs                从上游刷新大小与校验和
  manifests.mjs           各发行版的校验和清单在哪
  lib.mjs                 公共工具（模板展开、URL 解析、地区默认值）
```

## 用起来

```sh
npm install
npm run build          # src/**.yml → catalog.json + index.yml
npm run check          # 结构 + 规则 + 生成物是否最新
npm run check:online   # 再加上：每个 URL 可达、大小对得上、校验和与上游一致
npm run sync           # 从上游抓最新的大小与校验和
```

## 加一个发行版

见 [CONTRIBUTING.md](CONTRIBUTING.md)。简单说：

1. 加 `src/<发行版>/<版本>.yml`。
2. 至少一个 `region: cn` 的源 —— TUNA 有就用 TUNA。
3. `size` 与 `sha256` **取自上游清单** —— `npm run sync` 负责抓。
4. `npm run check:online` 必须过。
5. `npm run build`，把 `catalog.json` 一起提交。

## 给程序读的格式

`catalog.json` 是命令行、站点、应用都读的那份。每个版本长这样：

```json
{
  "id": "ubuntu-24.04",
  "distro": "ubuntu",
  "release": "24.04",
  "name": { "en": "…", "cn": "…", "ja": "…" },
  "default": "official",
  "cn-default": "tuna",
  "sources": [
    { "id": "official", "region": "global", "base": "https://releases.ubuntu.com/24.04/" },
    { "id": "tuna", "region": "cn", "base": "https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/24.04/" }
  ],
  "files": [
    {
      "id": "desktop-amd64",
      "size": 6250332160,
      "sha256": "4da4…",
      "urls": {
        "official": "https://releases.ubuntu.com/24.04/ubuntu-24.04.5.1-desktop-amd64.iso",
        "tuna": "https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/24.04/ubuntu-24.04.5.1-desktop-amd64.iso"
      },
      "url": "https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/24.04/ubuntu-24.04.5.1-desktop-amd64.iso",
      "url-cn": "https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/24.04/ubuntu-24.04.5.1-desktop-amd64.iso"
    }
  ]
}
```

`url` 是位置未知时的默认链接，`url-cn` 是中国区的链接。
知道读者在哪儿的，按 `sources[].region` 挑；不知道的，用 `url`。

## 相关

- 站点：<https://x-cmd.com/osiso/>
- 应用：<https://github.com/osiso-dev/app>
- 总工部（私有）：<https://github.com/osiso-dev/mneme>

## 许可

MIT，见 [LICENSE](LICENSE)。**本仓不含镜像文件本身** —— 只记录去哪下、
校验和是多少。各发行版与商标归各自权利人。
