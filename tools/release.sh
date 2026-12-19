#!/usr/bin/env bash
# Attaches the built site (_site/) as site-en.zip to a new GitHub release, but only when the
# upstream content or this mirror's changes differ from the latest snapshot release.
# Runs in GitHub Actions (needs GH_TOKEN; the gh CLI is preinstalled on GitHub runners).
set -euo pipefail
cd "$(dirname "$0")/.."

build_id=$(
  {
    git -C src rev-parse HEAD
    git -C src submodule status
    sha256sum tools/mirror-patch.mjs tools/release.sh
  } | sha256sum | cut -c1-12
)
tag="snapshot-$build_id"

if gh release view "$tag" >/dev/null 2>&1; then
  echo "Release $tag already exists: content unchanged, nothing to release."
  exit 0
fi

rm -rf site-en site-en.zip
cp -r _site site-en
zip -qr site-en.zip site-en
sum=$(sha256sum site-en.zip | cut -d' ' -f1)
today=$(date -u +%Y-%m-%d)

{
  echo "Offline copy of the unofficial English mirror of The OPSEC Bible (by nihilist, CC0)."
  echo
  echo "Download site-en.zip, extract it and open site-en/index.html in your browser —"
  echo "everything works without internet, including search."
  echo
  echo "Built on $today from the authors' sources:"
  echo
  echo "- the-opsec-bible: $(git -C src rev-parse --short HEAD)"
  git -C src submodule status | awk '{ c = $1; sub(/^[-+U]/, "", c); printf "- %s: %s\n", $2, substr(c, 1, 9) }'
  echo
  echo "Two articles are not reproduced (see the README)."
  echo
  echo "SHA-256 (site-en.zip): $sum"
} > release-notes.md

assets=(site-en.zip)
if [ -s changes.diff ]; then
  assets+=(changes.diff)
  printf '\nChanged articles compared to the previous run: see the "Upstream changes" issue and changes.diff.\n' >> release-notes.md
fi
gh release create "$tag" "${assets[@]}" --title "Mirror snapshot $today" --notes-file release-notes.md --latest
echo "Released $tag (SHA-256 $sum)"
