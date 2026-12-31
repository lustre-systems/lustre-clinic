#!/usr/bin/env bash
# Compiles go/ into android/build/native/out/ for the Gradle module, which runs this itself.
#   ./build-native.sh arm64-v8a [x86_64 ...]
set -euo pipefail
cd "$(dirname "$0")"
# Under android/build, which the release JS bundler leaves out of its inputs.
out="$PWD/android/build/native"

declare -A GO_ARCH=([arm64-v8a]=arm64 [x86_64]=amd64 [armeabi-v7a]=arm [x86]=386)

export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$ANDROID_HOME/ndk/27.1.12297006}"
export GOBIN="$out/bin"
export PATH="$GOBIN:$PATH"
# The build needs a few GB, and /tmp can be a small tmpfs.
export TMPDIR="$out/tmp" GOTMPDIR="$out/tmp"
mkdir -p "$TMPDIR"

if ! command -v go >/dev/null; then
    echo "The tunnel is written in Go. Install Go to build the app: https://go.dev/dl" >&2
    exit 1
fi

targets=""
for abi in "$@"; do
    targets+="${targets:+,}android/${GO_ARCH[$abi]}"
done

# ts_omit_logtail matters most: tsnet otherwise uploads its logs to Tailscale.
# The rest leaves out features a phone client never uses.
tags="ts_omit_logtail,ts_omit_aws,ts_omit_kube,ts_omit_bird,ts_omit_ssh,ts_omit_taildrop,ts_omit_drive,ts_omit_webclient,ts_omit_serve,ts_omit_acme,ts_omit_clientupdate,ts_omit_tpm,ts_omit_dbus,ts_omit_networkmanager,ts_omit_resolved,ts_omit_iptables,ts_omit_capture,ts_omit_completion,ts_omit_captiveportal,ts_omit_androidbin,ts_omit_relayserver"
# 16 KB pages: Android 15+ devices can refuse libraries aligned to 4 KB.
ldflags="-s -w -extldflags=-Wl,-z,max-page-size=16384"

cd go
go install golang.org/x/mobile/cmd/gomobile golang.org/x/mobile/cmd/gobind
gomobile bind -target="$targets" -androidapi 24 -javapkg=com.lustre \
    -trimpath -tags "$tags" -ldflags "$ldflags" -o "$out/tailnet.aar" .

# Gradle cannot put a local .aar inside a library module, so it gets the parts.
rm -rf "$out/out"
mkdir -p "$out/out"
# -DD gives the files today's date. With the archive's own (1979, always), Gradle
# takes a rebuilt library of the same size for the old one and packs that.
unzip -q -DD "$out/tailnet.aar" classes.jar 'jni/*' -d "$out/out"
