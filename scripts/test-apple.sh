#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out
swiftc -parse-as-library -swift-version 6 -package-name lyrabay \
    Sources/HarborKit/*.swift Sources/LyraBay/{Player,LocalStore,Bridge,ArtworkStore}.swift \
    Tests/Desktop/AppleSmoke.swift -o out/AppleSmoke
exec out/AppleSmoke "$@"
