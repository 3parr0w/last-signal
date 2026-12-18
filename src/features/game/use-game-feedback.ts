import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

const TAP_SOUND = require('@assets/sounds/tap.wav');

/** One preloaded short sample + one light haptic per real move (D-17). */
export function useGameFeedback(): {
  readonly playTap: () => void;
  readonly playWin: () => void;
} {
  const player = useAudioPlayer(TAP_SOUND);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(
      () => undefined,
    );
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') player.pause();
    });
    return () => subscription.remove();
  }, [player]);

  const playTap = useCallback(() => {
    void player.seekTo(0);
    player.play();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [player]);

  const playWin = useCallback(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  return { playTap, playWin };
}
