import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Linking,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BleManager, Device, State } from 'react-native-ble-plx';

type Tracked = {
  id: string;
  name: string;
  rawRssi: number;
  smoothedRssi: number;
  lastSeen: number;
  count: number;
};

const ALPHA = 0.25; // EMA smoothing — higher = twitchier, lower = slower
const STALE_MS = 15000;

function bandFor(rssi: number): { label: string; color: string } {
  if (rssi >= -55) return { label: 'HERE', color: '#22c55e' };
  if (rssi >= -68) return { label: 'HOT', color: '#ef4444' };
  if (rssi >= -78) return { label: 'WARM', color: '#f97316' };
  if (rssi >= -88) return { label: 'COLD', color: '#3b82f6' };
  return { label: 'FAINT', color: '#94a3b8' };
}

function displayName(d: Device): string {
  return d.name || d.localName || `Unknown (${d.id.slice(0, 8)})`;
}

export default function App() {
  const managerRef = useRef<BleManager | null>(null);
  const devicesRef = useRef<Map<string, Tracked>>(new Map());
  const [btState, setBtState] = useState<State>(State.Unknown);
  const [permNote, setPermNote] = useState('Permissions not requested yet.');
  const [permsOk, setPermsOk] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [devices, setDevices] = useState<Tracked[]>([]);
  const [trackedId, setTrackedId] = useState<string | null>(null);

  useEffect(() => {
    const manager = new BleManager();
    managerRef.current = manager;
    const sub = manager.onStateChange((state) => setBtState(state), true);
    // Flush the ref map to state twice a second so the list stays live
    // without re-rendering on every single advertisement.
    const timer = setInterval(() => {
      const now = Date.now();
      const map = devicesRef.current;
      let changed = false;
      for (const [id, t] of map) {
        if (now - t.lastSeen > STALE_MS) { map.delete(id); changed = true; }
      }
      setDevices(
        [...map.values()].sort((a, b) => b.smoothedRssi - a.smoothedRssi),
      );
      void changed;
    }, 500);
    return () => {
      clearInterval(timer);
      sub.remove();
      manager.stopDeviceScan().catch(() => undefined);
      manager.destroy();
      managerRef.current = null;
    };
  }, []);

  const requestPermissions = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    const wanted: string[] = [];
    if (Platform.Version >= 31) {
      wanted.push(
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      );
    }
    wanted.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    const result = await PermissionsAndroid.requestMultiple(
      wanted as never,
    );
    const denied = Object.entries(result).filter(
      ([, v]) => v !== PermissionsAndroid.RESULTS.GRANTED,
    );
    if (denied.length > 0) {
      setPermsOk(false);
      setPermNote(
        `Denied: ${denied.map(([k]) => k.split('.').pop()).join(', ')}. ` +
          'Scanning needs Bluetooth and Location — allow them in Settings.',
      );
      return false;
    }
    setPermsOk(true);
    setPermNote('Bluetooth and Location allowed.');
    return true;
  };

  const startScan = async () => {
    setScanError('');
    const ok = await requestPermissions();
    if (!ok) return;
    const manager = managerRef.current;
    if (!manager) return;
    if (btState !== State.PoweredOn) {
      setScanError('Bluetooth is not on. Turn Bluetooth on and try again.');
      return;
    }
    setScanning(true);
    manager
      .startDeviceScan(null, { allowDuplicates: true }, (error, device) => {
        if (error) {
          setScanError(`Scan error: ${error.message}`);
          setScanning(false);
          return;
        }
        if (!device || device.rssi == null) return;
        const map = devicesRef.current;
        const prev = map.get(device.id);
        const smoothed = prev
          ? ALPHA * device.rssi + (1 - ALPHA) * prev.smoothedRssi
          : device.rssi;
        map.set(device.id, {
          id: device.id,
          name: displayName(device),
          rawRssi: device.rssi,
          smoothedRssi: Math.round(smoothed * 10) / 10,
          lastSeen: Date.now(),
          count: (prev?.count ?? 0) + 1,
        });
      })
      .catch((e: Error) => {
        setScanError(`Could not start scan: ${e.message}`);
        setScanning(false);
      });
  };

  const stopScan = () => {
    managerRef.current?.stopDeviceScan().catch(() => undefined);
    setScanning(false);
  };

  const tracked = trackedId ? devices.find((d) => d.id === trackedId) : null;

  if (tracked) {
    const band = bandFor(tracked.smoothedRssi);
    const pct = Math.max(
      0,
      Math.min(100, ((tracked.smoothedRssi + 95) / 65) * 100),
    );
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Tracking</Text>
        <Text style={styles.deviceName}>{tracked.name}</Text>
        <Text style={styles.deviceId}>{tracked.id}</Text>
        <View style={[styles.bandBox, { backgroundColor: band.color }]}>
          <Text style={styles.bandLabel}>{band.label}</Text>
        </View>
        <View style={styles.meterTrack}>
          <View
            style={[styles.meterFill, { width: `${pct}%`, backgroundColor: band.color }]}
          />
        </View>
        <Text style={styles.rssi}>Smoothed: {tracked.smoothedRssi} dBm</Text>
        <Text style={styles.rssi}>Raw: {tracked.rawRssi} dBm</Text>
        <Text style={styles.note}>Updates seen: {tracked.count}</Text>
        <Text style={styles.note}>
          Walk toward the gadget — the meter should climb. Walk away — it
          should fall. Standing still, it should hold roughly steady.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => setTrackedId(null)}>
          <Text style={styles.buttonText}>Back to list</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cold Trail — Signal Test</Text>
      <Text style={styles.note}>Bluetooth: {btState}</Text>
      <Text style={styles.note}>{permNote}</Text>
      {!!scanError && <Text style={styles.error}>{scanError}</Text>}
      {!permsOk && (
        <TouchableOpacity
          style={styles.button}
          onPress={() => Linking.openSettings()}>
          <Text style={styles.buttonText}>Open Settings</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.button}
        onPress={scanning ? stopScan : startScan}>
        <Text style={styles.buttonText}>
          {scanning ? 'Stop scan' : 'Start scan'}
        </Text>
      </TouchableOpacity>
      <Text style={styles.note}>
        {devices.length === 0
          ? 'No devices yet — start a scan near a TV, earbuds, watch or speaker.'
          : `${devices.length} device(s) nearby — tap one to track it.`}
      </Text>
      <FlatList
        data={devices}
        keyExtractor={(d) => d.id}
        renderItem={({ item }) => {
          const band = bandFor(item.smoothedRssi);
          return (
            <TouchableOpacity
              style={styles.row}
              onPress={() => setTrackedId(item.id)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.deviceName}>{item.name}</Text>
                <Text style={styles.deviceId}>{item.id}</Text>
              </View>
              <Text style={[styles.bandMini, { color: band.color }]}>
                {band.label}
              </Text>
              <Text style={styles.rssi}>{item.smoothedRssi} dBm</Text>
            </TouchableOpacity>
          );
        }}
      />
      <Text style={styles.note}>
        Test: pick a gadget in another room, watch the meter from far away,
        then walk toward it. Faint → Cold → Warm → Hot → Here.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 56, backgroundColor: '#0A1128' },
  title: { fontSize: 26, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  deviceName: { fontSize: 18, color: '#fff' },
  deviceId: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  note: { fontSize: 14, color: '#cbd5e1', marginVertical: 6, lineHeight: 20 },
  error: { fontSize: 14, color: '#f87171', marginVertical: 6, lineHeight: 20 },
  button: {
    backgroundColor: '#f59e0b',
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    marginVertical: 8,
  },
  buttonText: { fontSize: 16, fontWeight: 'bold', color: '#0A1128' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    gap: 8,
  },
  bandMini: { fontSize: 14, fontWeight: 'bold', width: 56, textAlign: 'right' },
  rssi: { fontSize: 14, color: '#e2e8f0', width: 76, textAlign: 'right' },
  bandBox: {
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    marginVertical: 20,
  },
  bandLabel: { fontSize: 44, fontWeight: 'bold', color: '#fff' },
  meterTrack: {
    height: 18,
    backgroundColor: '#1e293b',
    borderRadius: 9,
    overflow: 'hidden',
    marginVertical: 12,
  },
  meterFill: { height: '100%', borderRadius: 9 },
});
