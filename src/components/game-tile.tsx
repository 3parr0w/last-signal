import { Fragment, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { createTile, getConnections, isRotatable, rotateDirection } from '@/engine/tiles';
import { DIRECTIONS, type Direction, type Rotation, type Tile } from '@/engine/types';
import { colors } from '@/theme/colors';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ROTATION_DURATION_MS = 140;

interface GameTileProps {
  readonly tile: Tile;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** Rotation of this cell in the level's initial board; base for unwrapped turns. */
  readonly initialRotation: Rotation;
  readonly turns: number;
  readonly powered: boolean;
  readonly activeMask: number;
  readonly disabled: boolean;
  readonly onPress: (x: number, y: number) => void;
}

function edgePoint(direction: Direction, center: number, size: number): [number, number] {
  if (direction === 'N') return [center, 0];
  if (direction === 'E') return [size, center];
  if (direction === 'S') return [center, size];
  return [0, center];
}

function tileAccessibilityLabel(tile: Tile, x: number, y: number, powered: boolean): string {
  const cell = `row ${y + 1}, column ${x + 1}`;
  if (isRotatable(tile)) {
    return `${tile.type} tile, ${powered ? 'powered' : 'unpowered'}, ${cell}. Double tap to rotate clockwise.`;
  }
  if ((tile.type === 'straight' || tile.type === 'corner' || tile.type === 'tee') && tile.locked) {
    return `Locked ${tile.type} tile, ${powered ? 'powered' : 'unpowered'}, ${cell}.`;
  }
  if (tile.type === 'source') return `Source, ${cell}.`;
  if (tile.type === 'target') {
    return `Receiver, ${powered ? 'powered' : 'unpowered'}, ${cell}.`;
  }
  return `${tile.type} cell, ${cell}.`;
}

function LockBadge({ size }: { readonly size: number }) {
  const badgeSize = Math.max(12, size * 0.24);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.lockBadge,
        {
          top: size * 0.05,
          right: size * 0.05,
          width: badgeSize,
          height: badgeSize,
          borderRadius: badgeSize / 2,
        },
      ]}
    >
      <Svg width={badgeSize * 0.64} height={badgeSize * 0.64} viewBox="0 0 12 12">
        <Path
          d="M3.4 5V3.5a2.6 2.6 0 0 1 5.2 0V5"
          fill="none"
          stroke={colors.textMuted}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <Rect x="2" y="5" width="8" height="5.2" rx="1.3" fill={colors.textMuted} />
      </Svg>
    </View>
  );
}

interface TileArtProps {
  readonly tile: Tile;
  readonly size: number;
  readonly powered: boolean;
  readonly activeMask: number;
}

