#!/bin/bash
# Run only against an empty simulator or emulator. Never point at a user's phone.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out
node app/tests/server.mjs > out/fixture.log 2>&1 &
fixture=$!
cleanup() {
    kill "$fixture" 2>/dev/null || true
    if [[ -n "$sim" ]]; then xcrun simctl shutdown "$sim" || true; xcrun simctl delete "$sim" || true; fi
    if [[ -n "$emulator" ]]; then adb -s "$emulator" emu kill || true; fi
}
sim=""
emulator=""
trap cleanup EXIT
for attempt in {1..30}; do
    if grep -q '^http://127.0.0.1:4173$' out/fixture.log; then break; fi
    if ! kill -0 "$fixture" 2>/dev/null; then cat out/fixture.log; exit 1; fi
    sleep 1
done
grep -q '^http://127.0.0.1:4173$' out/fixture.log
case "$1" in
    ios)
        # Use a new simulator so the test account cannot overwrite an existing profile.
        runtime="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; print(next(x["identifier"] for x in reversed(json.load(sys.stdin)["runtimes"]) if ".iOS-" in x["identifier"] and x["isAvailable"]))')"
        sim="$(xcrun simctl create LyraBayTests com.apple.CoreSimulator.SimDeviceType.iPhone-15 "$runtime")"
        xcrun simctl boot "$sim"
        xcodebuild -project ios/LyraBay.xcodeproj -scheme LyraBay -configuration Debug \
            -destination "platform=iOS Simulator,id=$sim" -derivedDataPath out/xcode \
            -parallel-testing-enabled NO -only-testing:PlaybackTests test
        container="$(xcrun simctl get_app_container "$sim" io.github.lyrabay.LyraBayMobile data)"
        cp "$container/Documents/iphone.png" out/iphone.png
        ;;
    android)
        # Create a throwaway AVD using the emulator and system image installed by CI.
        export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
        export ANDROID_AVD_HOME="$PWD/out/avd"
        mkdir -p "$ANDROID_AVD_HOME"
        echo no | avdmanager create avd -f -n LyraBayTests -k 'system-images;android-35;google_apis;x86_64' -d pixel_6
        if adb devices | grep -q '^emulator-5556'; then echo "Emulator port in use"; exit 1; fi
        emulator=emulator-5556
        export ANDROID_SERIAL="$emulator"
        emulator -avd LyraBayTests -port 5556 -no-window -no-boot-anim -no-audio -no-snapshot \
            -gpu software -memory 3072 -camera-back none -camera-front none -cores 2 >out/emulator.log 2>&1 &
        pid=$!
        for attempt in {1..160}; do
            if ! kill -0 "$pid" 2>/dev/null; then tail -40 out/emulator.log; exit 1; fi
            if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" == 1 ]]; then break; fi
            sleep 2
        done
        adb shell getprop sys.boot_completed | grep -q 1
        adb shell wm size 720x1560
        adb shell wm density 300
        adb shell input keyevent KEYCODE_WAKEUP
        adb shell wm dismiss-keyguard
        adb reverse tcp:4173 tcp:4173
        adb install -r -t android/app/build/outputs/apk/debug/app-debug.apk
        adb install -r -t android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
        status=0
        adb shell am instrument -w io.github.lyrabay.android.test/io.github.lyrabay.android.PlaybackChecks | tee out/android-results.txt || status=$?
        if [[ $status -ne 0 ]] || ! grep -q "playback=PASS" out/android-results.txt; then
            tail -40 out/emulator.log
            adb logcat -d -s AndroidRuntime:E chromium:E | tail -35 || true
            exit 1
        fi
        adb exec-out run-as io.github.lyrabay.android cat files/android.png > out/android.png
        test -s out/android.png
        ;;
    *) echo "Usage: scripts/test-mobile.sh ios|android" >&2; exit 2 ;;
esac
