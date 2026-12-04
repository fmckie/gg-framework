#!/bin/sh
# Kleio PR 2 real check: the apps. Run it ON FINN'S ACCOUNT (wmckie), from
# ~/gg-framework with feat/laptop-this-mac checked out:
#
#   sh .gg/pr2-check/prepare.sh
#
# It builds Kleio with `publish:update --dry-run` (built, signed with the
# Developer ID, verified; nothing published), then puts three apps and the
# check script in /Users/Shared/kleio-pr2-check for the spare account:
#   Kleio-A.app  the build as it came out (host VERSION <app version>+<commit>)
#   Kleio-B.app  A with only host/VERSION changed to <app version>+bbbbbbbb
#   Kleio-C.app  A with only host/VERSION changed to <app version>+cccccccc
# B and C stand in for later builds. Their outer bundle is re-signed with the
# same identity, entitlements and hardened runtime, so they open like a real
# build; their nested binaries are A's, untouched. Never sudo.
set -eu

die() { printf 'prepare: %s\n' "$*" >&2; exit 1; }

[ "$(id -un)" = wmckie ] || die "run this on Finn's account (wmckie), not $(id -un)"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO"
[ "$(git branch --show-current)" = feat/laptop-this-mac ] ||
  die "check out feat/laptop-this-mac first (on $(git branch --show-current))"

OUT=/Users/Shared/kleio-pr2-check
MARK="$OUT/.kleio-pr2-check"
if [ -e "$OUT" ]; then
  # Only ever replace a folder this script made.
  [ -f "$MARK" ] || die "$OUT exists and wasn't made by this script: move it aside first"
fi

pnpm --filter gg-app run publish:update -- --dry-run
BUILT="$REPO/gg-app/src-tauri/target/release/bundle/macos/Kleio.app"
codesign --verify --deep --strict "$BUILT"

IDENTITY="${APPLE_SIGNING_IDENTITY:-$(security find-identity -v -p codesigning |
  sed -n 's/.*"\(Developer ID Application: [^"]*\)".*/\1/p' | head -1)}"
[ -n "$IDENTITY" ] || die "no Developer ID Application identity in the keychain"

rm -rf "$OUT"
mkdir -p "$OUT"
touch "$MARK"
ditto "$BUILT" "$OUT/Kleio-A.app"
A_VERSION="$(cat "$OUT/Kleio-A.app/Contents/Resources/host/VERSION")"
BASE="${A_VERSION%%+*}"
for L in B C; do
  APP="$OUT/Kleio-$L.app"
  ditto "$OUT/Kleio-A.app" "$APP"
  hash="$(printf '%s' "$L" | tr BC bc)"
  printf '%s+%s\n' "$BASE" "$(printf '%s' "$hash$hash$hash$hash$hash$hash$hash$hash")" \
    > "$APP/Contents/Resources/host/VERSION"
  codesign --force --timestamp --sign "$IDENTITY" \
    --preserve-metadata=entitlements,requirements,flags,runtime "$APP"
  codesign --verify --deep --strict "$APP"
done
cp "$REPO/.gg/pr2-check/check.sh" "$OUT/check.sh"
{
  echo "built $(date -u +%FT%TZ) from $(git rev-parse HEAD) on $(git branch --show-current)"
  echo "uncommitted tracked changes: $(git status --porcelain --untracked-files=no | wc -l | tr -d ' ')"
  echo "untracked files: $(git status --porcelain | grep -c '^??' || true)"
  for L in A B C; do
    echo "Kleio-$L: $(cat "$OUT/Kleio-$L.app/Contents/Resources/host/VERSION")"
  done
} > "$OUT/BUILD.txt"
chmod -R a+rX "$OUT"
cat "$OUT/BUILD.txt"
echo
echo "Ready. On the spare account, in Terminal:"
echo "  sh $OUT/check.sh reset"
echo "  sh $OUT/check.sh"
