#!/usr/bin/env bash
# Creates a private Python environment with MkDocs and the plugins in .venv/ (not in git), so
# tools/build.sh works without installing packages system-wide (Debian and Ubuntu forbid `pip install`
# into the system Python). Run once:
#
#   bash tools/setup-python.sh            # first install
#   bash tools/setup-python.sh --force    # reinstall from scratch (e.g. after tools/constraints.txt changed)
#
# Uses the system python3. If its venv module has no pip (Debian without the python3-venv package),
# pip is bootstrapped from bootstrap.pypa.io instead. The package list comes from the authors'
# src/requirements.txt (run tools/fetch-upstream.sh first), or, before the first fetch, from
# tools/constraints.txt itself. tools/build.sh picks up .venv/bin/python automatically.
set -euo pipefail
cd "$(dirname "$0")/.."

DIR=.venv
SYS_PY="${PYTHON:-python3}"
"$SYS_PY" -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>/dev/null \
  || { echo "setup-python: Python 3.9+ not found (install python3 or set PYTHON=/path/to/python)"; exit 1; }

if [ "${1:-}" = "--force" ]; then rm -rf "$DIR"; fi
if [ ! -x "$DIR/bin/python" ]; then
  echo "Creating $DIR with $("$SYS_PY" --version)"
  if ! "$SYS_PY" -m venv "$DIR" >/dev/null 2>&1; then
    rm -rf "$DIR"
    "$SYS_PY" -m venv --without-pip "$DIR"
    echo "Installing pip (the system venv module has none: apt install python3-venv avoids this step)"
    tmp=$(mktemp -d)
    curl -fsSL -o "$tmp/get-pip.py" https://bootstrap.pypa.io/get-pip.py
    "$DIR/bin/python" "$tmp/get-pip.py" -q --no-warn-script-location
    rm -rf "$tmp"
  fi
fi

PY="$DIR/bin/python"
pip() { "$PY" -m pip "$@" -q --disable-pip-version-check --no-warn-script-location; }
if [ -f src/requirements.txt ]; then
  pip install -r src/requirements.txt -c tools/constraints.txt
else
  grep -vE '^\s*(#|$)' tools/constraints.txt > "$DIR/pinned.txt"
  pip install -r "$DIR/pinned.txt"
fi
"$PY" -m mkdocs --version
echo "Python is ready in $DIR/ — tools/build.sh will use it."
