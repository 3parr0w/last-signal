import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { SignalMark } from '@/components/signal-mark';
import { LEVEL_COUNT } from '@/levels/catalog';
import { firstUnfinishedLevel, summarizeProgress } from '@/store/progress';
import { useProgressStore } from '@/store/progress-store';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Title/menu screen: primary action continues at the first unfinished level; the
 * dedicated level-map route owns direct selection. All 100 generated levels are
 * selectable in this build; chapter gating is T7 work.
 */
export function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const data = useProgressStore((state) => state.data);
  const hydrated = useProgressStore((state) => state.hydrated);
  const loadError = useProgressStore((state) => state.loadError);
  const hydrate = useProgressStore((state) => state.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <View style={[styles.root, styles.loadingRoot]}>
        <SignalMark width={210} />
        <ActivityIndicator color={colors.powered} size="small" />
        <Text style={styles.loadingText}>CALIBRATING SIGNAL</Text>
      </View>
    );
  }

  const summary = summarizeProgress(data, LEVEL_COUNT);
  const nextLevel = firstUnfinishedLevel(data, LEVEL_COUNT);
  const continueId = nextLevel ?? 1;
  const allDone = nextLevel === null;
  const openLevel = (id: number): void => {
    router.push({ pathname: '/play/[id]', params: { id: String(id) } });
  };

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.ambientTop} />
      <View pointerEvents="none" style={styles.ambientLeft} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            minHeight: height,
            paddingTop: insets.top + spacing.lg,
            paddingBottom: insets.bottom + spacing.lg,
          },
        ]}
      >
        <View style={styles.hero}>
          <Text style={styles.kicker}>CIRCUIT · LIGHT · LOGIC</Text>
          <SignalMark width={252} />
          <Text style={styles.title}>{'THE LAST\nSIGNAL'}</Text>
          <Text style={styles.tagline}>
            Every receiver is dark.{'\n'}Turn the circuit. Bring them back.
          </Text>
        </View>

        <View style={styles.panel}>
          {loadError !== null ? (
            <View style={styles.warning}>
              <Text style={styles.warningText} selectable>
                {loadError}
              </Text>
            </View>
          ) : null}

          <View style={styles.statsCard}>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>RESTORED</Text>
              <Text style={styles.statValue}>
                {summary.completed}
                <Text style={styles.statUnit}> / {LEVEL_COUNT}</Text>
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statLabel}>STARS</Text>
              <Text style={styles.statValue}>
                {summary.stars}
                <Text style={styles.statUnit}> / {LEVEL_COUNT * 3}</Text>
              </Text>
            </View>
          </View>

          <PressableScale
            style={styles.primaryButton}
            accessibilityRole="button"
            accessibilityLabel={
              allDone ? 'Play again from level 1' : `Continue at level ${continueId}`
            }
            onPress={() => openLevel(continueId)}
          >
            <View style={styles.primaryCopy}>
              <Text style={styles.primaryEyebrow}>
                {allDone ? 'ALL SIGNALS RESTORED' : 'PICK UP THE SIGNAL'}
              </Text>
              <Text style={styles.primaryLabel}>
                {allDone ? 'PLAY AGAIN' : `LEVEL ${pad2(continueId)}`}
              </Text>
            </View>
            <Text style={styles.primaryArrow}>→</Text>
          </PressableScale>

          <PressableScale
            style={styles.secondaryButton}
            accessibilityRole="button"
            accessibilityLabel="Open level map"
            onPress={() => router.push('/levels')}
          >
            <Text style={styles.secondaryLabel}>LEVEL MAP</Text>
            <Text style={styles.secondaryMeta}>
              {summary.completed}/{LEVEL_COUNT} RESTORED
            </Text>
          </PressableScale>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerHint}>
            Tap a tile to rotate clockwise. Undo is one button away.
          </Text>
          {__DEV__ ? (
            <View style={styles.devBlock}>
              <Text style={styles.devLabel}>DEVELOPER CHECKS</Text>
              <View style={styles.devRow}>
                <PressableScale
                  style={styles.devButton}
                  accessibilityRole="button"
                  accessibilityLabel="Open ads debug screen"
                  onPress={() => router.push('/ads-debug')}
                >
                  <Text style={styles.devButtonText}>ADS</Text>
                </PressableScale>
                <PressableScale
                  style={styles.devButton}
                  accessibilityRole="button"
                  accessibilityLabel="Open audio and haptics debug screen"
                  onPress={() => router.push('/audio-debug')}
                >
                  <Text style={styles.devButtonText}>AUDIO + HAPTICS</Text>
                </PressableScale>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingRoot: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
  },
  ambientTop: {
    position: 'absolute',
    top: -160,
    right: -150,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: colors.poweredDim,
    opacity: 0.26,
  },
  ambientLeft: {
    position: 'absolute',
    bottom: 40,
    left: -170,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: colors.poweredDim,
    opacity: 0.1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  hero: {
    alignItems: 'center',
  },
  kicker: {
    color: colors.powered,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.1,
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 38,
    lineHeight: 43,
    fontWeight: '800',
    letterSpacing: 4.2,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  tagline: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  panel: {
    gap: spacing.sm,
  },
  warning: {
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  warningText: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 17,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    marginBottom: spacing.xs,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 38,
    backgroundColor: colors.border,
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.7,
  },
  statValue: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statUnit: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  primaryButton: {
    minHeight: 68,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.powered,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  primaryCopy: {
    flexShrink: 1,
    gap: 3,
  },
  primaryEyebrow: {
    color: colors.background,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
    opacity: 0.72,
  },
  primaryLabel: {
    color: colors.background,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  primaryArrow: {
    color: colors.background,
    fontSize: 28,
    fontWeight: '700',
    marginLeft: spacing.md,
  },
  secondaryButton: {
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.25,
  },
  secondaryMeta: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.9,
  },
  footer: {
    alignItems: 'center',
    gap: spacing.md,
  },
  footerHint: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  devBlock: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  devLabel: {
    color: colors.textMuted,
    fontSize: 8,
    letterSpacing: 1.7,
    fontWeight: '700',
  },
  devRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  devButton: {
    minHeight: 40,
    minWidth: 76,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  devButtonText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
});
