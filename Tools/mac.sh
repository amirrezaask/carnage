#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
out=dist/Carnage.app
site=site
flags=(-swift-version 6 -O -warnings-as-errors -target arm64-apple-macos14.0 -framework Cocoa -framework WebKit)
case "${1:-}" in
  review)
    out=dist/qa/Carnage.app
    site=review
    flags+=(-D REVIEW)
    npm run build -- --review ;;
  "") npm run build ;;
  *) echo "Usage: bash Tools/mac.sh [review]" >&2; exit 1 ;;
esac
stage=$(mktemp -d "dist/bundle.XXXXXX")
trap 'rm -rf "$stage"' EXIT
app=$stage/Carnage.app
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$(dirname "$out")"
cp mac/Info.plist "$app/Contents/Info.plist"
if [[ "$site" == review ]]; then
  plutil -replace CFBundleIdentifier -string local.carnage.turbineyard.review "$app/Contents/Info.plist"
fi
xcrun swiftc "${flags[@]}" mac/main.swift mac/Review.swift -o "$app/Contents/MacOS/Carnage"
iconutil -c icns mac/Carnage.iconset -o "$app/Contents/Resources/Carnage.icns"
cp -cR "dist/$site" "$app/Contents/Resources/site"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --deep "$app"
if [[ -d "$out" ]]; then mv "$out" "$stage/previous.app"; fi
mv "$app" "$out"
echo "Built $out"
