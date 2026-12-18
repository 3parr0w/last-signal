import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GameBoard } from '@/components/game-board';
import { PressableScale } from '@/components/pressable-scale';
import { StarRow } from '@/components/star-row';
import { computeSignal } from '@/engine/signal';
import { CompletionOverlay } from '@/features/game/completion-overlay';
import { useGameFeedback } from '@/features/game/use-game-feedback';
import { formatDuration } from '@/features/game/visual-state';
import { getLevel, LEVEL_COUNT } from '@/levels/catalog';
import type { LevelDefinition } from '@/levels/levelSchema';
import { useGameStore, type GameStatus } from '@/store/game-store';
import { getLevelProgress } from '@/store/progress';
import { useProgressStore } from '@/store/progress-store';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';

const INITIAL_APP_STATE = (AppState.currentState ?? 'active') as AppStateStatus;
const BOARD_FRAME = 10;

interface GameScreenProps {
  readonly levelId: number;
}

/**
 * T3.4 route entry. It resolves the stable numeric id through the generated runtime
 * catalog; malformed/unknown ids get the "level unavailable" state instead of crashing
 * (review P1-19).
 */
export function GameScreen({ levelId }: GameScreenProps) {
  const router = useRouter();
  const result = Number.isInteger(levelId) ? getLevel(levelId) : undefined;
  const goBack = (): void => {
    if (router.canGoBack()) router.back();
    else router.replace('/levels');
  };

  if (result === undefined || !result.ok) {
    return (
      <View style={[styles.root, styles.unavailableRoot]}>
        <Text style={styles.unavailableEyebrow}>LEVEL UNAVAILABLE</Text>
        <Text style={styles.unavailableTitle}>SIGNAL LOST</Text>
        <Text style={styles.unavailableText}>
          This level could not be loaded. Return to the map and choose another signal.
        </Text>
        <PressableScale
          style={styles.unavailableButton}
          accessibilityRole="button"
          onPress={goBack}
        >
          <Text style={styles.unavailableButtonText}>BACK TO LEVEL MAP</Text>
        </PressableScale>
      </View>
    );
  }

  return <GameSession key={result.level.id} level={result.level} />;
}

interface GameClockProps {
  readonly status: GameStatus;
}

/** Subscribes only to the timer so one tick/sec does not re-render the board. */
function GameClock({ status }: GameClockProps) {
  const elapsedSeconds = useGameStore((state) => state.elapsedSeconds);
  const tick = useGameStore((state) => state.tick);
  const [appState, setAppState] = useState<AppStateStatus>(INITIAL_APP_STATE);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (status !== 'playing' || appState !== 'active') return undefined;
    const timer = setInterval(() => tick(), 1000);
    return () => clearInterval(timer);
  }, [appState, status, tick]);

  return (
    <View style={styles.hudMetric}>
      <Text style={styles.hudLabel}>TIME</Text>
      <Text style={styles.hudValue}>{formatDuration(elapsedSeconds)}</Text>
    </View>
  );
}

