// Powers — four powers, plain names, no explaining needed.
// Deception and Camouflage work for real. Decoy and Teleport need
// a second device or a beacon tag, so they say so honestly instead
// of pretending.

import { useRouter } from 'expo-router';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { FONTS, FROST } from '../game/frost';
import { useGame } from '../game/GameContext';

export default function Powers() {
  const game = useGame();
  const router = useRouter();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>Your powers</Text>
      <Text style={styles.title}>Powers</Text>
      <Text style={styles.lede}>
        Four powers. Plain names. No explaining needed.
      </Text>

      {/* Deception — real: stop advertising for 15 seconds. */}
      <View style={styles.row}>
        <View style={styles.iconTile}>
          <Text style={styles.iconText}>Ø</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowName}>Deception</Text>
          <Text style={styles.rowDesc}>
            Send a false signal. Go silent for 15 seconds — vanish off their
            radar.
          </Text>
          <Text style={styles.rowUses}>
            {game.deceptionUses} uses left
            {game.deceptionSecondsLeft > 0
              ? ` · Silent for ${game.deceptionSecondsLeft}s`
              : ''}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.useButton,
            game.deceptionUses === 0 || game.deceptionSecondsLeft > 0
              ? styles.useButtonDisabled
              : null,
          ]}
          onPress={() => void game.useDeception()}
          disabled={
            game.deceptionUses === 0 || game.deceptionSecondsLeft > 0
          }>
          <Text style={styles.useButtonText}>Use</Text>
        </TouchableOpacity>
      </View>

      {/* Camouflage — real: sink the signal to the noise floor for 10s. */}
      <View style={styles.row}>
        <View style={styles.iconTile}>
          <Text style={styles.iconText}>~</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowName}>Camouflage</Text>
          <Text style={styles.rowDesc}>
            Go quiet for a while. Your signal sinks to the noise floor — you
            read as far away.
          </Text>
          <Text style={styles.rowUses}>
            {game.camouflageUses} uses left
            {game.camouflageSecondsLeft > 0
              ? ` · Quiet for ${game.camouflageSecondsLeft}s`
              : ''}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.useButton,
            game.camouflageUses === 0 || game.camouflageSecondsLeft > 0
              ? styles.useButtonDisabled
              : null,
          ]}
          onPress={() => void game.useCamouflage()}
          disabled={
            game.camouflageUses === 0 || game.camouflageSecondsLeft > 0
          }>
          <Text style={styles.useButtonText}>Use</Text>
        </TouchableOpacity>
      </View>

      {/* Decoy — honestly gated: needs a second device. */}
      <View style={[styles.row, styles.rowGated]}>
        <View style={[styles.iconTile, styles.iconTileGated]}>
          <Text style={styles.iconText}>2</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowName}>Decoy</Text>
          <Text style={styles.rowDesc}>
            Leave a trail that is not yours.
          </Text>
          <Text style={styles.rowGatedNote}>
            Next update — needs a second device
          </Text>
        </View>
      </View>

      {/* Teleport — honestly gated: needs a planted beacon tag. */}
      <View style={[styles.row, styles.rowGated]}>
        <View style={[styles.iconTile, styles.iconTileGated]}>
          <Text style={styles.iconText}>✦</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowName}>Teleport</Text>
          <Text style={styles.rowDesc}>
            Vanish. Reappear elsewhere.
          </Text>
          <Text style={styles.rowGatedNote}>
            Next update — needs a beacon tag
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.replace('/hide')}>
        <Text style={styles.backButtonText}>Back to hiding</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: FROST.paper },
  container: { paddingHorizontal: 20, paddingTop: 64, paddingBottom: 40 },
  eyebrow: {
    fontSize: 16,
    fontFamily: FONTS.bodyBold,
    color: FROST.frost,
    letterSpacing: 2,
  },
  title: {
    fontSize: 56,
    fontFamily: FONTS.heading,
    color: FROST.ink,
    marginTop: 4,
  },
  lede: {
    fontSize: 18,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 26,
    marginTop: 6,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: FROST.line,
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
    gap: 12,
  },
  rowGated: { opacity: 0.6 },
  iconTile: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: FROST.ice,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTileGated: { backgroundColor: FROST.ice2 },
  iconText: { fontSize: 26, fontFamily: FONTS.heading, color: FROST.deep },
  rowBody: { flex: 1 },
  rowName: { fontSize: 21, fontFamily: FONTS.bodyBold, color: FROST.ink },
  rowDesc: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 22,
    marginTop: 2,
  },
  rowUses: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    color: FROST.deep,
    marginTop: 6,
  },
  rowGatedNote: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    color: FROST.muted,
    marginTop: 6,
  },
  useButton: {
    backgroundColor: FROST.ember,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  useButtonDisabled: { opacity: 0.35 },
  useButtonText: {
    fontSize: 16,
    fontFamily: FONTS.bodyBold,
    color: '#ffffff',
  },
  backButton: {
    backgroundColor: FROST.deep,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 20,
  },
  backButtonText: {
    fontSize: 20,
    fontFamily: FONTS.bodyBold,
    color: '#ffffff',
  },
});
