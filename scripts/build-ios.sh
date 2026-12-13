#!/bin/bash
# Build with a stock iOS SDK and keep all Apple signing identities local.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -s out/web/index.html ]]; then npm run build; fi
version="$(plutil -extract CFBundleShortVersionString raw -o - Resources/Info.plist)"
filename="LyraBay-$version-iOS-unsigned.ipa"
mkdir -p out dist
stage=$(mktemp -d "$PWD/out/iphone.XXXXXX")
trap 'rm -rf "$stage"' EXIT
xcodebuild -project ios/LyraBay.xcodeproj -scheme LyraBay -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath out/xcode \
  CODE_SIGNING_ALLOWED=NO build
mkdir -p "$stage/Payload"
app="$stage/Payload/LyraBay.app"
ditto out/xcode/Build/Products/Release-iphoneos/LyraBay.app "$app"
test -s "$app/web/index.html"
test -s "$app/web/app.js"
test "$(plutil -extract CFBundleShortVersionString raw -o - "$app/Info.plist")" = "$version"
lipo "$app/LyraBay" -verify_arch arm64
ditto -c -k --norsrc --noextattr --noqtn --keepParent "$stage/Payload" "dist/$filename"
cd dist
shasum -a 256 "$filename" > "$filename.sha256"
shasum -a 256 -c "$filename.sha256"
echo "Created dist/$filename. Sign for your device before installing."
