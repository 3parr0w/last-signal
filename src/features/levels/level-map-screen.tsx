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
import { StarRow } from '@/components/star-row';
import { LEVEL_COUNT } from '@/levels/catalog';
import { getLevelProgress, summarizeProgress } from '@/store/progress';
import { useProgressStore } from '@/store/progress-store';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';

const GROUP_SIZE = 10;
const COLUMN_COUNT = 5;
const GRID_GAP = spacing.sm;

export function LevelMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const data = useProgressStore((state) => state.data);
  const hydrated = useProgressStore((state) => state.hydrated);
  const hydrate = useProgressStore((state) => state.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const goBack = (): void => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (!hydrated) {
    return (
      <View style={[styles.root, styles.loading]}>
        <ActivityIndicator color={colors.powered} />
        <Text style={styles.loadingText}>LOADING SIGNAL MAP</Text>
      </View>
    );
  }

  const summary = summarizeProgress(data, LEVEL_COUNT);
  const gridWidth = Math.min(width - spacing.lg * 2, 500);
  const cellSize = Math.floor((gridWidth - GRID_GAP * (COLUMN_COUNT - 1)) / COLUMN_COUNT);
  const groupCount = Math.ceil(LEVEL_COUNT / GROUP_SIZE);

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.ambient} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.sm,
            paddingBottom: insets.bottom + spacing.xl,
          },
        ]}
      >
        <View style={styles.header}>
          <PressableScale
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back to home"
            onPress={goBack}
          >
            <Text style={styles.backGlyph}>←</Text>
          </PressableScale>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>SIGNAL NETWORK</Text>
            <Text style={styles.title}>LEVEL MAP</Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryStat}>
            <Text style={styles.summaryLabel}>RESTORED</Text>
            <Text style={styles.summaryValue}>
              {summary.completed}
              <Text style={styles.summaryUnit}> / {LEVEL_COUNT}</Text>
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryLabel}>STARS</Text>
            <Text style={styles.summaryValue}>
              {summary.stars}
              <Text style={styles.summaryUnit}> / {LEVEL_COUNT * 3}</Text>
            </Text>
          </View>
        </View>

        <View style={[styles.groups, { width: gridWidth, alignSelf: 'center' }]}>
          {Array.from({ length: groupCount }, (_, groupIndex) => {
            const start = groupIndex * GROUP_SIZE + 1;
            const end = Math.min(LEVEL_COUNT, start + GROUP_SIZE - 1);
            let restored = 0;
            for (let id = start; id <= end; id += 1) {
              if (getLevelProgress(data, id) !== undefined) restored += 1;
            }
            return (
              <View key={start} style={styles.group}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupTitle}>
                    SIGNALS {String(start).padStart(2, '0')}–{String(end).padStart(2, '0')}
                  </Text>
                  <Text style={styles.groupMeta}>
                    {restored}/{end - start + 1}
                  </Text>
                </View>
                <View style={styles.grid}>
                  {Array.from({ length: end - start + 1 }, (_, offset) => {
                    const id = start + offset;
                    const progress = getLevelProgress(data, id);
                    const stars = progress?.stars ?? 0;
                    const completed = progress !== undefined;
                    const label = completed
                      ? `Level ${id}, completed with ${stars} of 3 stars`
                      : `Level ${id}, not completed`;
                    return (
                      <PressableScale
                        key={id}
                        style={[
                          styles.levelCell,
                          { width: cellSize, height: cellSize },
                          completed ? styles.levelCellDone : null,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={label}
                        onPress={() =>
                          router.push({ pathname: '/play/[id]', params: { id: String(id) } })
                        }
                      >
                        <Text
                          style={[styles.levelNumber, completed ? styles.levelNumberDone : null]}
                        >
                          {String(id).padStart(2, '0')}
                        </Text>
                        <StarRow stars={stars} size={9} gap={1} />
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>

        <Text style={styles.footnote}>All signals are open. Restore them in any order.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  ambient: {
    position: 'absolute',
    top: -180,
    right: -140,
    width: 350,
    height: 350,
    borderRadius: 175,
    backgroundColor: colors.poweredDim,
    opacity: 0.2,
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  backGlyph: {
    color: colors.text,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '600',
  },
  headerCopy: {
    flex: 1,
    gap: 1,
  },
  eyebrow: {
    color: colors.powered,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.7,
  },
  title: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: 2.6,
  },
  headerSpacer: {
    width: 44,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
  },
  summaryStat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 38,
    backgroundColor: colors.border,
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  summaryUnit: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  groups: {
    gap: spacing.lg,
  },
  group: {
    gap: spacing.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  groupTitle: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  groupMeta: {
    color: colors.powered,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  levelCell: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  levelCellDone: {
    borderColor: colors.poweredDim,
    backgroundColor: colors.poweredSurface,
  },
  levelNumber: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.6,
  },
  levelNumberDone: {
    color: colors.text,
  },
  footnote: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
