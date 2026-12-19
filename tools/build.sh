#!/usr/bin/env bash
# Builds the mirror from the authors' sources into _site/ — the same steps in CI and on your own
# Linux computer.
#
#   bash tools/build.sh
#
# Needs Git, Node.js, Python 3 and a running Tor. Settings (environment variables):
#   TOR_PROXY   SOCKS proxy, default socks5h://127.0.0.1:9050 (Tor Browser: socks5h://127.0.0.1:9150)
#   PYTHON      Python interpreter, default: .venv/bin/python (tools/setup-python.sh),
#               otherwise python3
#   SKIP_PIP=1  do not install the MkDocs packages (src/requirements.txt, versions pinned in tools/constraints.txt)
#   ALLOW_SHRINK=1  publish even if upstream lost more than 10% of its pages (see tools/verify.mjs)
#   SITE_URL, ZIP_URL, RELEASES_URL, GITHUB_REPOSITORY  where the mirror is published (tools/mirror-patch.mjs)
#
# Steps: wait until the authors' Forgejo answers over Tor → keep the previous sources for comparison →
# fetch (3 attempts) → list changed articles (tools/changes.mjs) → apply this mirror's changes
# (tools/mirror-patch.mjs) → mkdocs build → check the result (tools/verify.mjs).
# Any failure stops the script before _site/ is replaced by something broken or incomplete.
set -euo pipefail
cd "$(dirname "$0")/.."

export TOR_PROXY="${TOR_PROXY:-socks5h://127.0.0.1:9050}"
# Plugins print long "MkDocs 2 / end of life" notices on every build; they change nothing in the output.
export NO_MKDOCS_2_WARNING=1 DISABLE_MKDOCS_2_WARNING=true
ORIGIN_HOST="http://gdatura24gtdy23lxd7ht3xzx6mi7mdlkabpvuefhrjn4t5jduviw5ad.onion/"

if [ -z "${PYTHON:-}" ]; then
  if [ -x .venv/bin/python ]; then PYTHON="$(pwd)/.venv/bin/python"; else PYTHON=python3; fi
fi
"$PYTHON" -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>/dev/null \
  || { echo "build: Python 3.9+ not found (bash tools/setup-python.sh, or set PYTHON=/path/to/python)"; exit 1; }

echo "== Waiting for the authors' Forgejo over Tor ($TOR_PROXY)"
socks="${TOR_PROXY#*://}"
ok=
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 --socks5-hostname "$socks" "$ORIGIN_HOST" || true)
  if [ "$code" = 200 ]; then ok=1; break; fi
  echo "  not yet ($i/30, got '$code')"; sleep 10
done
[ -n "$ok" ] || { echo "build: the authors' Forgejo is not reachable over Tor; nothing changed"; exit 1; }

echo "== Previous sources (for comparison)"
if [ -d src/.git ]; then bash tools/fetch-upstream.sh --reset; fi
node tools/changes.mjs --snapshot

echo "== Fetching upstream sources"
for i in 1 2 3; do
  if bash tools/fetch-upstream.sh; then break; fi
  [ "$i" = 3 ] && { echo "build: fetching failed 3 times"; exit 1; }
  echo "  fetch failed, retrying in 60 s ($i/3)"; sleep 60
done

echo "== Changed articles"
node tools/changes.mjs

if [ -z "${SKIP_PIP:-}" ]; then
  echo "== MkDocs and plugins"
  "$PYTHON" -m pip install -q --disable-pip-version-check --no-warn-script-location -r src/requirements.txt -c tools/constraints.txt
fi

echo "== Mirror changes"
node tools/mirror-patch.mjs

echo "== Building the site"
rm -rf _site.new
(cd src && "$PYTHON" -m mkdocs build -q -d ../_site.new)
node tools/verify.mjs _site.new
rm -rf _site
mv _site.new _site
echo "== Done: _site/ ($(du -sh _site | cut -f1))"
