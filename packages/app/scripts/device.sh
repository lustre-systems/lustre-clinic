#!/usr/bin/env bash
# Build/run the app on a USB-connected Android phone as a *development build*.
#
# Expo Go runs this project too (`bun app:go`, then scan the QR code; see the
# root README). This script is the other route: a real APK built from the
# native project that `expo prebuild` generates from app.json, embedding
# expo-dev-client for the same reload/dev-menu loop. It is what a native change
# needs, and what installs as its own "Lustre DEV" app beside a release.
#
#   ./device.sh            build (if needed), install, launch, start the bundler
#   ./device.sh --build    force a native rebuild first
#   ./device.sh --release  build and install the release APK, no bundler — the
#                          only honest way to judge how the app feels, since a
#                          dev build runs Reanimated and the new architecture
#                          unoptimised
#   ./device.sh --start    bundler only; APK already on the phone
#
# `adb reverse` tunnels Metro and the API over the cable, so on-device
# `localhost` means this machine — no LAN IP anywhere in the codebase, and it
# works on mobile data or a foreign network. That is also where a dev build
# looks for the server before anyone configures one.
#
# A dev build installs as `com.lustre.clinic.dev`, named "Lustre DEV", and
# wears a DEV strip; a release is the clinic's own id and name and wears none.
# Both fit on one phone.
set -euo pipefail

METRO_PORT="${METRO_PORT:-8081}"
API_PORT="${API_PORT:-3000}"

# The two application ids. A dev build installs under the `.dev` suffix
# `plugins/withDevIdentity.js` gives the debug build type, so it sits beside a
# release on one phone instead of failing to install over it. Gradle applies the
# suffix, and `expo run:android` launches whatever id it reads out of Gradle —
# which is the unsuffixed one — hence `--app-id`.
APP_ID="com.lustre.clinic"
DEV_APP_ID="$APP_ID.dev"

# Where a dev build looks for the server when nothing has been configured. It is
# the port reversed below, so on-device `localhost` is this machine (app.config.ts).
export LUSTRE_DEV_SERVER="http://localhost:${API_PORT}"

# Prefer an already-exported SDK; fall back to the system-wide location.
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

mode="run"
case "${1:-}" in
    --build) mode="build" ;;
    --release) mode="release" ;;
    --start) mode="start" ;;
    "") ;;
    *) echo "unknown option: $1 (expected --build, --release, --start, or nothing)" >&2; exit 2 ;;
esac

if [ ! -d "$ANDROID_HOME" ]; then
    echo "Android SDK not found at $ANDROID_HOME. Set ANDROID_HOME." >&2
    exit 1
fi

if ! command -v adb >/dev/null 2>&1; then
    echo "adb not found in $ANDROID_HOME/platform-tools." >&2
    echo "Install it with: sdkmanager 'platform-tools'" >&2
    exit 1
fi

adb start-server >/dev/null 2>&1 || true

serial=$(adb devices | awk 'NR>1 && $2=="device" {print $1; exit}')
if [ -z "$serial" ]; then
    echo "No authorized Android device found. Check that:" >&2
    echo "  1. USB debugging is on (Settings > Developer options)." >&2
    echo "  2. The cable is plugged in and set to file transfer, not charge-only." >&2
    echo "  3. You accepted the 'Allow USB debugging' prompt on the phone." >&2
    echo >&2
    adb devices -l >&2
    exit 1
fi
echo "Device: $serial"

# gradle.properties pins `reactNativeArchitectures` to x86_64, because the
# emulator is the everyday target and building all four ABIs is what made a
# 16 GB machine thrash. A phone is not x86_64, and an APK without its slice is
# `INSTALL_FAILED_NO_MATCHING_ABIS` — so ask the phone what it is and override.
#
# `ORG_GRADLE_PROJECT_<name>` is a Gradle property set from the environment,
# which is the only lever here: `expo run:android` has no flag to forward one.
abi=$(adb -s "$serial" shell getprop ro.product.cpu.abi 2>/dev/null | tr -d '\r')
if [ -n "$abi" ]; then
    export ORG_GRADLE_PROJECT_reactNativeArchitectures="$abi"
    echo "Building for $abi (this device's ABI)."
