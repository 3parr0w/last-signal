import { useEffect } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { PressableScale } from '@/components/pressable-scale';
import { StarRow } from '@/components/star-row';
import type { Stars } from '@/engine/scoring';
import { formatDuration } from '@/features/game/visual-state';
import { LEVEL_COUNT } from '@/levels/catalog';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface CompletionOverlayProps {
  readonly visible: boolean;
  readonly levelId: number;
  readonly moves: number;
  readonly optimalMoves: number;
  readonly elapsedSeconds: number;
  readonly stars: Stars;
  readonly saved: boolean;
  readonly onNext: () => void;
  readonly onReplay: () => void;
  readonly onLevelMap: () => void;
}

/**
 * Rare success state (expo-animation frequency gate): after progress has been saved,
 * reveal the result with a short opacity/translate/scale entrance. Reduced-motion
 * users get the same content without movement.
 */
export function CompletionOverlay({
  visible,
  levelId,
  moves,
  optimalMoves,
  elapsedSeconds,
  stars,
  saved,
  onNext,
  onReplay,
  onLevelMap,
}: CompletionOverlayProps) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(withTiming(1, { duration: 220, easing: EASE_OUT }));
  }, [progress, reducedMotion, visible]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * 18 }, { scale: 0.95 + progress.get() * 0.05 }],
  }));

  if (!visible) return null;
  const hasNext = levelId < LEVEL_COUNT;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={onLevelMap}
    >
      <View style={styles.backdrop}>
        <Animated.View style={[styles.card, cardStyle]}>
          <View style={styles.top}>
            <Text style={styles.eyebrow}>SIGNAL {String(levelId).padStart(2, '0')} · ONLINE</Text>
            <Text style={styles.title}>SIGNAL RESTORED</Text>
            <Text style={styles.subtitle}>Every receiver is back on the grid.</Text>
          </View>

          <View style={styles.stars} accessible accessibilityLabel={`${stars} of 3 stars earned`}>
            <StarRow stars={stars} size={38} gap={8} />
          </View>

          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>MOVES</Text>
              <Text style={styles.statValue}>{moves}</Text>
              <Text style={styles.statMeta}>OPT {optimalMoves}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.stat}>
              <Text style={styles.statLabel}>TIME</Text>
              <Text style={styles.statValue}>{formatDuration(elapsedSeconds)}</Text>
              <Text style={styles.statMeta}>THIS RUN</Text>
            </View>
          </View>

          {!saved ? (
            <Text style={styles.saveWarning}>
              Progress could not be saved on this device. The result is shown for this session only.
            </Text>
          ) : null}

          <PressableScale
            style={styles.primaryButton}
            accessibilityRole="button"
            accessibilityLabel={hasNext ? 'Play next level' : 'Back to level map'}
            onPress={hasNext ? onNext : onLevelMap}
          >
            <Text style={styles.primaryLabel}>{hasNext ? 'NEXT SIGNAL' : 'LEVEL MAP'}</Text>
            <Text style={styles.primaryArrow}>→</Text>
          </PressableScale>

          <View style={styles.secondaryRow}>
            <PressableScale
              style={styles.secondaryButton}
              accessibilityRole="button"
              accessibilityLabel="Replay this level"
              onPress={onReplay}
            >
              <Text style={styles.secondaryLabel}>REPLAY</Text>
            </PressableScale>
            {hasNext ? (
              <PressableScale
                style={styles.secondaryButton}
                accessibilityRole="button"
                accessibilityLabel="Open level map"
                onPress={onLevelMap}
              >
                <Text style={styles.secondaryLabel}>LEVEL MAP</Text>
              </PressableScale>
            ) : null}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(3, 7, 13, 0.9)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radius.lg + 4,
    borderWidth: 1,
    borderColor: colors.poweredDim,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.md,
  },
  top: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  eyebrow: {
    color: colors.powered,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 2.2,
    textAlign: 'center',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  stars: {
    alignItems: 'center',
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  statValue: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statMeta: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  divider: {
    width: 1,
    height: 42,
    backgroundColor: colors.border,
  },
  saveWarning: {
    color: colors.warning,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  primaryButton: {
    minHeight: 56,
    borderRadius: radius.md,
    backgroundColor: colors.powered,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  primaryLabel: {
    color: colors.background,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  primaryArrow: {
    color: colors.background,
    fontSize: 24,
    fontWeight: '700',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  secondaryLabel: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
});
