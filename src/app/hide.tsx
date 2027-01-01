// Hide — the Hider's screen. The same frost from the other side:
// it melts as the Hunter gets close. Your job is to stay frosted.

import { useRouter } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FONTS, FROST, bandForRssi, formatTime } from '../game/frost';
import { useGame } from '../game/GameContext';
import { FrostScreen, Pill, RoundOver } from '../components/FrostScreen';

const HIDER_SUB: Record<string, string> = {
  COLD: 'The Hunter is far. Stay frosted.',
  FAINT: 'The Hunter is near.',
  WARM: 'The Hunter is close. Stay still.',
  HOT: 'The Hunter is right here!',
};

export default function Hide() {
  const game = useGame();
  const router = useRouter();
  const hunterBand = game.hunterPacket
    ? bandForRssi(game.hunterPacket.rssi)
    : bandForRssi(-100);

  return (
    <View style={{ flex: 1 }}>
      <FrostScreen
        band={hunterBand}
        word={hunterBand.band}
        subLine={HIDER_SUB[hunterBand.band]}
        topPills={
          <>
            <Pill>{formatTime(game.timeLeft)}</Pill>
            <Pill accent={game.zoneShrinking}>
              {game.zoneShrinking ? 'Zone shrinking' : 'Zone steady'}
            </Pill>
            {game.noise >= 2 ? (
              <Pill accent>Moving — they can hear you</Pill>
            ) : (
              <Pill>Still — you are frosted</Pill>
            )}
          </>
        }>
        {game.isMole ? (
          <View style={styles.moleCard}>
            <Text style={styles.moleTitle}>You are the Mole</Text>
            <Text style={styles.moleText}>
              You secretly play for the Hunter. Do not get caught helping.
            </Text>
          </View>
        ) : null}

        {game.deceptionSecondsLeft > 0 ? (
          <Text style={styles.powerNote}>
            Deception — silent for {game.deceptionSecondsLeft}s. You are off
            their radar.
          </Text>
        ) : null}
        {game.camouflageSecondsLeft > 0 ? (
          <Text style={styles.powerNote}>
            Camouflage — your signal is sunk to the noise floor for{' '}
            {game.camouflageSecondsLeft}s.
          </Text>
        ) : null}

        <TouchableOpacity
          style={styles.powersButton}
          onPress={() => router.push('/powers')}>
          <Text style={styles.powersButtonText}>Powers</Text>
        </TouchableOpacity>

        <Text style={styles.note}>
          Stay still and your trail stays cold. Move and the Hunter hears
          you coming.
        </Text>
      </FrostScreen>

      {game.roundResult ? (
        <RoundOver result={game.roundResult} onLobby={game.resetToLobby} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  moleCard: {
    backgroundColor: FROST.ink,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  moleTitle: {
    fontSize: 22,
    fontFamily: FONTS.heading,
    color: '#ffffff',
  },
  moleText: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: '#c9dde4',
    lineHeight: 24,
    marginTop: 6,
  },
  powerNote: {
    fontSize: 18,
    fontFamily: FONTS.bodyBold,
    color: FROST.ember,
    textAlign: 'center',
    marginTop: 8,
  },
  powersButton: {
    backgroundColor: FROST.deep,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 16,
  },
  powersButtonText: {
    fontSize: 20,
    fontFamily: FONTS.bodyBold,
    color: '#ffffff',
  },
  note: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 24,
    marginTop: 14,
    textAlign: 'center',
  },
});