fi

# Metro so the JS bundle loads; API so tRPC calls to localhost:3000 reach us.
# A release APK carries its own bundle and never talks to 8081, so it gets the
# API reverse only — which it still wants, for a build pointed at a real server
# over the cable rather than at demo mode.
if [ "$mode" != "release" ]; then
    adb -s "$serial" reverse "tcp:${METRO_PORT}" "tcp:${METRO_PORT}" >/dev/null
    echo "Reversed port ${METRO_PORT} (metro) onto the device."
fi
adb -s "$serial" reverse "tcp:${API_PORT}" "tcp:${API_PORT}" >/dev/null
echo "Reversed port ${API_PORT} (api) onto the device."

cd "$(dirname "$0")/.."

if [ "$mode" = "start" ]; then
    exec bunx expo start --dev-client --localhost --port "$METRO_PORT"
fi

# `--device` matches the name Expo gives a device, which for a USB phone is its
# `model:` field — not the adb serial (`AndroidDeviceManager.resolveFromNameAsync`
# compares against `getDevicesAsync()`, and that reads `model:` out of
# `adb devices -l`). Passing the serial fails every physical device with
# "Could not find device with name". Everything above is adb, which only knows
# the serial, so both are kept. An emulator is named for its AVD instead, but
# `emulator.sh` is the path for those; fall back to the serial rather than
# guessing wrong.
case "$serial" in
    emulator-*) name="$serial" ;;
    *) name=$(adb devices -l | awk -v s="$serial" '$1 == s {
            for (i = 2; i <= NF; i++) if ($i ~ /^model:/) { sub(/^model:/, "", $i); print $i; exit }
        }') ;;
esac

# `expo run:android` prebuilds the native project when missing, builds the APK
# with Gradle, installs it over adb, and then starts the bundler.
# Release goes through Gradle directly rather than `expo run:android --variant
# release`, which builds the right APK and then launches the wrong thing: the
# APK carries expo-dev-client (a plain dependency, in every variant), so Expo
# starts Metro and deep-links into `exp+lustre-clinic://expo-development-client`
# with a bundler URL. The app then runs *Metro's* JS, and the embedded release
# bundle — the only reason to build this variant — is never executed. Timing an
# app in that state measures the dev bundle.
#
# So: assemble, install, and start the launcher activity by name. No bundler,
# nothing to reload, and it exits when the app is up. Signed with the release
# keystore (`plugins/withReleaseSigning.js`), so the build fails on a machine
# without it; see infra/README.md, "Release signing". A dev build already on the
# phone is left where it is — it is a different application id. `bun ship --apk`
# is the build that goes to the clinic.
if [ "$mode" = "release" ]; then
    apk="android/app/build/outputs/apk/release/app-release.apk"

    # No source-map upload: it fails the build without a GlitchTip token.
    (cd android && SENTRY_DISABLE_AUTO_UPLOAD="${SENTRY_DISABLE_AUTO_UPLOAD:-true}" ./gradlew assembleRelease)

    echo "Installing $apk"
    adb -s "$serial" install -r "$apk"

    # `-S` stops it first: a `singleTask` activity that is already up would be
    # brought forward holding the previous build's state.
    adb -s "$serial" shell am start -S -n "$APP_ID/.MainActivity"
    echo "Launched $APP_ID (release, embedded bundle)."
    exit 0
fi

args=(run:android --device "${name:-$serial}" --port "$METRO_PORT" --app-id "$DEV_APP_ID")
if [ "$mode" = "build" ]; then
    args+=(--no-build-cache)
fi

exec bunx expo "${args[@]}"
