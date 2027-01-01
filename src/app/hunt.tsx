// Hunt — the Hunter's screen. One frozen window, one big word,
// one decision: TAG when it is HOT.

import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FONTS, FROST, bandForRssi, formatTime } from '../game/frost';
import { useGame } from '../game/GameContext';
import { FrostScreen, Pill, RoundOver } from '../components/FrostScreen';

export default function Hunt() {
  const game = useGame();
  const tracked = game.hiders.find((h) => h.slot === game.trackedSlot) ?? null;
  const band = tracked ? bandForRssi(tracked.rssi) : bandForRssi(-100);
  const left = game.hiders.filter(
    (h) => !game.caughtSlots.has(h.slot),
  ).length;

  return (
    <View style={{ flex: 1 }}>
      <FrostScreen
        band={band}
        word={tracked ? band.band : 'COLD'}
        subLine={tracked ? band.subLine : 'No one tracked yet. Tap a hider below.'}
        topPills={
          <>
            <Pill>{formatTime(game.timeLeft)}</Pill>
            <Pill accent={game.zoneShrinking}>
              {game.zoneShrinking ? 'Zone shrinking' : 'Zone steady'}
            </Pill>
            <Pill>
              {left} left
            </Pill>
          </>
        }>
        {tracked && tracked.noise >= 2 ? (
          <Text style={styles.noisy}>NOISY — they are moving. Follow it.</Text>
        ) : null}

        {game.hiders.length === 0 ? (
          <Text style={styles.note}>
            No hiders in range yet. Walk around — signals appear as hiders
            get close.
          </Text>
        ) : (
          game.hiders.map((h) => {
            const hb = bandForRssi(h.rssi);
            const isTracked = h.slot === game.trackedSlot;
            const isCaught = game.caughtSlots.has(h.slot);
            return (
              <TouchableOpacity
                key={h.deviceId}
                style={[
                  styles.row,
                  isTracked ? styles.rowTracked : null,
                  isCaught ? styles.rowCaught : null,
                ]}
                onPress={() =>
                  game.setTrackedSlot(isTracked ? null : h.slot)
                }
                disabled={isCaught}>
                <Text style={styles.rowName}>Hider {h.slot + 1}</Text>
                {h.noise >= 2 && !isCaught ? (
                  <Text style={styles.rowNoisy}>NOISY</Text>
                ) : null}
                <Text style={[styles.rowBand, { color: hb.wordColor }]}>
                  {isCaught ? 'CAUGHT' : hb.band}
                </Text>
                <Text style={styles.rowRssi}>{h.rssi} dBm</Text>
              </TouchableOpacity>
            );
          })
        )}

        {tracked && band.band === 'HOT' && !game.caughtSlots.has(tracked.slot) ? (
          <TouchableOpacity
            style={styles.tagButton}
            onPress={() => void game.tagTracked()}>
            <Text style={styles.tagText}>TAG!</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.note}>
          Movement makes noise. They can hear you coming.
        </Text>
      </FrostScreen>

      {game.roundResult ? (
        <RoundOver result={game.roundResult} onLobby={game.resetToLobby} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: FROST.muted,
    lineHeight: 24,
    marginTop: 12,
    textAlign: 'center',
  },
  noisy: {
    fontSize: 18,
    fontFamily: FONTS.bodyBold,
    color: FROST.ember,
    textAlign: 'center',
    marginBottom: 8,
  },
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
  rowTracked: { borderColor: FROST.ember, borderWidth: 2 },
  rowCaught: { opacity: 0.45 },
  rowName: {
    flex: 1,
    fontSize: 18,
    fontFamily: FONTS.bodySemi,
    color: FROST.ink,
  },
  rowNoisy: { fontSize: 14, fontFamily: FONTS.bodyBold, color: FROST.ember },
  rowBand: {
    fontSize: 16,
    fontFamily: FONTS.bodyBold,
    width: 64,
    textAlign: 'right',
  },
  rowRssi: { fontSize: 16, fontFamily: FONTS.body, color: FROST.muted },
  tagButton: {
    backgroundColor: FROST.ember,
    borderRadius: 18,
    paddingVertical: 22,
    alignItems: 'center',
    marginTop: 20,
  },
  tagText: { fontSize: 28, fontFamily: FONTS.heading, color: '#ffffff' },
});
