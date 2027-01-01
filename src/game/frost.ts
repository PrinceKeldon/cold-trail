// Frost theme — taken from the approved Frost design spec
// (artifact: cold-trail-frost-prince-s-design).
// Light ice, frozen window. Cold = frosted solid; Hot = melted clear.

export const FONTS = {
  heading: 'BricolageGrotesque_700Bold',
  body: 'Outfit_400Regular',
  bodySemi: 'Outfit_600SemiBold',
  bodyBold: 'Outfit_700Bold',
} as const;

export const FROST = {
  ice: '#e8f1f4',
  ice2: '#d7e7ed',
  paper: '#f7fbfc',
  ink: '#10262f',
  muted: '#55707b',
  frost: '#6fa9bd',
  deep: '#17475c',
  ember: '#ff4d14',
  amber: '#f59a16',
  warm: '#e8730c',
  line: '#c9dde4',
} as const;

export type SignalBand = 'COLD' | 'FAINT' | 'WARM' | 'HOT';

export interface BandStyle {
  band: SignalBand;
  /** Big signal word colour */
  wordColor: string;
  /** Screen background (top of the spec's gradient) */
  background: string;
  /** Frost overlay opacity — 1 = frosted solid, 0.07 = melted clear */
  frostOpacity: number;
  /** Frost layer scale (melts outward) */
  frostScale: number;
  /** Pulse duration in ms — faster as it warms */
  pulseMs: number;
  /** Sub-line under the big word */
  subLine: string;
}

const BANDS: Record<SignalBand, BandStyle> = {
  COLD: {
    band: 'COLD',
    wordColor: '#17475c',
    background: '#eef6f8',
    frostOpacity: 1,
    frostScale: 1,
    pulseMs: 2600,
    subLine: 'The trail is cold. Keep moving.',
  },
  FAINT: {
    band: 'FAINT',
    wordColor: '#5d7d4a',
    background: '#f0f4ec',
    frostOpacity: 0.62,
    frostScale: 1.06,
    pulseMs: 2000,
    subLine: 'Faint… something is near.',
  },
  WARM: {
    band: 'WARM',
    wordColor: '#e8730c',
    background: '#fdf3e0',
    frostOpacity: 0.3,
    frostScale: 1.14,
    pulseMs: 1300,
    subLine: 'Warm. Slow down. Listen.',
  },
  HOT: {
    band: 'HOT',
    wordColor: '#ff4d14',
    background: '#ffe9d6',
    frostOpacity: 0.07,
    frostScale: 1.25,
    pulseMs: 750,
    subLine: 'HOT — they are right here!',
  },
};

/**
 * RSSI → signal band. Thresholds from the proven prototype meter,
 * tightened at the top so HOT genuinely means about a metre away —
 * that is when the TAG button appears.
 *   HOT  >= -62 dBm   (~1 m, tag range)
 *   WARM >= -78 dBm
 *   FAINT >= -88 dBm
 *   COLD <  -88 dBm
 */
export function bandForRssi(rssi: number): BandStyle {
  if (rssi >= -62) return BANDS.HOT;
  if (rssi >= -78) return BANDS.WARM;
  if (rssi >= -88) return BANDS.FAINT;
  return BANDS.COLD;
}

/** 0–100 meter fill for the thin progress bar under the big word. */
export function meterPct(rssi: number): number {
  return Math.max(0, Math.min(100, ((rssi + 95) / 40) * 100));
}

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}
