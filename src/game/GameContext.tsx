// Cold Trail v1 game state — one provider owns the BLE lifecycle,
// the round timer, roles, powers and navigation targets.
//
// How a game works with no server:
//  * The hunter's phone advertises a hunter beacon. State 0 = lobby,
//    1 = round active, 2 = tagged (byte 4 names the caught slot).
//  * Hiders advertise hider beacons (role hider, their slot, noise).
//  * Hiders watch for the hunter beacon to learn when the round starts
//    and whether they have been tagged. The hunter watches hider
//    beacons for the meter and the player list.
//  * The Mole is computed deterministically from the lobby code and
//    the roster snapshot at round start, so every phone agrees —
//    the app simply never shows it to the hunter.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Linking, Platform } from 'react-native';
import * as Application from 'expo-application';
import { Accelerometer } from 'expo-sensors';
import { BleManager, State as BleState } from 'react-native-ble-plx';
import {
  GameScanner,
  decodePayload,
  encodePayload,
  hashCode,
  requestBlePermissions,
  slotForDeviceId,
  startBeacon,
  stopBeacon,
  type GamePacket,
  type Role,
  type TxPower,
} from './ble';

export const ROUND_SECONDS = 300; // 5:00 — from the Frost spec
export const ZONE_SHRINK_AT = 150; // halfway: the zone starts shrinking
export const DECEPTION_SECONDS = 15;
export const DECEPTION_USES = 2;
export const CAMOUFLAGE_SECONDS = 10;
export const CAMOUFLAGE_USES = 2;

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ';

export function randomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  }
  return code;
}

