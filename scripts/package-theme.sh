#!/usr/bin/env bash
# Builds the installable theme zip: the committed theme files (minus export-ignore'd dev files)
# plus the built assets in assets/dist, which are not in git. Run `pnpm build` first.
#
#   scripts/package-theme.sh [out-dir]   → <out-dir>/liquid-glass-<version>.zip (default: release/)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
out="${1:-release}"
version="$(sed -n 's/^Version:[[:space:]]*//p' style.css | head -n1 | tr -d '\r')"
[ -n "$version" ] || { echo "No Version: line in style.css" >&2; exit 1; }

for f in assets/dist/liquid-glass-theme.js assets/dist/liquid-glass-theme.css; do
  [ -f "$f" ] || { echo "Missing $f: run pnpm build first" >&2; exit 1; }
done
ls assets/dist/maps/*.png >/dev/null 2>&1 || { echo "Missing assets/dist/maps: run pnpm build first" >&2; exit 1; }

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/liquid-glass"
# The folder inside the zip is liquid-glass: WordPress installs the theme under that name.
git archive --format=tar HEAD | tar -x -C "$stage/liquid-glass"
mkdir -p "$stage/liquid-glass/assets/dist"
# Built assets without source maps.
(cd assets/dist && find . -type f ! -name '*.map' -print0 | cpio -0pdm --quiet "$stage/liquid-glass/assets/dist")

mkdir -p "$out"
zip_path="$(cd "$out" && pwd)/liquid-glass-$version.zip"
rm -f "$zip_path"
(cd "$stage" && zip -qr -X "$zip_path" liquid-glass)
echo "$zip_path"