function TileArt({ tile, size, powered, activeMask }: TileArtProps) {
  const center = size / 2;
  const inset = Math.max(1.3, size * 0.04);
  const radius = Math.max(5, size * 0.19);
  const stroke = Math.max(3.2, size * 0.105);
  const isObstacle = tile.type === 'obstacle';
  const isEmpty = tile.type === 'empty';
  const baseConnections = getConnections(createTile(tile.type, 0));

  return (
    <Svg width={size} height={size}>
      <Rect
        x={inset}
        y={inset}
        width={size - inset * 2}
        height={size - inset * 2}
        rx={radius}
        fill={isEmpty ? colors.surface : powered ? colors.poweredSurface : colors.surface}
        fillOpacity={isEmpty ? 0.25 : 1}
        stroke={
          isObstacle
            ? colors.obstacle
            : powered
              ? colors.powered
              : isEmpty
                ? colors.border
                : colors.border
        }
        strokeOpacity={isObstacle ? 0.55 : powered ? 0.78 : isEmpty ? 0.35 : 1}
        strokeWidth={powered ? Math.max(1.3, stroke * 0.25) : 1.1}
      />

      {isObstacle ? (
        <>
          <Line
            x1={size * 0.31}
            y1={size * 0.31}
            x2={size * 0.69}
            y2={size * 0.69}
            stroke={colors.obstacle}
            strokeOpacity="0.75"
            strokeWidth={Math.max(1.8, size * 0.055)}
            strokeLinecap="round"
          />
          <Line
            x1={size * 0.69}
            y1={size * 0.31}
            x2={size * 0.31}
            y2={size * 0.69}
            stroke={colors.obstacle}
            strokeOpacity="0.75"
            strokeWidth={Math.max(1.8, size * 0.055)}
            strokeLinecap="round"
          />
        </>
      ) : null}

      {isEmpty ? (
        <Circle cx={center} cy={center} r={Math.max(1.1, size * 0.028)} fill={colors.border} />
      ) : null}

      {!isObstacle && !isEmpty
        ? baseConnections.map((baseDirection) => {
            const actualDirection = rotateDirection(baseDirection, tile.rotation);
            const bit = 1 << DIRECTIONS.indexOf(actualDirection);
            const active = powered && (activeMask & bit) !== 0;
            const [ex, ey] = edgePoint(baseDirection, center, size);
            const inactiveStroke = active ? colors.powered : colors.inactive;
            return (
              <Fragment key={baseDirection}>
                {active ? (
                  <Line
                    x1={center}
                    y1={center}
                    x2={ex}
                    y2={ey}
                    stroke={colors.powered}
                    strokeOpacity="0.22"
                    strokeWidth={stroke * 2.1}
                    strokeLinecap="round"
                  />
                ) : null}
                <Line
                  x1={center}
                  y1={center}
                  x2={ex}
                  y2={ey}
                  stroke={inactiveStroke}
                  strokeWidth={active ? stroke : stroke * 0.78}
                  strokeLinecap="round"
                />
              </Fragment>
            );
          })
        : null}

      {tile.type === 'source' ? (
        <>
          <Circle cx={center} cy={center} r={size * 0.2} fill={colors.powered} fillOpacity="0.12" />
          <Circle cx={center} cy={center} r={size * 0.11} fill={colors.powered} />
          <Circle cx={center} cy={center} r={size * 0.043} fill={colors.background} />
        </>
      ) : null}

      {tile.type === 'target' ? (
        <>
          {powered ? (
            <Circle
              cx={center}
              cy={center}
              r={size * 0.26}
              fill={colors.powered}
              fillOpacity="0.1"
            />
          ) : null}
          <Circle
            cx={center}
            cy={center}
            r={size * 0.14}
            fill={powered ? colors.powered : 'none'}
            stroke={powered ? colors.powered : colors.textMuted}
            strokeWidth={powered ? Math.max(2, size * 0.045) : Math.max(1.5, size * 0.032)}
            strokeDasharray={powered ? undefined : '2 2.2'}
          />
          <Circle
            cx={center}
            cy={center}
            r={size * 0.05}
            fill={powered ? colors.background : colors.textMuted}
          />
        </>
      ) : null}
    </Svg>
  );
}

/**
 * One SVG tile with derived unwrapped rotation (T3.1/T3.3). The logical rotation,
 * taps and signal are already correct in React state; this view only animates the
 * difference on the UI thread and retargets from the current angle on every tap.
 */
export function GameTile({
  tile,
  x,
  y,
  size,
  initialRotation,
  turns,
  powered,
  activeMask,
  disabled,
  onPress,
}: GameTileProps) {
  const reducedMotion = useReducedMotion();
  const targetAngle = initialRotation * 90 + turns * 90;
  const angle = useSharedValue(targetAngle);

  useEffect(() => {
    if (reducedMotion) {
      angle.set(targetAngle);
      return;
    }
    angle.set(
      withTiming(targetAngle, {
        duration: ROTATION_DURATION_MS,
        easing: EASE_OUT,
      }),
    );
  }, [angle, reducedMotion, targetAngle]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));

  const canRotate = isRotatable(tile);
  const showLock =
    tile.locked && (tile.type === 'straight' || tile.type === 'corner' || tile.type === 'tee');
  const isInteractive = canRotate && !disabled;

  return (
    <Pressable
      accessible={tile.type !== 'empty'}
      accessibilityRole={canRotate ? 'button' : 'image'}
      accessibilityLabel={tileAccessibilityLabel(tile, x, y, powered)}
      accessibilityState={canRotate ? { disabled: disabled } : undefined}
      disabled={!isInteractive}
      onPress={() => onPress(x, y)}
      style={({ pressed }) => [
        { width: size, height: size },
        pressed && isInteractive ? styles.pressed : null,
      ]}
    >
      <Animated.View pointerEvents="none" style={[{ width: size, height: size }, animatedStyle]}>
        <TileArt tile={tile} size={size} powered={powered} activeMask={activeMask} />
      </Animated.View>
      {showLock ? <LockBadge size={size} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.9,
  },
  lockBadge: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
