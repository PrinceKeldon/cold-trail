// Cold Trail BLE protocol — the wire format the whole game runs on.
//
// One 128-bit service UUID identifies Cold Trail advertisements. Each
// advertisement carries 5 bytes of manufacturer data (company 0xFFFF,
// reserved for testing), so the whole packet stays at 30 bytes —
// inside Android's 31-byte advertisement limit.
//
// Payload layout (5 bytes):
//   [0] magic      0xC7 — "this is Cold Trail"
//   [1] codeHash   djb2(code) & 0xFF — the lobby code, hashed
//   [2] roleSlot   bit7 = role (0 hider, 1 hunter), bits 0-6 = slot (0-127)
//   [3] state      hider: bits 0-1 noise 0-3, bit 2 camouflage
//                  hunter: 0 lobby, 1 round active, 2 tagged
//   [4] taggedSlot hunter only when state == 2; hiders send 0
//
// No server, no accounts: the hunter's beacon IS the round signal.
// Hiders watch for it to know when the round starts, and for a
// state-2 beacon naming their slot to know they have been tagged.

import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, Device, State } from 'react-native-ble-plx';
import BLEAdvertiser from 'react-native-ble-advertiser';

export const GAME_SERVICE_UUID = 'c01d7a11-1eaf-4a11-9c01-d7a11c01d7a1';
export const COMPANY_ID = 0xffff;
export const MAGIC = 0xc7;

export type Role = 'hider' | 'hunter';

export interface GamePacket {
  deviceId: string;
  role: Role;
  slot: number;
  /** Hider: noise 0-3. Hunter: unused. */
  noise: number;
  camouflage: boolean;
  /** Hunter: 0 lobby, 1 active, 2 tagged. Hider: unused. */
  hunterState: 0 | 1 | 2;
  /** Hunter state==2: the tagged hider's slot. Otherwise null. */
  taggedSlot: number | null;
  rssi: number;
  rawRssi: number;
  lastSeen: number;
  count: number;
}

/** djb2, one byte — enough for a house game (one game at a time). */
export function hashCode(code: string): number {
  let h = 5381;
  for (let i = 0; i < code.length; i++) {
    h = ((h << 5) + h + code.charCodeAt(i)) >>> 0;
  }
  return h & 0xff;
}

/** Stable slot 0-127 from a per-device id string (e.g. Android ID). */
export function slotForDeviceId(deviceId: string): number {
  let h = 5381;
  for (let i = 0; i < deviceId.length; i++) {
    h = ((h << 5) + h + deviceId.charCodeAt(i)) >>> 0;
  }
  return h % 128;
}

export function encodePayload(opts: {
  codeHash: number;
  role: Role;
  slot: number;
  noise?: number;
  camouflage?: boolean;
  hunterState?: 0 | 1 | 2;
  taggedSlot?: number;
}): number[] {
  const roleSlot =
    ((opts.role === 'hunter' ? 1 : 0) << 7) | (opts.slot & 0x7f);
  let state = 0;
  if (opts.role === 'hider') {
    state = (opts.noise ?? 0) & 0x03;
    if (opts.camouflage) state |= 0x04;
  } else {
    state = opts.hunterState ?? 0;
  }
  return [
    MAGIC,
    opts.codeHash & 0xff,
    roleSlot,
    state,
    opts.role === 'hunter' ? opts.taggedSlot ?? 0 : 0,
  ];
}

export function decodePayload(
  bytes: number[],
  codeHash: number,
): Omit<GamePacket, 'deviceId' | 'rssi' | 'rawRssi' | 'lastSeen' | 'count'> | null {
  if (bytes.length < 5) return null;
  if (bytes[0] !== MAGIC) return null;
  if (bytes[1] !== codeHash) return null;
  const role: Role = bytes[2] & 0x80 ? 'hunter' : 'hider';
  const slot = bytes[2] & 0x7f;
  const state = bytes[3];
  if (role === 'hider') {
    return {
      role,
      slot,
      noise: state & 0x03,
      camouflage: (state & 0x04) !== 0,
      hunterState: 0,
      taggedSlot: null,
    };
  }
  const hunterState = (state === 1 ? 1 : state === 2 ? 2 : 0) as 0 | 1 | 2;
  return {
    role,
    slot: 0,
    noise: 0,
    camouflage: false,
    hunterState,
    taggedSlot: hunterState === 2 ? bytes[4] & 0x7f : null,
  };
}

// --- base64 (ble-plx hands us manufacturerData as a base64 string) ---

const B64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToBytes(b64: string): number[] {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_ALPHABET.indexOf(clean[i]);
    const c1 = B64_ALPHABET.indexOf(clean[i + 1]);
    const c2 =
      clean[i + 2] === '=' ? 0 : B64_ALPHABET.indexOf(clean[i + 2]);
    const c3 =
      clean[i + 3] === '=' ? 0 : B64_ALPHABET.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0) break;
    bytes.push(((c0 << 2) | (c1 >> 4)) & 0xff);
    if (clean[i + 2] !== '=' && c2 >= 0) {
      bytes.push((((c1 & 0x0f) << 4) | (c2 >> 2)) & 0xff);
    }
    if (clean[i + 3] !== '=' && c3 >= 0) {
      bytes.push((((c2 & 0x03) << 6) | c3) & 0xff);
    }
  }
  return bytes;
}

