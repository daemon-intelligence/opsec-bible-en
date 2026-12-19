#!/usr/bin/env bash
# Fetches the original OPSEC Bible sources from the authors' Forgejo (onion) into src/.
# Needs a running Tor SOCKS proxy (default 127.0.0.1:9050).
#
#   tools/fetch-upstream.sh            # first run clones, later runs update
#   tools/fetch-upstream.sh --reset    # no network: only restore pristine sources in src/
#
# Shallow clones only (no history): the repositories are ~2 GB with history.
# The authors' own deploy script (Nowhere/blog-deploy) does the same: the main repo plus
# the docs/opsec, docs/productivity and docs/hacking submodules.
set -euo pipefail

ORIGIN="${ORIGIN:-http://gdatura24gtdy23lxd7ht3xzx6mi7mdlkabpvuefhrjn4t5jduviw5ad.onion/Nowhere/the-opsec-bible}"
BRANCH="${BRANCH:-main}"
PROXY="${TOR_PROXY:-socks5h://127.0.0.1:9050}"
cd "$(dirname "$0")/.."
# core.autocrlf=false: keep the authors' line endings whatever the global git settings (shell scripts
# offered for download must stay LF).
G=(git -c "http.proxy=$PROXY" -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=600 -c core.autocrlf=false)

if [ "${1:-}" = "--reset" ]; then
  [ -d src/.git ] || { echo "src/ not cloned yet"; exit 1; }
  git -C src reset -q --hard HEAD
  git -C src clean -qfdx
  git -C src submodule foreach --quiet 'git reset -q --hard && git clean -qfdx'
  echo "src/ restored to pristine upstream"
  exit 0
fi

if [ -d src/.git ]; then
  echo "Updating src/ from $ORIGIN"
  "${G[@]}" -C src fetch --depth 1 origin "$BRANCH"
  git -C src reset -q --hard FETCH_HEAD
  git -C src clean -qfdx
else
  echo "Cloning $ORIGIN into src/"
  rm -rf src
  "${G[@]}" clone --depth 1 --branch "$BRANCH" "$ORIGIN" src
fi

git -C src config core.autocrlf false
"${G[@]}" -C src submodule sync -q
"${G[@]}" -C src submodule update --init --remote --depth 1 --force
git -C src submodule foreach --quiet 'git config core.autocrlf false'
# Every run starts from pristine sources: the mirror changes are re-applied by tools/mirror-patch.mjs.
git -C src submodule foreach --quiet 'git reset -q --hard && git clean -qfdx'

echo "Upstream: $(git -C src rev-parse --short HEAD)"
git -C src submodule status
