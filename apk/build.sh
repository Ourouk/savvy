#!/usr/bin/env bash
# Build Savvy.apk from the current source tree (patch applied in a temp copy).
# Usage: bash apk/build.sh [repo-root]
# Version: $SAVVY_VERSION (e.g. v1.0.1 or 1.0.1), else exact git tag, else 1.0.0.
# Signing: $SAVVY_KEYSTORE + ($SAVVY_PASSWORD_FILE | $SAVVY_KEYSTORE_PASSWORD)
set -euo pipefail

apk_root=$(cd "$(dirname "$0")" && pwd)
root=${1:-$(cd "$apk_root/.." && pwd)}

# --- version ---------------------------------------------------------------
raw=${SAVVY_VERSION:-}
if [[ -z $raw ]]; then
  raw=$(git -C "$root" describe --tags --abbrev=0 2>/dev/null || true)
  # Only an exact tag on HEAD counts; describe --tags --abbrev=0 also matches ancestors.
  if [[ -n $raw && $(git -C "$root" rev-parse "$raw^{commit}" 2>/dev/null) != $(git -C "$root" rev-parse HEAD 2>/dev/null) ]]; then
    raw=""
  fi
fi
version=${raw#v}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid version '$version' (expected vX.Y.Z)" >&2; exit 1; }
IFS=. read -r major minor patch <<<"$version"
if (( major > 2099 || minor > 999 || patch > 999 )); then
  echo "Version component out of range: $version" >&2; exit 1
fi
version_code=$(( major * 1000000 + minor * 1000 + patch ))
echo "Version $version (code $version_code)"

# --- Android SDK ------------------------------------------------------------
sdk=""
for cand in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Android/Sdk" /opt/android-sdk; do
  [[ -n $cand && -f "$cand/platforms/android-36/android.jar" && -x "$cand/build-tools/36.0.0/aapt2" ]] && { sdk=$cand; break; }
done
[[ -n $sdk ]] || { echo "Android SDK with platform 36 and build-tools 36.0.0 not found. Install with:" >&2
  echo '  sdkmanager "platforms;android-36" "build-tools;36.0.0"' >&2; exit 1; }
export PATH="$sdk/build-tools/36.0.0:$PATH"
jar="$sdk/platforms/android-36/android.jar"
for tool in javac d8 aapt2 zipalign apksigner zip; do
  command -v "$tool" >/dev/null || { echo "Missing tool: $tool" >&2; exit 1; }
done

# --- patched web build ------------------------------------------------------
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/site"
for item in src public index.html package.json package-lock.json vite.config.ts tsconfig.json; do
  cp -a "$root/$item" "$tmp/site/"
done
(cd "$tmp/site" && git apply --no-index "$apk_root/android-web.patch" && npm ci && npm run build)
assets="$tmp/site/dist"

# Manifest with the release version substituted.
sed -e "s/android:versionCode=\"[^\"]*\"/android:versionCode=\"$version_code\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$version\"/" \
    "$apk_root/native/AndroidManifest.xml" > "$tmp/AndroidManifest.xml"

# --- package ----------------------------------------------------------------
mkdir -p "$apk_root/out" "$tmp/classes" "$tmp/dex"
cd "$tmp"
javac --release 8 -cp "$jar" -d classes "$apk_root/native/Main.java"
d8 --min-api 26 --lib "$jar" --output dex classes/be/ourouk/savvy/*.class
aapt2 compile --dir "$apk_root/native/res" -o res.zip
aapt2 link -I "$jar" --manifest "$tmp/AndroidManifest.xml" -A "$assets" -o base.apk res.zip
zip -jq base.apk dex/classes.dex
zipalign -f 4 base.apk aligned.apk

if [[ -n ${SAVVY_KEYSTORE:-} ]]; then
  apk="$apk_root/out/Savvy-$version.apk"
  opts=()
  if [[ -n ${SAVVY_PASSWORD_FILE:-} ]]; then
    opts+=(--ks-pass "file:$SAVVY_PASSWORD_FILE")
  elif [[ -n ${SAVVY_KEYSTORE_PASSWORD:-} ]]; then
    printf '%s' "$SAVVY_KEYSTORE_PASSWORD" > "$tmp/ks-pass.txt"
    opts+=(--ks-pass "file:$tmp/ks-pass.txt")
  fi
  apksigner sign --ks "$SAVVY_KEYSTORE" "${opts[@]}" --v4-signing-enabled false --out "$apk" aligned.apk
  apksigner verify --verbose "$apk"
else
  apk="$apk_root/out/Savvy-$version-unsigned.apk"
  cp aligned.apk "$apk"
  echo "Unsigned build: set SAVVY_KEYSTORE to sign." >&2
fi
zipalign -c 4 "$apk"
aapt dump badging "$apk" > badging.txt
head -n 4 badging.txt
echo "$apk"
