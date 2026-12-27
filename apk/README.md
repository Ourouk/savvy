# Savvy Android APK

Package `be.ourouk.savvy`, minimum Android API 26, target 36. The APK is a
single-activity WebView (`native/Main.java`) that serves the compiled website
from its own assets — no Gradle, no hosted TWA, no network required to run.
`build.sh` applies `android-web.patch` to a temp copy of the site (Android
document-picker export, app copy, service worker disabled), then packages it
with `javac`/`d8`/`aapt2` directly.

## Versioning

The Android version comes from a `vX.Y.Z` tag (or `$SAVVY_VERSION`):

| Tag | versionName | versionCode |
|---|---|---:|
| `v1.0.1` | 1.0.1 | 1000001 |
| `v1.1.0` | 1.1.0 | 1001000 |
| `v2.0.0` | 2.0.0 | 2000000 |

`versionCode = major*1000000 + minor*1000 + patch`; components over 999 are
rejected. Keep the package ID and signing key unchanged so Android treats
new APKs as updates (wishlist data is preserved).

## Build locally

Prerequisites: JDK 17 on `PATH`, Node.js 24, `zip`, and Android SDK
Platform 36 + Build Tools 36.0.0 (`sdkmanager "platforms;android-36"
"build-tools;36.0.0"`). Set `ANDROID_HOME` if your SDK is not in
`~/Android/Sdk` or `/opt/android-sdk`.

```bash
bash apk/build.sh                  # unsigned: apk/out/Savvy-<version>-unsigned.apk
SAVVY_VERSION=v1.0.1 bash apk/build.sh
```

## Sign a release locally

Keep the keystore and password outside the repository:

```bash
export SAVVY_KEYSTORE="$HOME/.config/savvy/savvy.p12"
export SAVVY_PASSWORD_FILE="$HOME/.config/savvy/password.txt"
bash apk/build.sh                  # signed: apk/out/Savvy-<version>.apk, verified with apksigner
```

## Release via GitHub Actions

`.github/workflows/release.yml` runs on tags matching `v*.*.*`:

```bash
git tag v1.0.1
git push origin v1.0.1
```

It tests, builds an unsigned APK (no signing secrets in that job), then a
separate `release`-environment job signs that artifact with `apksigner` —
running no `npm` — checksums it and publishes `Savvy-<version>.apk` plus
`.sha256` to GitHub Releases. Signing uses the protected `release`
environment secrets `SAVVY_KEYSTORE_BASE64` (the `.p12`, base64-encoded) and
`SAVVY_KEYSTORE_PASSWORD`. Pull requests and pushes to `main` build an
unsigned APK in CI for verification only.

## Files

- `native/Main.java`, `native/AndroidManifest.xml`, `native/res/` — the
  WebView activity, manifest and Bubblewrap-generated launcher icons.
  `build.sh` substitutes the release version into the manifest.
- `android-web.patch` — site changes for the app shell. If it stops applying
  after a web change, refresh it (`git diff` against the patched tree).
