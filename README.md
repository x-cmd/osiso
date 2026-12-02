# osiso

**The catalog of distribution images.** Which distro, which release, which
architecture, which file, which mirror — with a China-region mirror for every
entry.

One YAML file per release under `src/`. That is the source of truth.
`catalog.json` is generated from it and is what programs read.

```yaml
# src/ubuntu/24.04.yml
id: ubuntu-24.04
distro: ubuntu
release: "24.04"
default: official        # where to download from, location unknown
cn-default: tuna         # where to download from, reader is in China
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

## Why it exists

Three things read this catalog, and they must never disagree:

| Consumer | Where |
| --- | --- |
| `x osiso` — the command line | [x-cmd/x-cmd](https://github.com/x-cmd/x-cmd) |
| the site — x-cmd.com/osiso | [osiso-dev/osiso](https://github.com/osiso-dev/osiso) |
| the desktop flasher | [osiso-dev/app](https://github.com/osiso-dev/app) |

One copy, three readers. There is no generated-from-something-else copy of the
image list anywhere, and there never should be.

## The China rule

Every release must have at least one source with `region: cn`, and `cn-default`
must point at it. `scripts/check.mjs` fails the build if one does not.

TUNA (Tsinghua University Open Source Mirror) is the first choice. It carries
Ubuntu, Debian, Fedora and OpenBSD. It does **not** carry FreeBSD, nor Debian's
CD archive, nor Ubuntu's arm64 images — those releases use another Chinese
mirror, and say so in the file's `note`.

## Layout

```
src/<distro>/<release>.yml   the source of truth — one file per release
catalog.json                 generated: the machine-readable catalog
index.yml                    generated: the distro index
scripts/
  build-catalog.mjs          src/**.yml  →  catalog.json + index.yml
  check.mjs                  validate the data and the rules
  sync.mjs                   refresh size/sha256 from the upstream manifests
  manifests.mjs              where each distro keeps its checksums
  lib.mjs                    shared helpers (URL templates, resolution)
```

## Using it

```sh
npm install
npm run build          # src/**.yml → catalog.json + index.yml
npm run check          # structure + rules + generated files up to date
npm run check:online   # …and every URL reachable, size and checksum match upstream
npm run sync           # pull fresh sizes and checksums from upstream
```

## Adding a release

See [CONTRIBUTING.md](CONTRIBUTING.md). The short version:

1. Add `src/<distro>/<release>.yml`.
2. At least one `region: cn` source. TUNA if it carries it.
3. `size` and `sha256` **from the upstream manifest** — `npm run sync` fetches them.
4. `npm run check:online` must pass.
5. `npm run build` and commit `catalog.json` with it.

## Machine-readable output

`catalog.json` is what the CLI, the site and the app read. Each release looks
like:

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

`url` is the default for the reader's region; `url-cn` is the Chinese mirror.
A consumer that knows where it is should pick `sources[].region`; one that does
not should use `url`.

## Related

- the site: <https://x-cmd.com/osiso/>
- the app: <https://github.com/osiso-dev/app>
- the design headquarters (private): <https://github.com/osiso-dev/mneme>

## License

MIT — see [LICENSE](LICENSE). The images themselves are **not** included here;
this repo only records where to get them and what their checksums are. Each
distribution keeps its own license and trademark.
