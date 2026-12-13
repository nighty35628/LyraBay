#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode=release
universal=0
for option in "$@"; do
    case "$option" in
        --debug) mode=debug ;;
        --universal) universal=1 ;;
        *) echo "Usage: scripts/build.sh [--debug] [--universal]" >&2; exit 2 ;;
    esac
done

npm run build
mkdir -p dist .build
work=$(mktemp -d "$PWD/.build/bundle.XXXXXX")
trap 'rm -rf "$work"' EXIT
app="$work/LyraBay.app"
iconset="$work/LyraBay.iconset"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$iconset"
executable="$app/Contents/MacOS/LyraBay"

if [[ "$universal" -eq 1 ]]; then
    for arch in arm64 x86_64; do
        triple="$arch-apple-macosx14.0"
        swift build --triple "$triple" --configuration "$mode" --product LyraBay
        bin=$(swift build --triple "$triple" --configuration "$mode" --show-bin-path)
        cp "$bin/LyraBay" "$work/LyraBay-$arch"
    done
    lipo -create "$work/LyraBay-arm64" "$work/LyraBay-x86_64" -output "$executable"
else
    swift build --configuration "$mode" --product LyraBay
    bin=$(swift build --configuration "$mode" --show-bin-path)
    cp "$bin/LyraBay" "$executable"
fi
if [[ "$mode" == "release" ]]; then strip -S "$executable"; fi

cp Resources/Info.plist "$app/Contents/Info.plist"
cp -R out/web "$app/Contents/Resources/web"
cp LICENSE "$app/Contents/Resources/LICENSE.txt"
plutil -lint "$app/Contents/Info.plist"
swift scripts/Icon.swift "$work/master.png"
for size in 16 32 128 256 512; do
    filename="$iconset/icon_$size"x"$size"
    sips -s format png -z "$size" "$size" "$work/master.png" --out "$filename.png" >/dev/null
    twice=$(( size * 2 ))
    sips -s format png -z "$twice" "$twice" "$work/master.png" --out "$filename@2x.png" >/dev/null
done
iconutil -c icns "$iconset" -o "$app/Contents/Resources/LyraBay.icns"
codesign --force --sign - --options runtime "$app"
codesign --verify --strict --verbose=2 "$app"
rm -rf dist/LyraBay.app
mv "$app" dist/LyraBay.app
echo "Built $PWD/dist/LyraBay.app"
