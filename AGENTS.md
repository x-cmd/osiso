# AGENTS.md — osiso catalog

This repo is the **single source of truth** for the osiso ecosystem's image
catalog: which distribution, which release, which architecture, which file,
which mirror, and the checksum that proves it is intact.

Three programs read it and must never disagree:

| Consumer | Repo |
| --- | --- |
| `x osiso` command line | [x-cmd/x-cmd](https://github.com/x-cmd/x-cmd) |
| the site at x-cmd.com/osiso | [osiso-dev/osiso](https://github.com/osiso-dev/osiso) |
| the desktop flasher | [osiso-dev/app](https://github.com/osiso-dev/app) |

The cross-repo map lives in the private headquarters:
[osiso-dev/mneme](https://github.com/osiso-dev/mneme).

## The rules that matter

1. **One copy.** The image list lives here and nowhere else. Do not copy it
   into the site repo or the app repo — a copy is a fork, and the three
   consumers will drift.
2. **YAML is the source; `catalog.json` is the output.** Edit
   `src/**.yml`, then run `npm run build` and commit `catalog.json` and
   `index.yml` with it. `check.mjs` fails if they are stale.
3. **Every release needs a Chinese mirror.** At least one source with
   `region: cn`, and `cn-default` pointing at it. `check.mjs` enforces this.
4. **Checksums come from upstream, never from memory.** `npm run sync` reads the
   distribution's own manifest. A hand-typed checksum is a bug.
5. **Record the point release.** A base release directory keeps rolling
   (`24.04` holds `24.04.3`, `24.04.4`, `24.04.5`, `24.04.5.1`). The point
   release goes in the file's `version` and its `path`.

## Commands

```sh
npm install
npm run build          # src/**.yml → catalog.json + index.yml
npm run check          # structure, rules, generated files up to date
npm run check:online   # …plus every URL reachable, size and checksum vs upstream
npm run sync           # refresh size/sha256 from the upstream manifests
```

`check.mjs --online` is the real gate. It fetches each distribution's
checksum manifest, HEADs every URL we publish, and compares. Run it before
you commit anything that changes a URL, a size or a checksum.

## Layout

```
src/<distro>/<release>.yml    the source of truth
catalog.json                  generated — what programs read
index.yml                     generated — the distro index
scripts/
  lib.mjs                     helpers: templates, URL resolution, region defaults
  manifests.mjs               where each distro keeps its checksums
  build-catalog.mjs           generate catalog.json + index.yml
  check.mjs                   validate
  sync.mjs                    refresh from upstream
```

## Adding a release

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full procedure. In short:

1. Write `src/<distro>/<release>.yml`.
2. Give it at least one `region: cn` source. TUNA first — it carries Ubuntu,
   Debian, Fedora and OpenBSD. It does **not** carry FreeBSD, Debian's CD
   archive or Ubuntu's arm64 images; those use another Chinese mirror and say
   so in `note`.
3. `npm run sync` to fill in `size` and `sha256` from upstream.
4. `npm run check:online` must pass.
5. `npm run build`, and commit `src/`, `catalog.json` and `index.yml` together.

## Adding a new distribution

Also add a manifest reader to `scripts/manifests.mjs`. Three formats cover
almost everything:

- `<sha256> *<file>` — Ubuntu
- `<sha256>  <file>` — Debian
- `SHA256 (<file>) = <hash>` — FreeBSD, OpenBSD, Fedora

## Conventions

- `README.md` (English) + `README.cn.md` (Chinese).
- `AGENTS.md` and `CONTRIBUTING.md` are single-file, English.
- Names of files, sources and releases are localized in `en`, `cn`, `ja`.
- Commit messages in English, describing **what changed**.
- One logical change per commit — one release, or one mirror.

## Do not

- Do not edit `catalog.json` or `index.yml` by hand.
- Do not add a release without a Chinese mirror.
- Do not put a checksum that did not come from an upstream manifest.
- Do not add a release to a second repo.

## See also

- [CONTRIBUTING.md](CONTRIBUTING.md) — the full procedure and the field spec.
- [SKILL.md](SKILL.md) — the agent recipe.
- [osiso-dev/mneme](https://github.com/osiso-dev/mneme) — the ecosystem map.
