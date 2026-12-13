#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
swift run LyraChecks
./scripts/build.sh --universal
app=dist/LyraBay.app
version=$(plutil -extract CFBundleShortVersionString raw -o - "$app/Contents/Info.plist")
filename="LyraBay-$version-macOS-universal.zip"
lipo "$app/Contents/MacOS/LyraBay" -verify_arch arm64 x86_64
cd dist
ditto -c -k --keepParent --norsrc --noextattr --noqtn LyraBay.app "$filename"
shasum -a 256 "$filename" > "$filename.sha256"
shasum -a 256 -c "$filename.sha256"
echo "Release ready in dist/$filename"
