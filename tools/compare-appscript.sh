#!/usr/bin/env bash
# Compares the live Apps Script project with the repo before a deploy.
#   tools/compare-appscript.sh <pulled live folder> <repo apps-script folder>
#
# A deploy replaces the live project with the repo's files, so a file that is
# only live would be deleted: that stops here with exit 1.
#
# clasp downloads scripts as .js while the repo keeps .gs. They are the same
# file, so both are compared under the repo's name.
set -euo pipefail
export LC_ALL=C

live_dir=$1
repo_dir=$2

list() { find "$1" -maxdepth 1 -type f \( -name '*.gs' -o -name '*.js' -o -name '*.html' -o -name 'appsscript.json' \) -exec basename {} \; ; }
live=$(list "$live_dir" | sed 's/\.js$/.gs/' | sort)
repo=$(list "$repo_dir" | sort)

# Nothing downloaded is a failed download, not an empty project.
if ! grep -q '\.gs$' <<<"$live"; then
  echo "::error::No script files were downloaded from the live project, so it cannot be compared."
  exit 1
fi
if ! grep -q '\.gs$' <<<"$repo"; then
  echo "::error::No script files found in $repo_dir."
  exit 1
fi

show() { if [ -n "$1" ]; then sed 's/^/  /' <<<"$1"; else echo "  (none)"; fi; }
# Line endings and a missing last newline are not a change.
plain() { sed -e 's/\r$//' -e '$a\' "$1"; }

only_live=$(comm -23 <(echo "$live") <(echo "$repo"))
only_repo=$(comm -13 <(echo "$live") <(echo "$repo"))
changed=""
while read -r f; do
  [ -n "$f" ] || continue
  l="$live_dir/$f"
  [ -f "$l" ] || l="$live_dir/${f%.gs}.js"
  cmp -s <(plain "$l") <(plain "$repo_dir/$f") || changed+="$f"$'\n'
done < <(comm -12 <(echo "$live") <(echo "$repo"))

echo "Live project: $(wc -l <<<"$live") files. Repo: $(wc -l <<<"$repo") files."
echo "Only in the LIVE project (a deploy would DELETE these):"; show "$only_live"
echo "Only in the repo (a deploy would ADD these):"; show "$only_repo"
echo "Changed (a deploy would REPLACE these):"; show "${changed%$'\n'}"

if [ -n "$only_live" ]; then
  echo "::error::The live project has files the repo does not. Deploying would delete them. Add them to apps-script/ first."
  exit 1
fi
