import { useLocalSearchParams } from 'expo-router';

import { GameScreen } from '@/features/game/game-screen';

export default function PlayRoute() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const raw = Array.isArray(params.id) ? params.id[0] : params.id;
  const levelId = raw === undefined ? Number.NaN : Number(raw);
  return <GameScreen levelId={levelId} />;
}
