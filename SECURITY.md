# Security

Savvy stores its data locally (browser IndexedDB or the Android app's
WebView storage). It has no account, server sync or analytics.

## Reporting a vulnerability

Please report issues privately through GitHub's **Report a vulnerability**
feature on this repository's Security tab, rather than opening a public issue.

## Signing

Release APKs on GitHub Releases are signed with a private key held outside
this repository. The keystore and its password are stored only as GitHub
Actions secrets in the protected `release` environment. Never commit them.
