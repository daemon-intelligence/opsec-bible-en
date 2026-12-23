# The OPSEC Bible — English mirror

[![Mirror](https://github.com/daemon-intelligence/opsec-bible-en/actions/workflows/mirror.yml/badge.svg)](https://github.com/daemon-intelligence/opsec-bible-en/actions/workflows/mirror.yml)
[![Content updated](https://img.shields.io/github/release-date/daemon-intelligence/opsec-bible-en?label=content%20updated)](https://github.com/daemon-intelligence/opsec-bible-en/releases/latest)

The first badge shows whether the last daily sync succeeded; the second, when the authors last
changed something (the date of the latest release). The commit date of this repository only reflects
changes to the build scripts: the content itself is published to GitHub Pages and to releases, never
committed here. Every page of the site shows the date of its last sync in the top banner.

An unofficial, automatically updated mirror of **The OPSEC Bible** by nihilist and contributors.

- **Original (Tor):** `http://opbible7nans45sg33cbyeiwqmlp5fu7lklu6jd6f3mivrjeqadco5yd.onion/`
- **Original license:** [CC0 1.0 — No Rights Reserved](https://creativecommons.org/publicdomain/zero/1.0/) (public domain)
- **Updates:** once a day the site is rebuilt from the authors' own sources (their Forgejo in Tor),
  the same way their [instructions for running your own instance](https://daemon-intelligence.github.io/opsec-bible-en/opsec/run-the-blog/index.html)
  describe it.

This mirror exists for preservation and easier access. It is **not affiliated** with the original
authors; in case of any discrepancy, the original site prevails. The companion Russian translation
lives in a separate repository:
[daemon-intelligence/opsec-bible-ru](https://github.com/daemon-intelligence/opsec-bible-ru).

## Read online

- GitHub Pages: <https://daemon-intelligence.github.io/opsec-bible-en/>

## Download for offline reading

1. Download `site-en.zip` from the
   [latest release](https://github.com/daemon-intelligence/opsec-bible-en/releases/latest)
   ([direct link](https://github.com/daemon-intelligence/opsec-bible-en/releases/latest/download/site-en.zip)).
   A new release appears automatically whenever the authors change something.
2. Optionally verify it against the SHA-256 in the release notes:
   `sha256sum site-en.zip` (Linux/macOS) or `Get-FileHash site-en.zip` (PowerShell).
3. Extract it and open `site-en/index.html` in your browser. Everything works without internet,
   including search.

## How it works

`.github/workflows/mirror.yml` runs daily (and on demand):

1. starts Tor on the GitHub runner;
2. runs `tools/build.sh` — the same script you can run yourself (below):
   `tools/fetch-upstream.sh` fetches `Nowhere/the-opsec-bible` and its `docs/opsec`,
   `docs/productivity` and `docs/hacking` submodules from the authors' Forgejo (shallow, cached
   between runs, so only changes are downloaded);
   `tools/mirror-patch.mjs` applies this mirror's changes (below), the site is built with the
   authors' own MkDocs configuration (`mkdocs build`) and `tools/verify.mjs` checks it: main pages
   and search present, no sudden loss of pages (a half-fetched source), the two excluded articles are
   only notices, no paths that differ only by letter case;
3. it is published to GitHub Pages; if the content changed, `tools/release.sh` attaches a new
   `site-en.zip` to a release;
4. if the authors changed articles, `tools/changes.mjs` lists them and the run opens an
   **"Upstream changes"** issue (label `upstream`) with links to the changed pages; the full Markdown
   diff is attached to the release as `changes.diff`. The Russian translation is updated by hand from
   these changes.

If the authors' site is unreachable or any check fails, the run stops and the last published version
stays online.

## What is changed compared to the original

- **Two articles are not reproduced.** In their place is a short notice that links to the original
  page in Tor:
  - `opsec/genesis-market-fed/` — contains a concrete operational plan for covertly travelling to
    join a terrorist organisation;
  - `opsec/black-hat-hacking-sensitive-vm/` — a step-by-step guide to unauthorized intrusion into
    third-party systems plus anti-forensics.

  These are actionable instructions for serious crimes, so this mirror does not re-publish them.
  The exclusion is strict: if the articles move or reappear elsewhere, the build stops instead of
  publishing them.
- **Announcement line** on every page: unofficial mirror, link to the original and to this repository,
  date of the last sync.
- **Links from the domain root** (`/tags/…`, `/assets/the-offline-opsec-bible.zip`) break when the
  site is served from a sub-folder, as on GitHub Pages: tag links are made relative, and the
  "Read offline" page downloads this mirror's `site-en.zip` (with a note pointing to the authors'
  archive in Tor).
- `site_url` is this mirror's address.
- Redirects whose old address differs from an article only by letter case
  (`opsec/simplex-duress-mechanism/` → `opsec/simpleX-duress-mechanism/`) are dropped: on Windows and
  macOS both are the same folder and the redirect would overwrite the article.
- **Tab indentation in `mkdocs.yml`** (YAML forbids it, and MkDocs then refuses to build at all) is
  replaced by the indentation of the previous line.
- **Tags with a colon** in an article's header (`- Productivity: Self-education`) are put in quotes:
  without them YAML reads the tag as a key and value, and MkDocs refuses to build.

Everything else — text, images, menus, search, the theme — is the authors' own build. All content is
public domain (CC0), so you can copy, modify and redistribute it.

## Build locally

The same build runs in CI and on your own Linux computer. You need Git, Node.js, Python 3 and Tor
(the `tor` service on port 9050, or Tor Browser running, port 9150). Run `bash tools/setup-python.sh`
once: it creates `.venv/` (not in git) with the pinned MkDocs packages, and `tools/build.sh` uses it.

```bash
bash tools/build.sh
```

With Tor Browser: `TOR_PROXY=socks5h://127.0.0.1:9150 bash tools/build.sh`. The result is `_site/`;
open `_site/index.html` or serve the folder with any static web server. The first run downloads the
sources (about 850 MB), later runs only the changes. `tools/fetch-upstream.sh --reset` restores
pristine sources without network access.

To publish somewhere other than GitHub Pages, set `SITE_URL` (the site address, ending with `/`),
`ZIP_URL` and `RELEASES_URL` (where the offline archive is offered) before running the build.
