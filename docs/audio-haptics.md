# Audio & haptics spike (T0.3)

Debug screen: `app/audio-debug.tsx`, reachable from the home screen's Developer Checks
footer while `__DEV__` is true. The gameplay tap now uses the same 60 ms sample and
Light haptic. Sound asset: `assets/sounds/tap.wav` (60 ms, 44.1 kHz mono 16-bit,
generated locally as a simple decaying click).

## What it does

1. `useAudioPlayer(TAP_SOUND)` creates and preloads one player for the screen's
   lifetime; `setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })`
   is applied once.
2. Each press calls `player.seekTo(0)` then `player.play()`, and fires
   `Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)`.
3. An `AppState` listener pauses the player whenever the app leaves the foreground,
   so backgrounding must leave no sound playing and no crash on return.

## Verify on the phone (HUMAN-GATE)

Build the development APK (see [EAS_BUILD.md](EAS_BUILD.md)), open the home screen,
scroll to **DEVELOPER CHECKS** and tap **AUDIO + HAPTICS**. The gameplay screen also
plays the tap sample and fires a Light haptic on every real move.

| Check | Result |
| --- | --- |
| Tap sound fires immediately on press (no perceptible lag) | pending |
| Light haptic fires immediately on press | pending |
| Rapid presses retrigger the sound without queueing | pending |
| Background the app: sound stops | pending |
| Return to the app: no crash, first tap works again | pending |
| Perceived latency on the low-end phone (note in DECISIONS.md) | pending |

## Why this approach

- A single preloaded player avoids the latency of constructing a player per press and
  the complexity of a pool; 60 ms is short enough that `seekTo(0) + play()` feels
  immediate if the native player is already loaded.
- `expo-audio` is the SDK 58 audio module (`expo-av` is deprecated); `expo-haptics`
  maps `Light` to the Android `Vibrator` path, which varies by device — the spike is
  what tells us whether that feel is good enough for the tap sound.
