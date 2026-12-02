# Contributing to the osiso catalog

Thank you for adding a distribution, a release or a mirror. This file is the
whole procedure — you should not need to ask us anything.

## The shape of a release file

One file per release: `src/<distro>/<release>.yml`.

```yaml
id: ubuntu-24.04          # stable slug, unique across the catalog
distro: ubuntu
release: "24.04"          # the base release (the directory name upstream)
name:                     # localized display name
  en: Ubuntu 24.04 LTS (Noble Numbat)
  cn: Ubuntu 24.04 LTS (Noble Numbat)
  ja: Ubuntu 24.04 LTS (Noble Numbat)
codename: noble
released: "2024-04-25"
eol: "2029-04-25"
homepage: https://ubuntu.com/
arch: [amd64, arm64]
default: official         # the source to use when the reader's region is unknown
cn-default: tuna          # the source to use when the reader is in China

sources:
  - id: official
    region: global        # `global` or `cn`
    name: { en: …, cn: …, ja: … }
    base: https://releases.ubuntu.com/%{release}/
    bases:                # optional: per-architecture overrides
      arm64: https://cdimage.ubuntu.com/releases/%{release}/release/
  - id: tuna
    region: cn
    name: { en: …, cn: …, ja: … }
    base: https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/%{release}/
    note: 与官方共用同一份 SHA256SUMS

files:
  - id: desktop-amd64
    name: { en: …, cn: …, ja: … }
    version: "24.04.5.1"  # the point release, as it appears in the filename
    arch: [amd64]
    path: ubuntu-24.04.5.1-desktop-amd64.iso   # relative to a source's base
    size: 6250332160
    sha256: 4da4a0c9035da8e68a59a838674f403f0a54472c78a83b4fb7f78d03588f85a7
    carried-by: [official, tuna]   # optional: which sources actually serve it
```

### The rules

1. **A release without a Chinese mirror is not finished.** At least one source
   with `region: cn`, and `cn-default` pointing at it. `check.mjs` enforces it.
2. **`size` and `sha256` come from the upstream manifest.** Never from memory,
   never from a download page. `npm run sync` fetches them.
3. **`release` and the point release are different things.** Ubuntu keeps
   `24.04.3`, `24.04.4`, `24.04.5` and `24.04.5.1` side by side in one
   directory; the point release goes in the file's `version` and in its
   `path`. FreeBSD 15.2 was still an RC while 15.1 was the released one.
4. **Files are global, mirrors only contribute a base.** A mirror reproduces the
   same file tree under a different root, so the file list is written once and
   each source says where that tree lives. If a mirror does not carry a
   particular file, say so with `carried-by`.
5. **`base` must end with a `/`.** `path` is joined to it.
6. **All three names, in all three languages.** `en`, `cn`, `ja`.

### Template placeholders

`%{release}`, `%{version}`, `%{arch}` are expanded by the consumer. In practice
`base` uses `%{release}` and `path` carries the concrete filename.

## Adding a mirror

A mirror is a `sources[]` entry. Before you add one:

1. Check it actually carries the files you are claiming. `check.mjs --online`
   HEADs every URL — a mirror that lies about its contents gets caught.
2. Give it `region: cn` if it is in China, `region: global` otherwise.
3. If it is a Chinese mirror that is not TUNA, say why in `note` (TUNA does not
   carry FreeBSD; that is a fact worth recording).

Do not add a mirror that is slower than the one already there for the same
files. Two sources per region is plenty.

## Adding a distribution

1. Find the upstream's checksum manifest and add an entry to
   `scripts/manifests.mjs` so `sync.mjs` and `check.mjs --online` can read it.
   The parsers there cover the three common formats:
   - `<sha256> *<file>` — Ubuntu
   - `<sha256>  <file>` — Debian
   - `SHA256 (<file>) = <hash>` — FreeBSD, OpenBSD, Fedora
2. Add `src/<distro>/<release>.yml`.
3. Find a Chinese mirror that carries it. TUNA first:
   `https://mirrors.tuna.tsinghua.edu.cn/<distro>/…`
4. `npm run sync && npm run check:online && npm run build`.
5. Commit `src/`, `catalog.json` and `index.yml` together.

## The procedure

```sh
npm install
npm run sync            # fetch sizes and checksums from upstream
npm run check:online    # every URL reachable, every checksum matches upstream
npm run build           # regenerate catalog.json and index.yml
git add src catalog.json index.yml
git commit -m "catalog: add <distro> <release>"
```

Then open a pull request. CI runs `npm run check`; the `--online` variant runs
too when the upstream hosts are reachable.

## What a good pull request looks like

- One logical change per pull request — one release, or one mirror for an
  existing release.
- The commit message says **what changed**, not why you decided to.
- If you fixed a checksum because it was stale, say which upstream manifest you
  read it from.
- If a mirror went away, remove it rather than leaving a dead source — the
  `--online` check would fail it anyway.

## Things that will be rejected

- A checksum that does not match the upstream manifest.
- A release with no Chinese mirror.
- A second copy of the image list somewhere else (a site repo, an app repo).
  The catalog has exactly one home.
- An edited `catalog.json` by hand. It is generated; `check.mjs` will notice.
