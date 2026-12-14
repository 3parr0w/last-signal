import * as Haptics from 'expo-haptics';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';

import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/spacing';

const TAP_SOUND = require('../assets/sounds/tap.wav');

const INITIAL_APP_STATE = (AppState.currentState ?? 'active') as AppStateStatus;

/**
 * T0.3 spike screen: measures how a preloaded short sound and a light haptic feel
 * on a real device. It also verifies that nothing crashes across background/foreground.
 *
 * Approach under test (D-17): one `useAudioPlayer` instance, preloaded when the
 * screen mounts; each press rewinds to 0 and plays, and fires
 * `Haptics.impactAsync(Light)`.
 */
export default function AudioDebugScreen() {
  const player = useAudioPlayer(TAP_SOUND);
  const [taps, setTaps] = useState(0);
  const [appState, setAppState] = useState<AppStateStatus>(INITIAL_APP_STATE);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => {
      // The spike only cares about the attempt; surface nothing to the player.
    });
  }, []);

  // Pause sound when the app leaves the foreground; nothing should keep playing or
  // crash when it comes back.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      setAppState(next);
      if (next !== 'active') {
        player.pause();
      }
    });
    return () => subscription.remove();
  }, [player]);

  const handleTap = () => {
    setTaps((count) => count + 1);
    // Restart the short sample so rapid taps retrigger it instead of being ignored.
    void player.seekTo(0);
    player.play();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Audio &amp; haptics spike</Text>
      <Text style={styles.note}>
        T0.3 scaffolding. Each press should play the 60 ms tap sample and fire a light haptic
        immediately. Background the app once and return: the app state below should go
        inactive/background and then back to active without a crash or a stuck sound.
      </Text>

      <Text style={styles.status}>app state: {String(appState)}</Text>
      <Text style={styles.status}>taps: {taps}</Text>

      <Pressable style={styles.bigButton} onPress={handleTap}>
        <Text style={styles.buttonText}>Tap me</Text>
      </Pressable>

      <Text style={styles.note}>
        Record the felt latency and the chosen approach in DECISIONS.md when testing on the
        real low-end phone.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '600',
  },
  note: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  status: {
    color: colors.text,
    fontSize: 14,
  },
  bigButton: {
    backgroundColor: colors.poweredDim,
    borderRadius: spacing.sm,
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '600',
  },
});