function GameSession({ level }: { readonly level: LevelDefinition }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const startLevel = useGameStore((state) => state.startLevel);
  const storedLevelId = useGameStore((state) => state.levelId);
  const game = useGameStore((state) => state.game);
  const turns = useGameStore((state) => state.turns);
  const status = useGameStore((state) => state.status);
  const stars = useGameStore((state) => state.stars);
  const tapTile = useGameStore((state) => state.tapTile);
  const undo = useGameStore((state) => state.undo);
  const reset = useGameStore((state) => state.reset);
  const recordCompletion = useProgressStore((state) => state.recordCompletion);
  const progressData = useProgressStore((state) => state.data);
  const { playTap, playWin } = useGameFeedback();

  const [completionVisible, setCompletionVisible] = useState(false);
  const [completionSaved, setCompletionSaved] = useState(false);
  const handledWin = useRef<string | null>(null);
  const previousStatus = useRef<GameStatus>(status);
  const mounted = useRef(true);

  useEffect(() => {
    startLevel(level.id);
  }, [level.id, startLevel]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const signal = useMemo(() => (game === null ? null : computeSignal(game.board)), [game]);

  const handleTilePress = useCallback(
    (x: number, y: number) => {
      const moved = tapTile(x, y);
      if (!moved) return;
      playTap();

      // P1-20: persist the completion result before the success animation is revealed.
      const after = useGameStore.getState();
      if (
        after.status !== 'won' ||
        after.stars === null ||
        after.game === null ||
        after.levelId !== level.id
      ) {
        return;
      }
      const key = `${level.id}:${after.game.moves}:${after.stars}`;
      if (handledWin.current === key) return;
      handledWin.current = key;
      void recordCompletion({
        levelId: level.id,
        moves: after.game.moves,
        stars: after.stars,
        timeSeconds: after.elapsedSeconds,
      }).then((saved) => {
        if (!mounted.current) return;
        setCompletionSaved(saved);
        setCompletionVisible(true);
      });
    },
    [level.id, playTap, recordCompletion, tapTile],
  );

  useEffect(() => {
    if (previousStatus.current !== 'won' && status === 'won') playWin();
    previousStatus.current = status;
  }, [playWin, status]);

  const ready = storedLevelId === level.id && game !== null && signal !== null && status !== 'idle';

  if (!ready) {
    return (
      <View style={[styles.root, styles.loadingRoot]}>
        <ActivityIndicator color={colors.powered} />
        <Text style={styles.loadingText}>OPENING SIGNAL</Text>
      </View>
    );
  }

  const moves = game.moves;
  const widthDimension = level.width;
  const heightDimension = level.height;
  const usableHeight = height - insets.top - insets.bottom;
  const boardLimit = Math.min(width - 24, usableHeight * 0.55, 430);
  const cellSize = Math.max(
    24,
    Math.floor((boardLimit - BOARD_FRAME) / Math.max(widthDimension, heightDimension)),
  );
  const boardWidth = cellSize * widthDimension;
  const boardHeight = cellSize * heightDimension;
  const poweredTargets = signal.targetsReached.filter(Boolean).length;
  const bestStars = getLevelProgress(progressData, level.id)?.stars ?? 0;
  const canUndo = status === 'playing' && moves > 0;
  const canReset = status === 'playing' && moves > 0;
  const hasNext = level.id < LEVEL_COUNT;

  const goBack = (): void => {
    if (router.canGoBack()) router.back();
    else router.replace('/levels');
  };
  const goToLevelMap = (): void => {
    router.replace('/levels');
  };
  const handleUndo = (): void => {
    undo();
  };
  const handleReset = (): void => {
    handledWin.current = null;
    reset();
  };
  const handleReplay = (): void => {
    handledWin.current = null;
    setCompletionVisible(false);
    reset();
  };
  const handleNext = (): void => {
    if (hasNext) {
      router.replace({
        pathname: '/play/[id]',
        params: { id: String(level.id + 1) },
      });
    } else {
      goToLevelMap();
    }
  };

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.ambientTop} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.sm,
            paddingBottom: insets.bottom + spacing.sm,
            minHeight: height,
          },
        ]}
      >
        <View style={styles.header}>
          <PressableScale
            style={styles.circleButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={goBack}
          >
            <Text style={styles.backGlyph}>←</Text>
          </PressableScale>
          <View style={styles.headerCenter}>
            <Text style={styles.headerEyebrow}>SIGNAL</Text>
            <Text style={styles.levelTitle}>{String(level.id).padStart(2, '0')}</Text>
          </View>
          <View
            style={styles.dimensionBadge}
            accessible
            accessibilityLabel={`${widthDimension} by ${heightDimension} board`}
          >
            <Text style={styles.dimensionText}>
              {widthDimension}×{heightDimension}
            </Text>
          </View>
        </View>

        <View style={styles.hud}>
          <View style={styles.hudMetric}>
            <Text style={styles.hudLabel}>MOVES</Text>
            <Text style={styles.hudValue}>{String(moves).padStart(2, '0')}</Text>
            <Text style={styles.hudMeta}>OPT {level.optimalMoves}</Text>
          </View>
          <View style={styles.hudDivider} />
          <View style={styles.hudMetric}>
            <Text style={styles.hudLabel}>RECEIVERS</Text>
            <View style={styles.receiverRow}>
              {signal.targetsReached.map((reached, index) => (
                <View
                  key={index}
                  style={[
                    styles.receiverDot,
                    { backgroundColor: reached ? colors.powered : colors.border },
                  ]}
                />
              ))}
              <Text style={styles.hudValue}>
                {poweredTargets}/{signal.targetsReached.length}
              </Text>
            </View>
            <Text style={styles.hudMeta}>ONLINE</Text>
          </View>
          <View style={styles.hudDivider} />
          <GameClock status={status} />
        </View>

        <Text style={styles.instruction}>Tap a tile to rotate clockwise. Link every receiver.</Text>

        <View style={styles.boardArea}>
          <View
            pointerEvents="none"
            style={[
              styles.boardHalo,
              {
                width: boardWidth * 1.06,
                height: boardHeight * 1.06,
                borderRadius: Math.max(28, cellSize * 0.7),
              },
            ]}
          />
          <GameBoard
            board={game.board}
            initialBoard={game.initialBoard}
            turns={turns}
            signal={signal}
            cellSize={cellSize}
            disabled={status !== 'playing'}
            onTilePress={handleTilePress}
          />
        </View>

        <View style={styles.controls}>
          <PressableScale
            style={[styles.controlButton, !canUndo ? styles.controlDisabled : null]}
            disabled={!canUndo}
            accessibilityRole="button"
            accessibilityLabel="Undo last move"
            accessibilityState={{ disabled: !canUndo }}
            onPress={handleUndo}
          >
            <Text style={[styles.controlLabel, !canUndo ? styles.controlLabelDisabled : null]}>
              UNDO
            </Text>
          </PressableScale>
          <PressableScale
            style={[styles.controlButton, !canReset ? styles.controlDisabled : null]}
            disabled={!canReset}
            accessibilityRole="button"
            accessibilityLabel="Reset this level"
            accessibilityState={{ disabled: !canReset }}
            onPress={handleReset}
          >
            <Text style={[styles.controlLabel, !canReset ? styles.controlLabelDisabled : null]}>
              RESET
            </Text>
          </PressableScale>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerLabel}>
            LEVEL {String(level.id).padStart(2, '0')} OF {LEVEL_COUNT}
          </Text>
          <View style={styles.bestRow}>
            <Text style={styles.footerLabel}>BEST</Text>
            <StarRow stars={bestStars} size={12} gap={1} />
          </View>
        </View>
      </ScrollView>

      {status === 'won' && !completionVisible ? (
        <View pointerEvents="none" style={styles.savingPill}>
          <ActivityIndicator color={colors.powered} size="small" />
          <Text style={styles.savingText}>SAVING PROGRESS</Text>
        </View>
      ) : null}

      <CompletionOverlay
        visible={completionVisible}
        levelId={level.id}
        moves={moves}
        optimalMoves={level.optimalMoves}
        elapsedSeconds={useGameStore.getState().elapsedSeconds}
        stars={stars ?? 1}
        saved={completionSaved}
        onNext={handleNext}
        onReplay={handleReplay}
        onLevelMap={goToLevelMap}
      />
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
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
  },
  ambientTop: {
    position: 'absolute',
    top: -190,
    right: -160,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: colors.poweredDim,
    opacity: 0.18,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 12,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backGlyph: {
    color: colors.text,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '600',
  },
  headerCenter: {
    alignItems: 'center',
    gap: 1,
  },
  headerEyebrow: {
    color: colors.powered,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  levelTitle: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: 2.2,
    fontVariant: ['tabular-nums'],
  },
  dimensionBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimensionText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hud: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
  },
  hudMetric: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  hudLabel: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  hudValue: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  hudMeta: {
    color: colors.textMuted,
    fontSize: 7,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  hudDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.border,
  },
  receiverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  receiverDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  instruction: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  boardArea: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  boardHalo: {
    position: 'absolute',
    backgroundColor: colors.powered,
    opacity: 0.035,
  },
  controls: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  controlButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDisabled: {
    opacity: 0.38,
  },
  controlLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  controlLabelDisabled: {
    color: colors.textMuted,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  footerLabel: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.3,
    fontVariant: ['tabular-nums'],
  },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  savingPill: {
    position: 'absolute',
    bottom: 96,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  savingText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  unavailableRoot: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  unavailableEyebrow: {
    color: colors.warning,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  unavailableTitle: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  unavailableText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  unavailableButton: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.poweredDim,
    backgroundColor: colors.poweredSurface,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailableButtonText: {
    color: colors.powered,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
});
