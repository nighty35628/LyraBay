#!/usr/bin/env bash
# Called on a fresh release runner after the build and all tests have passed.
set -euo pipefail
umask 077
: "${ANDROID_KEYSTORE_BASE64:?missing release keystore}" "${ANDROID_KEYSTORE_PASSWORD:?missing release password}"
: "${ANDROID_CERT_SHA256:?missing release certificate fingerprint}" "${RELEASE_VERSION:?}" "${BUILD_NUMBER:?}"
sdk="$(find "$ANDROID_HOME/build-tools" -type f -name apksigner | sort -V | tail -1)"
tools="${sdk%/*}"
test -x "$tools/zipalign"
work="$(mktemp -d "$RUNNER_TEMP/android-release.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$work/lyrabay.p12"
unset ANDROID_KEYSTORE_BASE64
input=unsigned/app-release-unsigned.apk
output="LyraBay-$RELEASE_VERSION-Android.apk"
"$tools/zipalign" -f 4 "$input" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$work/lyrabay.p12" --ks-type PKCS12 --ks-key-alias lyrabay \
    --ks-pass env:ANDROID_KEYSTORE_PASSWORD --v4-signing-enabled false \
    --out "$work/$output" "$work/aligned.apk"
unset ANDROID_KEYSTORE_PASSWORD
"$tools/zipalign" -c 4 "$work/$output"
"$tools/apksigner" verify --print-certs "$work/$output" > "$work/certs"
cert="$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$work/certs")"
test "$cert" = "$ANDROID_CERT_SHA256" || { echo "Unexpected Android signing certificate" >&2; exit 1; }
"$tools/aapt2" dump badging "$work/$output" > "$work/package"
grep -Fq "package: name='io.github.lyrabay.android' versionCode='$BUILD_NUMBER' versionName='$RELEASE_VERSION'" "$work/package"
mv "$work/$output" "dist/$output"
cd dist
sha256sum "$output" > "$output.sha256"
echo "Verified Android signature, certificate, application ID, version and alignment."
