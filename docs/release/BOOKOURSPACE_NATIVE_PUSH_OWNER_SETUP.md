# Native push and verified-link owner setup

This repository contains local contracts and validators only. No provider credential, hosted association file, production user, or real notification is created by this setup.

## Required owner inputs

1. Firebase project configuration: provide `android/app/google-services.json` through the protected native release process. The validator must find a client whose package is exactly `com.bookourspace.app`.
2. Android release signing evidence: provide the SHA-256 certificate fingerprint for the exact signed release artifact. Publish only that fingerprint in `assetlinks.json`.
3. Apple Developer Team ID and the approved bundle ID (`com.bookourspace.app`). The AASA `appID` must be `<TEAM_ID>.com.bookourspace.app`.
4. APNs authentication key ID, issuer Team ID and private key through the server secret manager. Never put the `.p8` key in this repository or frontend bundle.
5. Approval for the authenticated device-token registration contract and the pending migration `20261216000400_push_device_tokens.sql`.
6. An approved server deployment of `register-device-token` and `send-push-notification`, with provider credentials configured server-side.

## Local validation

```sh
node scripts/validate-native-provider-config.mjs
```

Exit code `2` is expected while Firebase, Apple Team ID, AASA, or hosted deployment evidence is missing. The command never prints credential contents.

## Hosted association requirements

- `https://bookourspace.com/.well-known/assetlinks.json` must return HTTP 200, `Content-Type: application/json`, and the exact release package/fingerprint.
- `https://bookourspace.com/.well-known/apple-app-site-association` must return HTTP 200 without redirects and contain the exact Team ID and bundle ID.
- Verify both URLs from an external network after deployment; local files are not proof of domain verification.