// --- advertiser (react-native-ble-advertiser) ---

// The module exposes its constants at runtime but its .d.ts does not
// declare them; read them at runtime, fall back to the Android
// AdvertiseSettings values (stable API constants).
const ADV = BLEAdvertiser as unknown as Record<string, number | undefined>;

export const ADVERTISE_MODE_LOW_LATENCY = ADV.ADVERTISE_MODE_LOW_LATENCY ?? 2;
export const ADVERTISE_TX_POWER_HIGH = ADV.ADVERTISE_TX_POWER_HIGH ?? 3;
export const ADVERTISE_TX_POWER_ULTRA_LOW =
  ADV.ADVERTISE_TX_POWER_ULTRA_LOW ?? 0;

export type TxPower = 'high' | 'ultra-low';

/** Start (or restart, with new data) the Cold Trail beacon. */
export async function startBeacon(
  payload: number[],
  txPower: TxPower = 'high',
): Promise<void> {
  BLEAdvertiser.setCompanyId(COMPANY_ID);
  await BLEAdvertiser.broadcast(GAME_SERVICE_UUID, payload, {
    advertiseMode: ADVERTISE_MODE_LOW_LATENCY,
    txPowerLevel:
      txPower === 'high'
        ? ADVERTISE_TX_POWER_HIGH
        : ADVERTISE_TX_POWER_ULTRA_LOW,
    connectable: false,
    includeDeviceName: false,
    includeTxPowerLevel: false,
  });
}

/** Stop advertising entirely (Deception: go silent). */
export async function stopBeacon(): Promise<void> {
  await BLEAdvertiser.stopBroadcast();
}

// --- permissions ---

export async function requestBlePermissions(): Promise<{
  ok: boolean;
  note: string;
}> {
  if (Platform.OS !== 'android') return { ok: true, note: 'iOS' };
  const wanted: string[] = [];
  if (Platform.Version >= 31) {
    wanted.push(
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
    );
  }
  wanted.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  const result = await PermissionsAndroid.requestMultiple(wanted as never);
  const denied = Object.entries(result).filter(
    ([, v]) => v !== PermissionsAndroid.RESULTS.GRANTED,
  );
  if (denied.length > 0) {
    return {
      ok: false,
      note: `Denied: ${denied
        .map(([k]) => k.split('.').pop())
        .join(', ')}. Allow Bluetooth and Location in Settings.`,
    };
  }
  return { ok: true, note: 'Bluetooth and Location allowed.' };
}

// --- scanner (prototype meter logic, carried over untouched) ---

const ALPHA = 0.25; // EMA smoothing — higher = twitchier, lower = slower
const STALE_MS = 15000;

/**
 * Scans for Cold Trail packets for one game code. Calls onUpdate with
 * the live packet list twice a second. Owns its BleManager.
 */
export class GameScanner {
  private manager: BleManager;
  /** False when the caller owns the manager — then we must not destroy it. */
  private ownsManager: boolean;
  private stateSub: { remove: () => void } | null = null;
  private packets = new Map<string, GamePacket>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private scanning = false;
  private codeHash: number;
  private onUpdate: (packets: GamePacket[]) => void;
  private onState: (state: State) => void;

  constructor(
    codeHash: number,
    onUpdate: (packets: GamePacket[]) => void,
    onState: (state: State) => void,
    manager?: BleManager,
  ) {
    this.codeHash = codeHash;
    this.onUpdate = onUpdate;
    this.onState = onState;
    this.manager = manager ?? new BleManager();
    this.ownsManager = !manager;
  }

  start(): void {
    this.stateSub = this.manager.onStateChange(
      (state) => this.onState(state),
      true,
    );
    this.manager
      .startDeviceScan(null, { allowDuplicates: true }, (error, device) => {
        if (error) return;
        if (!device || device.rssi == null) return;
        this.handleDevice(device);
      })
      .catch(() => undefined);
    this.scanning = true;
    this.timer = setInterval(() => this.flush(), 500);
  }

  private handleDevice(device: Device): void {
    if (!device || device.rssi == null) return;
    if (!device.manufacturerData) return;
    const bytes = base64ToBytes(device.manufacturerData);
    const decoded = decodePayload(bytes, this.codeHash);
    if (!decoded) return;
    const prev = this.packets.get(device.id);
    const smoothed = prev
      ? ALPHA * device.rssi + (1 - ALPHA) * prev.rssi
      : device.rssi;
    this.packets.set(device.id, {
      ...decoded,
      deviceId: device.id,
      rssi: Math.round(smoothed * 10) / 10,
      rawRssi: device.rssi,
      lastSeen: Date.now(),
      count: (prev?.count ?? 0) + 1,
    });
  }

  private flush(): void {
    const now = Date.now();
    for (const [id, p] of this.packets) {
      if (now - p.lastSeen > STALE_MS) this.packets.delete(id);
    }
    this.onUpdate(
      [...this.packets.values()].sort((a, b) => b.rssi - a.rssi),
    );
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stateSub?.remove();
    this.stateSub = null;
    if (this.scanning) {
      this.manager.stopDeviceScan().catch(() => undefined);
      this.scanning = false;
    }
  }

  destroy(): void {
    this.stop();
    if (this.ownsManager) this.manager.destroy();
  }
}
