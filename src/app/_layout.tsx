import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque';
import {
  Outfit_400Regular,
  Outfit_600SemiBold,
  Outfit_700Bold,
} from '@expo-google-fonts/outfit';
import { GameProvider, useGame } from '../game/GameContext';

/** Follows the game's navigation targets (round start, caught, lobby). */
function RouteSync() {
  const { navTarget, consumeNavTarget } = useGame();
  const router = useRouter();
  useEffect(() => {
    if (navTarget) {
      router.replace(navTarget as never);
      consumeNavTarget();
    }
  }, [navTarget, router, consumeNavTarget]);
  return null;
}

export default function RootLayout() {
  const [loaded] = useFonts({
    BricolageGrotesque_700Bold,
    Outfit_400Regular,
    Outfit_600SemiBold,
    Outfit_700Bold,
  });
  if (!loaded) return null;
  return (
    <GameProvider>
      <RouteSync />
      <Stack screenOptions={{ headerShown: false }} />
    </GameProvider>
  );
}