function djb2Full(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

export type RoundResult = 'hiders-win' | 'hunters-win' | null;

interface GameContextValue {
  btState: BleState;
  permsOk: boolean;
  permNote: string;
  openSettings: () => void;
  role: Role | null;
  playerName: string;
  setPlayerName: (n: string) => void;
  code: string;
  slot: number;
  isMole: boolean;
  hiders: GamePacket[];
  hunterSeen: boolean;
  hunterPacket: GamePacket | null;
  trackedSlot: number | null;
  setTrackedSlot: (slot: number | null) => void;
  timeLeft: number;
  roundActive: boolean;
  zoneShrinking: boolean;
  caught: boolean;
  caughtSlots: Set<number>;
  roundResult: RoundResult;
  deceptionUses: number;
  deceptionSecondsLeft: number;
  camouflageUses: number;
  camouflageSecondsLeft: number;
  noise: number;
  error: string;
  navTarget: string | null;
  consumeNavTarget: () => void;
  createGame: (name: string, code: string) => Promise<void>;
  joinGame: (name: string, code: string) => Promise<void>;
  startRound: () => Promise<void>;
  tagTracked: () => Promise<void>;
  useDeception: () => Promise<void>;
  useCamouflage: () => Promise<void>;
  resetToLobby: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [btState, setBtState] = useState<BleState>(BleState.Unknown);
  const [permsOk, setPermsOk] = useState(false);
  const [permNote, setPermNote] = useState('Permissions not requested yet.');
  const [role, setRole] = useState<Role | null>(null);
  const [playerName, setPlayerName] = useState('You');
  const [code, setCode] = useState('');
  const [slot, setSlot] = useState(0);
  const [isMole, setIsMole] = useState(false);
  const [packets, setPackets] = useState<GamePacket[]>([]);
  const [trackedSlot, setTrackedSlot] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [roundActive, setRoundActive] = useState(false);
  const [caught, setCaught] = useState(false);
  const [caughtSlots, setCaughtSlots] = useState<Set<number>>(new Set());
  const [roundResult, setRoundResult] = useState<RoundResult>(null);
  const [deceptionUses, setDeceptionUses] = useState(DECEPTION_USES);
  const [deceptionSecondsLeft, setDeceptionSecondsLeft] = useState(0);
  const [camouflageUses, setCamouflageUses] = useState(CAMOUFLAGE_USES);
  const [camouflageSecondsLeft, setCamouflageSecondsLeft] = useState(0);
  const [noise, setNoise] = useState(0);
  const [error, setError] = useState('');
  const [navTarget, setNavTarget] = useState<string | null>(null);

  const scannerRef = useRef<GameScanner | null>(null);
  const managerRef = useRef<BleManager | null>(null);
  const codeRef = useRef('');
  const codeHashRef = useRef(0);
  const roleRef = useRef<Role | null>(null);
  const slotRef = useRef(0);
  const roundActiveRef = useRef(false);
  const caughtRef = useRef(false);
  const noiseRef = useRef(0);
  const camouflageRef = useRef(false);
  const deceptionSilentRef = useRef(false);
  const seenSlotsRef = useRef<Set<number>>(new Set());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deceptionTimerRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const camouflageTimerRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const accelSubRef = useRef<{ remove: () => void } | null>(null);
  const accelEmaRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const lastNoisePublishRef = useRef(0);

  const openSettings = useCallback(() => {
    Linking.openSettings().catch(() => undefined);
  }, []);

  const consumeNavTarget = useCallback(() => setNavTarget(null), []);

  // --- beacon publishing (reads live values from refs) ---

  const publishHunterBeacon = useCallback(
    async (hunterState: 0 | 1 | 2, taggedSlot = 0) => {
      if (deceptionSilentRef.current) return;
      try {
        await startBeacon(
          encodePayload({
            codeHash: codeHashRef.current,
            role: 'hunter',
            slot: 0,
            hunterState,
            taggedSlot,
          }),
        );
      } catch (e) {
        setError(`Could not broadcast: ${(e as Error).message}`);
      }
    },
    [],
  );

  const publishHiderBeacon = useCallback(
    async (txPower: TxPower = 'high') => {
      if (deceptionSilentRef.current) return;
      try {
        await startBeacon(
          encodePayload({
            codeHash: codeHashRef.current,
            role: 'hider',
            slot: slotRef.current,
            noise: noiseRef.current,
            camouflage: camouflageRef.current,
          }),
          txPower,
        );
      } catch (e) {
        setError(`Could not broadcast: ${(e as Error).message}`);
      }
    },
    [],
  );

  // --- permissions on mount ---

  useEffect(() => {
    requestBlePermissions().then(({ ok, note }) => {
      setPermsOk(ok);
      setPermNote(note);
    });
  }, []);

  // --- Bluetooth state from launch ---
  // The lobby buttons only enable when Bluetooth is on, so watch the
  // adapter state from mount. The scanner used to be the only thing
  // reporting it, and it only starts after create/join — which is why
  // Create could never be tapped on the landing screen.
  useEffect(() => {
    const manager = new BleManager();
    managerRef.current = manager;
    const sub = manager.onStateChange((state) => setBtState(state), true);
    return () => {
      sub.remove();
      manager.destroy();
      managerRef.current = null;
    };
  }, []);

  // --- round timer ---

  const endRound = useCallback((result: Exclude<RoundResult, null>) => {
    roundActiveRef.current = false;
    setRoundActive(false);
    setRoundResult(result);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setTimeLeft(ROUND_SECONDS);
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          // Time! Hiders win — unless the hunter already caught everyone.
          setRoundResult((prev) => prev ?? 'hiders-win');
          roundActiveRef.current = false;
          setRoundActive(false);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  }, []);

  // --- scan handling ---

  const handlePackets = useCallback(
    (next: GamePacket[]) => {
      setPackets(next);
      const hunter = next.find((p) => p.role === 'hunter');
      // Hider side: learn the round state from the hunter beacon.
      if (roleRef.current === 'hider' && !caughtRef.current) {
        if (hunter && hunter.hunterState === 1 && !roundActiveRef.current) {
          // Round starts — snapshot the roster, work out the Mole.
          const roster = [
            ...new Set([
              ...next.filter((p) => p.role === 'hider').map((p) => p.slot),
              slotRef.current,
            ]),
          ].sort((a, b) => a - b);
          const moleSlot =
            roster[djb2Full(codeRef.current) % roster.length];
          setIsMole(moleSlot === slotRef.current);
          roundActiveRef.current = true;
          setRoundActive(true);
          startTimer();
          setNavTarget('/hide');
        } else if (
          hunter &&
          hunter.hunterState === 2 &&
          hunter.taggedSlot === slotRef.current
        ) {
          // Tagged — we are caught.
          caughtRef.current = true;
          setCaught(true);
          roundActiveRef.current = false;
          setRoundActive(false);
          void stopBeacon().catch(() => undefined);
          accelSubRef.current?.remove();
          accelSubRef.current = null;
          setNavTarget('/ghost');
        } else if (hunter && hunter.hunterState === 0 && roundActiveRef.current) {
          endRound('hiders-win');
        }
      }
      // Hunter side: remember every hider slot seen this round.
      if (roleRef.current === 'hunter') {
        for (const p of next) {
          if (p.role === 'hider') seenSlotsRef.current.add(p.slot);
        }
      }
    },
    [endRound, startTimer],
  );

  const startScanner = useCallback(() => {
    if (scannerRef.current) return;
    const scanner = new GameScanner(
      codeHashRef.current,
      handlePackets,
      (state) => setBtState(state),
      managerRef.current ?? undefined,
    );
    scannerRef.current = scanner;
    scanner.start();
  }, [handlePackets]);

  const stopScanner = useCallback(() => {
    scannerRef.current?.destroy();
    scannerRef.current = null;
  }, []);

  // --- Movement Makes Noise (hider accelerometer → noise byte) ---

  const startMovementWatch = useCallback(() => {
    if (accelSubRef.current) return;
    accelEmaRef.current = null;
    Accelerometer.setUpdateInterval(500);
    accelSubRef.current = Accelerometer.addListener(({ x, y, z }) => {
      const ema = accelEmaRef.current;
      if (!ema) {
        accelEmaRef.current = { x, y, z };
        return;
      }
      // Slow average = gravity; the gap from it is movement.
      const nx = ema.x * 0.9 + x * 0.1;
      const ny = ema.y * 0.9 + y * 0.1;
      const nz = ema.z * 0.9 + z * 0.1;
      accelEmaRef.current = { x: nx, y: ny, z: nz };
      const dx = x - nx;
      const dy = y - ny;
      const dz = z - nz;
      const mag = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const level = mag < 0.05 ? 0 : mag < 0.15 ? 1 : mag < 0.35 ? 2 : 3;
      if (level !== noiseRef.current) {
        noiseRef.current = level;
        setNoise(level);
        // Re-broadcast with the new noise byte (throttled to 2s).
        const now = Date.now();
        if (now - lastNoisePublishRef.current > 2000) {
          lastNoisePublishRef.current = now;
          void publishHiderBeacon(
            camouflageRef.current ? 'ultra-low' : 'high',
          );
        }
      }
    });
  }, [publishHiderBeacon]);

  // --- lobby actions ---

  const createGame = useCallback(
    async (name: string, gameCode: string) => {
      setError('');
      const ok = await requestBlePermissions();
      setPermsOk(ok.ok);
      setPermNote(ok.note);
      if (!ok.ok) return;
      if (btState !== BleState.PoweredOn) {
        setError('Bluetooth is not on. Turn Bluetooth on and try again.');
        return;
      }
      setPlayerName(name.trim() || 'You');
      const upper = gameCode.toUpperCase();
      setCode(upper);
      codeRef.current = upper;
      codeHashRef.current = hashCode(upper);
      roleRef.current = 'hunter';
      setRole('hunter');
      setSlot(0);
      slotRef.current = 0;
      seenSlotsRef.current = new Set();
      setCaughtSlots(new Set());
      setRoundResult(null);
      startScanner();
      await publishHunterBeacon(0);
    },
    [btState, publishHunterBeacon, startScanner],
  );

  const joinGame = useCallback(
    async (name: string, gameCode: string) => {
      setError('');
      const ok = await requestBlePermissions();
      setPermsOk(ok.ok);
      setPermNote(ok.note);
      if (!ok.ok) return;
      if (btState !== BleState.PoweredOn) {
        setError('Bluetooth is not on. Turn Bluetooth on and try again.');
        return;
      }
      setPlayerName(name.trim() || 'You');
      const upper = gameCode.toUpperCase();
      setCode(upper);
      codeRef.current = upper;
      codeHashRef.current = hashCode(upper);
      // Stable slot from the device id — every phone agrees on the roster.
      let deviceId = '';
      if (Platform.OS === 'android') {
        deviceId = (await Application.getAndroidId()) ?? '';
      }
      if (!deviceId) {
        deviceId = `rnd-${Math.floor(Math.random() * 1e9)}`;
      }
      const mySlot = slotForDeviceId(deviceId);
      setSlot(mySlot);
      slotRef.current = mySlot;
      roleRef.current = 'hider';
      setRole('hider');
      setDeceptionUses(DECEPTION_USES);
      setCamouflageUses(CAMOUFLAGE_USES);
      setCaught(false);
      caughtRef.current = false;
      setRoundResult(null);
      startScanner();
      await publishHiderBeacon();
      startMovementWatch();
    },
    [btState, publishHiderBeacon, startMovementWatch, startScanner],
  );

  // --- round actions ---

  const startRound = useCallback(async () => {
    if (roleRef.current !== 'hunter') return;
    await publishHunterBeacon(1);
    roundActiveRef.current = true;
    setRoundActive(true);
    startTimer();
    setNavTarget('/hunt');
  }, [publishHunterBeacon, startTimer]);

  const tagTracked = useCallback(async () => {
    if (roleRef.current !== 'hunter' || trackedSlot == null) return;
    const target = trackedSlot;
    await publishHunterBeacon(2, target);
    const next = new Set(caughtSlots);
    next.add(target);
    setCaughtSlots(next);
    setTrackedSlot(null);
    // Announce the tag for 2.5s, then back to the active beacon.
    setTimeout(() => {
      void publishHunterBeacon(1);
    }, 2500);
    // Win check: every hider seen this round is caught.
    const seen = seenSlotsRef.current;
    if (seen.size > 0 && [...seen].every((s) => next.has(s))) {
      endRound('hunters-win');
    }
  }, [caughtSlots, endRound, publishHunterBeacon, trackedSlot]);

  // --- powers ---

  const useDeception = useCallback(async () => {
    if (roleRef.current !== 'hider' || deceptionUses <= 0) return;
    if (deceptionTimerRef.current) return; // already silent
    setDeceptionUses((u) => u - 1);
    deceptionSilentRef.current = true;
    setDeceptionSecondsLeft(DECEPTION_SECONDS);
    await stopBeacon();
    let left = DECEPTION_SECONDS;
    deceptionTimerRef.current = setInterval(() => {
      left -= 1;
      setDeceptionSecondsLeft(Math.max(0, left));
      if (left <= 0) {
        if (deceptionTimerRef.current) {
          clearInterval(deceptionTimerRef.current);
          deceptionTimerRef.current = null;
        }
        deceptionSilentRef.current = false;
        void publishHiderBeacon();
      }
    }, 1000);
  }, [deceptionUses, publishHiderBeacon]);

  const useCamouflage = useCallback(async () => {
    if (roleRef.current !== 'hider' || camouflageUses <= 0) return;
    if (camouflageTimerRef.current) return; // already camouflaged
    setCamouflageUses((u) => u - 1);
    camouflageRef.current = true;
    setCamouflageSecondsLeft(CAMOUFLAGE_SECONDS);
    await publishHiderBeacon('ultra-low');
    let left = CAMOUFLAGE_SECONDS;
    camouflageTimerRef.current = setInterval(() => {
      left -= 1;
      setCamouflageSecondsLeft(Math.max(0, left));
      if (left <= 0) {
        if (camouflageTimerRef.current) {
          clearInterval(camouflageTimerRef.current);
          camouflageTimerRef.current = null;
        }
        camouflageRef.current = false;
        void publishHiderBeacon('high');
      }
    }, 1000);
  }, [camouflageUses, publishHiderBeacon]);

  // --- reset ---

  const resetToLobby = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (deceptionTimerRef.current) clearInterval(deceptionTimerRef.current);
    if (camouflageTimerRef.current) clearInterval(camouflageTimerRef.current);
    timerRef.current = null;
    deceptionTimerRef.current = null;
    camouflageTimerRef.current = null;
    accelSubRef.current?.remove();
    accelSubRef.current = null;
    deceptionSilentRef.current = false;
    camouflageRef.current = false;
    noiseRef.current = 0;
    roundActiveRef.current = false;
    caughtRef.current = false;
    seenSlotsRef.current = new Set();
    void stopBeacon().catch(() => undefined);
    stopScanner();
    setRole(null);
    roleRef.current = null;
    setCode('');
    setIsMole(false);
    setPackets([]);
    setTrackedSlot(null);
    setTimeLeft(ROUND_SECONDS);
    setRoundActive(false);
    setCaught(false);
    setCaughtSlots(new Set());
    setRoundResult(null);
    setDeceptionUses(DECEPTION_USES);
    setCamouflageUses(CAMOUFLAGE_USES);
    setDeceptionSecondsLeft(0);
    setCamouflageSecondsLeft(0);
    setNoise(0);
    setError('');
    setNavTarget('/');
  }, [stopScanner]);

  // Cleanup on unmount.
  useEffect(
    () => () => {
      scannerRef.current?.destroy();
      void stopBeacon().catch(() => undefined);
    },
    [],
  );

  const hiders = useMemo(
    () => packets.filter((p) => p.role === 'hider'),
    [packets],
  );
  const hunterPacket = useMemo(
    () => packets.find((p) => p.role === 'hunter') ?? null,
    [packets],
  );
  const hunterSeen = useMemo(() => hunterPacket !== null, [hunterPacket]);

  const value: GameContextValue = {
    btState,
    permsOk,
    permNote,
    openSettings,
    role,
    playerName,
    setPlayerName,
    code,
    slot,
    isMole,
    hiders,
    hunterSeen,
    hunterPacket,
    trackedSlot,
    setTrackedSlot,
    timeLeft,
    roundActive,
    zoneShrinking: roundActive && timeLeft <= ZONE_SHRINK_AT,
    caught,
    caughtSlots,
    roundResult,
    deceptionUses,
    deceptionSecondsLeft,
    camouflageUses,
    camouflageSecondsLeft,
    noise,
    error,
    navTarget,
    consumeNavTarget,
    createGame,
    joinGame,
    startRound,
    tagTracked,
    useDeception,
    useCamouflage,
    resetToLobby,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

// Re-exported for the lobby: is this packet the hunter beacon?
export function isHunterPacket(p: GamePacket): boolean {
  return p.role === 'hunter';
}

export function decodePacketForLog(bytes: number[], codeHash: number) {
  return decodePayload(bytes, codeHash);
}
