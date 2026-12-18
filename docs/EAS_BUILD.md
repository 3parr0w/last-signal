# EAS Build (T0.2)

Everything here runs from the project root. The EAS project is owned by the `gameslab`
account and is linked through `extra.eas.projectId` in `app.json`; the local repo is
`git@github.com/3parr0w/last-signal` (`origin`).

## Prerequisites

- A logged-in EAS CLI. Login is interactive in a browser and is done once by the
  account owner: `npx --yes eas-cli@latest login --browser`. Check with
  `npx --yes eas-cli@latest whoami`.
- `eas.json` in the project root (development = APK + dev client, production = AAB,
  versions are managed remotely by EAS: `appVersionSource: "remote"`, `autoIncrement`).
- An Android phone for the human part of the acceptance.

## Commands

```bash
# check who is logged in
npx --yes eas-cli@latest whoami

# development build (APK, includes expo-dev-client + AdMob test ids)
npx --yes eas-cli@latest build --profile development --platform android

# production build (AAB, for Play -- T8.2)
npx --yes eas-cli@latest build --profile production --platform android

# list / inspect builds
npx --yes eas-cli@latest build:list --platform android
npx --yes eas-cli@latest build:view <BUILD_ID>
```

The first Android build asks EAS to generate and store a keystore. Do not download or
commit it locally; it lives in EAS managed credentials.

## Installing the development build

1. Open the APK link from the build page on the phone and install it.
2. Start Metro on the PC: `npm start` (runs `expo start --dev-client`).
3. Open the dev client, connect to the Metro URL / scan the QR.
4. On the home screen scroll to **DEVELOPER CHECKS** and tap **ADS** (shown in `__DEV__`
   only).
5. Tap **Show rewarded ad**, watch it through, and confirm the "grants this session"
   counter increments — that counter only goes up on a real reward callback.
6. Tap **Show interstitial** and confirm it shows and closes.

Ads only load when the dev client has network access. `TestIds.*` are Google's official
test unit ids, so the ad is labelled "Test Ad".

## What the acceptance proved (fill in on the phone)

| Check | Result |
| --- | --- |
| Development APK builds | ✅ build `ab7e20eb-1b0d-479c-92bf-e9ab6f20b510` (commit `d679f15`, versionCode 3) |
| Test rewarded ad loads and shows | pending (HUMAN-GATE) |
| Reward callback fires (counter increments) | pending (HUMAN-GATE) |
| Test interstitial shows | pending (HUMAN-GATE) |

Install link: https://expo.dev/accounts/gameslab/projects/gameslab/builds/ab7e20eb-1b0d-479c-92bf-e9ab6f20b510

## Build history

| Build | Result | Notes |
| --- | --- | --- |
| `47828f51-9641-4f9b-96ec-4f1254c6d8d1` | ❌ failed | `:app:checkDebugAarMetadata`: Expo SDK 58 modules require `compileSdk 37`, app was compiled against 36. Fixed in `d679f15`. |
| `ab7e20eb-1b0d-479c-92bf-e9ab6f20b510` | ✅ finished | After `compileSdk 37`, `expo-asset` added, invalid `edgeToEdgeEnabled` removed. |

## Why the development APK is ~280 MB

It is a **debug development client**, not a release build. Measured breakdown of
`ab7e20eb` (uncompressed inside the APK):

| Part | Size |
| --- | --- |
| native libs: `x86` 70 MB + `x86_64` 68 MB + `arm64-v8a` 69 MB + `armeabi-v7a` 41 MB | ~249 MB |
| `classes*.dex` (debug build, not minified: 10 dex files) | ~65 MB |
| resources + assets | ~5 MB |

`buildArchs` is now `["arm64-v8a", "armeabi-v7a"]`, which drops the two x86 sets
(~138 MB of libs) on the next build. The production build is a different story:
release variant + R8 (`enableMinifyInReleaseBuilds`) + resource shrinking + an AAB that
Play splits per device. Turn those on when preparing T8.2.

## Notes

- The ads spike requires the development build: `react-native-google-mobile-ads` is a
  native module Expo Go does not ship. The shell and the audio/haptics spike still run in
  Expo Go (use `npm run start:go`); the ads debug route shows an "Ads spike unavailable"
  note there (D-19). Use the development build for ads acceptance.
- `app.json` sets `androidAppId` to Google's test App ID (`ca-app-pub-3940256099942544~3347511713`).
  `iosAppId` is also set to Google's iOS test App ID (`ca-app-pub-3940256099942544~1458002511`)
  only to silence the config plugin's repeated "No 'iosAppId'" warning: iOS is not a build
  platform. Real App/ad-unit ids are production configuration and must never be hardcoded
  (T5.1, T8.2).
- Consent (UMP) is NOT wired on the debug screen. T5.3 puts consent before
  `mobileAds().initialize()`; do not ship the debug screen as-is.
