// Lobby — create a game (you are the Hunter) or join one (Hider).
// One big code, said out loud. That's the whole join flow.

import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { State as BleState } from 'react-native-ble-plx';
import { FONTS, FROST, bandForRssi } from '../game/frost';
import { randomCode, useGame } from '../game/GameContext';

export default function Lobby() {
  const game = useGame();
  const [name, setName] = useState('You');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);

  const inLobby = game.role !== null;

  const create = async () => {
    setBusy(true);
    await game.createGame(name, randomCode());
    setBusy(false);
  };

  const join = async () => {
    if (joinCode.trim().length < 4) return;
    setBusy(true);
    await game.joinGame(name, joinCode.trim());
    setBusy(false);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>Cold Trail</Text>
      <Text style={styles.title}>FROST.</Text>
      <Text style={styles.lede}>
        Bluetooth hide and seek. No map — just the trail. Your screen is
        frozen glass. Walk toward the hider and the frost melts.
      </Text>

      <Text style={styles.label}>Bluetooth: {game.btState}</Text>
      {!!game.permNote && <Text style={styles.note}>{game.permNote}</Text>}
      {!game.permsOk && (
        <TouchableOpacity style={styles.buttonGhost} onPress={game.openSettings}>
          <Text style={styles.buttonGhostText}>Open Settings</Text>
        </TouchableOpacity>
      )}
      {!!game.error && <Text style={styles.error}>{game.error}</Text>}

      {!inLobby ? (
        <>
          <Text style={styles.label}>Your name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            maxLength={12}
            placeholder="You"
            placeholderTextColor={FROST.muted}
          />

          <TouchableOpacity
            style={[styles.button, styles.buttonHunter]}
            onPress={create}
            disabled={busy || game.btState !== BleState.PoweredOn}>
            <Text style={styles.buttonText}>Create game — you are the Hunter</Text>
          </TouchableOpacity>

          <View style={styles.joinRow}>
            <TextInput
              style={[styles.input, styles.codeInput]}
              value={joinCode}
              onChangeText={(t) => setJoinCode(t.toUpperCase().replace(/[^A-Z]/g, ''))}
              maxLength={4}
              placeholder="CODE"
              placeholderTextColor={FROST.muted}
              autoCapitalize="characters"
            />
            <TouchableOpacity
              style={[styles.button, styles.buttonHider]}
              onPress={join}
              disabled={busy || joinCode.length < 4 || game.btState !== BleState.PoweredOn}>
              <Text style={styles.buttonText}>Join — you are a Hider</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.note}>
            Say the code out loud. That is the whole join flow.
          </Text>
        </>
      ) : (
        <>
          <Text style={styles.label}>Game code — say it out loud</Text>
          <View style={styles.tiles}>
            {game.code.split('').map((c, i) => (
              <View key={i} style={styles.tile}>
                <Text style={styles.tileText}>{c}</Text>
              </View>
            ))}
          </View>

          {game.role === 'hunter' ? (
            <>
              <Text style={styles.label}>
                Hiders found ({game.hiders.length})
              </Text>
              {game.hiders.length === 0 ? (
                <Text style={styles.note}>
                  Waiting for hiders to join… they enter your code and
                  appear here.
                </Text>
              ) : (
                game.hiders.map((h) => {
                  const band = bandForRssi(h.rssi);
                  return (
                    <View key={h.deviceId} style={styles.row}>
                      <Text style={styles.rowName}>Hider {h.slot + 1}</Text>
                      <Text style={[styles.rowBand, { color: band.wordColor }]}>
                        {band.band}
                      </Text>
                      <Text style={styles.rowRssi}>{h.rssi} dBm</Text>
                    </View>
                  );
                })
              )}
              <TouchableOpacity
                style={[
                  styles.button,
                  styles.buttonHunter,
                  game.hiders.length === 0 ? styles.buttonDisabled : null,
                ]}
                onPress={() => void game.startRound()}
                disabled={game.hiders.length === 0}>
                <Text style={styles.buttonText}>Start hunt</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.label}>Players</Text>
              <View style={styles.row}>
                <Text style={styles.rowName}>
                  {game.hunterSeen
                    ? 'The Hunter is here'
                    : 'Waiting for the Hunter…'}
                </Text>
              </View>
              {game.hiders
                .filter((h) => h.slot !== game.slot)
                .map((h) => (
                  <View key={h.deviceId} style={styles.row}>
                    <Text style={styles.rowName}>Hider {h.slot + 1}</Text>
                    <Text style={styles.rowRssi}>{h.rssi} dBm</Text>
                  </View>
                ))}
              <Text style={styles.note}>
                Your role stays secret until the hunt starts. One of you is
                the Mole.
              </Text>
              <Text style={styles.note}>
                Waiting for the Hunter to start the hunt…
              </Text>
            </>
          )}

          <TouchableOpacity
            style={styles.buttonGhost}
            onPress={game.resetToLobby}>
            <Text style={styles.buttonGhostText}>Leave game</Text>
          </TouchableOpacity>
        </>
      )}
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
    fontSize: 72,
    fontFamily: FONTS.heading,
    color: FROST.ink,
    letterSpacing: -2,
    marginTop: 4,
  },
  lede: {
    fontSize: 18,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 26,
    marginTop: 8,
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontFamily: FONTS.bodyBold,
    color: FROST.ink,
    marginTop: 16,
    marginBottom: 8,
  },
  note: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 24,
    marginVertical: 6,
  },
  error: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: '#dc2626',
    lineHeight: 24,
    marginVertical: 6,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: FROST.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 20,
    fontFamily: FONTS.bodySemi,
    color: FROST.ink,
  },
  joinRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  codeInput: {
    width: 110,
    textAlign: 'center',
    letterSpacing: 4,
  },
  button: {
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonHunter: { backgroundColor: FROST.ember, flex: 1 },
  buttonHider: { backgroundColor: FROST.deep, flex: 1 },
  buttonDisabled: { opacity: 0.4 },
  buttonText: {
    fontSize: 18,
    fontFamily: FONTS.bodyBold,
    color: '#ffffff',
    textAlign: 'center',
  },
  buttonGhost: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: FROST.line,
    backgroundColor: '#ffffff',
  },
  buttonGhostText: {
    fontSize: 16,
    fontFamily: FONTS.bodyBold,
    color: FROST.ink,
  },
  tiles: { flexDirection: 'row', gap: 10, marginVertical: 8 },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: FROST.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { fontSize: 34, fontFamily: FONTS.heading, color: FROST.ink },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: FROST.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 8,
    gap: 8,
  },
  rowName: { flex: 1, fontSize: 18, fontFamily: FONTS.bodySemi, color: FROST.ink },
  rowBand: { fontSize: 16, fontFamily: FONTS.bodyBold, width: 64, textAlign: 'right' },
  rowRssi: { fontSize: 16, fontFamily: FONTS.body, color: FROST.muted },
});
