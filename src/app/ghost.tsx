// Ghost — caught is not out. Watch the hunt live, and count the
// decoys you will get when the full ghost rules land.

import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FONTS, FROST, formatTime } from '../game/frost';
import { useGame } from '../game/GameContext';
import { Pill, RoundOver } from '../components/FrostScreen';

export default function Ghost() {
  const game = useGame();
  const left = game.hiders.filter(
    (h) => !game.caughtSlots.has(h.slot),
  ).length;

  return (
    <View style={styles.container}>
      <View style={styles.pills}>
        <Pill>Caught</Pill>
        <Pill>{formatTime(game.timeLeft)} left</Pill>
      </View>
      <Text style={styles.title}>You are a Ghost</Text>
      <Text style={styles.lede}>
        Caught is not out. Stay in the game, follow the hunt, and haunt the
        living.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Still hunting</Text>
        <Text style={styles.cardValue}>
          {left} hider{left === 1 ? '' : 's'} left
        </Text>
        <Text style={styles.cardNote}>
          Ghosts watch the trail melt in real time — you see what the
          hunters feel.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Decoys</Text>
        <Text style={styles.cardValue}>3</Text>
        <Text style={styles.cardNote}>
          Ghost decoys arrive with the full ghost rules in the next update —
          for now, the count is yours to hold.
        </Text>
      </View>

      <TouchableOpacity style={styles.button} onPress={game.resetToLobby}>
        <Text style={styles.buttonText}>Back to lobby</Text>
      </TouchableOpacity>

      {game.roundResult ? (
        <RoundOver result={game.roundResult} onLobby={game.resetToLobby} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: FROST.paper,
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 32,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  title: {
    fontSize: 48,
    fontFamily: FONTS.heading,
    color: FROST.ink,
    marginTop: 20,
  },
  lede: {
    fontSize: 18,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 26,
    marginTop: 8,
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: FROST.line,
    borderRadius: 18,
    padding: 18,
    marginTop: 12,
  },
  cardLabel: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    color: FROST.muted,
    letterSpacing: 1,
  },
  cardValue: {
    fontSize: 32,
    fontFamily: FONTS.heading,
    color: FROST.ink,
    marginTop: 4,
  },
  cardNote: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 24,
    marginTop: 6,
  },
  button: {
    backgroundColor: FROST.deep,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonText: {
    fontSize: 20,
    fontFamily: FONTS.bodyBold,
    color: '#ffffff',
  },
});
