// FrostScreen — the one screen the whole game is. A frozen window:
// the frost melts from the middle out as the signal warms, the big
// word changes colour, the pulse speeds up. From the Frost spec.

import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  FONTS,
  FROST,
  type BandStyle,
} from '../game/frost';

// Fixed crystal positions (fractions of the screen) — deterministic
// so the frost looks the same every render.
const CRYSTALS: { left: number; top: number; size: number }[] = [
  { left: 0.06, top: 0.08, size: 14 },
  { left: 0.82, top: 0.06, size: 18 },
  { left: 0.12, top: 0.3, size: 10 },
  { left: 0.88, top: 0.28, size: 12 },
  { left: 0.04, top: 0.55, size: 16 },
  { left: 0.9, top: 0.58, size: 10 },
  { left: 0.16, top: 0.78, size: 12 },
  { left: 0.78, top: 0.82, size: 16 },
  { left: 0.42, top: 0.05, size: 9 },
  { left: 0.6, top: 0.9, size: 11 },
  { left: 0.3, top: 0.42, size: 8 },
  { left: 0.68, top: 0.38, size: 9 },
];

export function FrostScreen({
  band,
  word,
  subLine,
  topPills,
  children,
}: {
  band: BandStyle;
  word: string;
  subLine: string;
  topPills?: ReactNode;
  children?: ReactNode;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: band.pulseMs / 2,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: band.pulseMs / 2,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [band.pulseMs, pulse]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 0.15],
  });

  return (
    <View style={[styles.container, { backgroundColor: band.background }]}>
      {/* Frost overlay — melts as the signal warms. */}
      <View
        pointerEvents="none"
        style={[
          styles.frost,
          {
            opacity: band.frostOpacity,
            transform: [{ scale: band.frostScale }],
          },
        ]}
      >
        {CRYSTALS.map((c, i) => (
          <View
            key={i}
            style={[
              styles.crystal,
              {
                left: `${c.left * 100}%`,
                top: `${c.top * 100}%`,
                width: c.size,
                height: c.size,
              },
            ]}
          />
        ))}
      </View>

      <View style={styles.content}>
        {topPills ? <View style={styles.pills}>{topPills}</View> : null}

        <View style={styles.meter}>
          <Animated.View
            style={[
              styles.ring,
              {
                borderColor: band.wordColor,
                transform: [{ scale: ringScale }],
                opacity: ringOpacity,
              },
            ]}
          />
          <Text style={[styles.word, { color: band.wordColor }]}>{word}</Text>
          <Text style={styles.subLine}>{subLine}</Text>
        </View>

        <View style={styles.body}>{children}</View>
      </View>
    </View>
  );
}

export function Pill({
  children,
  accent,
}: {
  children: ReactNode;
  accent?: boolean;
}) {
  return (
    <View style={[styles.pill, accent ? styles.pillAccent : styles.pillPlain]}>
      <Text style={[styles.pillText, accent ? styles.pillTextAccent : null]}>
        {children}
      </Text>
    </View>
  );
}

export function RoundOver({
  result,
  onLobby,
}: {
  result: 'hiders-win' | 'hunters-win';
  onLobby: () => void;
}) {
  return (
    <View style={styles.overOverlay}>
      <Text style={styles.overTitle}>
        {result === 'hunters-win' ? 'All caught!' : 'Time! Hiders win.'}
      </Text>
      <Text style={styles.overSub}>
        {result === 'hunters-win'
          ? 'The Hunter caught everyone.'
          : 'The trail went cold. The Hiders survived.'}
      </Text>
      <TouchableOpacity style={styles.overButton} onPress={onLobby}>
        <Text style={styles.overButtonText}>Back to lobby</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  frost: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#e8f1f4',
  },
  crystal: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderRadius: 999,
    opacity: 0.85,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 28,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillPlain: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: FROST.line },
  pillAccent: { backgroundColor: FROST.ember },
  pillText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONTS.bodyBold,
    color: FROST.ink,
  },
  pillTextAccent: { color: '#ffffff' },
  meter: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    marginBottom: 12,
  },
  ring: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    borderWidth: 3,
  },
  word: {
    fontSize: 88,
    fontWeight: '800',
    fontFamily: FONTS.heading,
    letterSpacing: -2,
    textAlign: 'center',
  },
  subLine: {
    fontSize: 18,
    fontFamily: FONTS.body,
    color: FROST.muted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 24,
  },
  body: { flex: 1, marginTop: 16 },
  overOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(16, 38, 47, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  overTitle: {
    fontSize: 44,
    fontFamily: FONTS.heading,
    color: '#ffffff',
    textAlign: 'center',
  },
  overSub: {
    fontSize: 18,
    fontFamily: FONTS.body,
    color: '#c9dde4',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 26,
  },
  overButton: {
    backgroundColor: FROST.ember,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 28,
    marginTop: 28,
  },
  overButtonText: {
    fontSize: 20,
    fontFamily: FONTS.bodyBold,
    color: '#ffffff',
  },
});
