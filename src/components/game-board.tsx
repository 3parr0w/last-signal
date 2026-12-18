import { memo, useMemo } from 'react';
import { View } from 'react-native';

import { GameTile } from '@/components/game-tile';
import { activePortMasks } from '@/features/game/visual-state';
import type { SignalResult } from '@/engine/signal';
import type { Board, Rotation } from '@/engine/types';
import { colors } from '@/theme/colors';

interface GameBoardProps {
  readonly board: Board;
  readonly initialBoard: Board;
  readonly turns: readonly number[];
  readonly signal: SignalResult;
  readonly cellSize: number;
  readonly disabled: boolean;
  readonly onTilePress: (x: number, y: number) => void;
}

const FRAME_SIZE = 10;

function GameBoardView({
  board,
  initialBoard,
  turns,
  signal,
  cellSize,
  disabled,
  onTilePress,
}: GameBoardProps) {
  const masks = useMemo(() => activePortMasks(board, signal), [board, signal]);
  const width = cellSize * board.width;
  const height = cellSize * board.height;

  return (
    <View
      style={{
        width: width + FRAME_SIZE,
        height: height + FRAME_SIZE,
        padding: 4,
        borderRadius: Math.max(16, cellSize * 0.34),
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
      }}
    >
      <View
        style={{
          width,
          height,
          flexDirection: 'row',
          flexWrap: 'wrap',
        }}
      >
        {board.cells.map((tile, index) => {
          const initial = initialBoard.cells[index];
          const initialRotation = (initial?.rotation ?? tile.rotation) as Rotation;
          return (
            <GameTile
              key={index}
              tile={tile}
              x={index % board.width}
              y={Math.floor(index / board.width)}
              size={cellSize}
              initialRotation={initialRotation}
              turns={turns[index] ?? 0}
              powered={signal.powered.has(index)}
              activeMask={masks[index] ?? 0}
              disabled={disabled}
              onPress={onTilePress}
            />
          );
        })}
      </View>
    </View>
  );
}

/** Memoized board; signal-derived active masks are computed once per board change. */
export const GameBoard = memo(GameBoardView);
