// One colour language (pages rounds 2–5): each axis has its own ink wherever its word appears, and every number on a
// 1–20 or 0–100 scale wears the five-step value scale. Colour is always a second cue beside the number or word.
import type { Axis } from '../football/types';

export const AXIS_INK: Record<Axis, string> = {
  Pace: '#8fdcb6',
  Power: '#ff9a76',
  Fuel: '#c2b2ff',
  Rest: '#93c3dc',
  Routine: '#f4aedb',
  Shape: '#d9e8f3',
};

export type ValueTier = 'v5' | 'v4' | 'v3' | 'v2' | 'v1';

/** The five steps: 19–20 gold, 15–18 green, 11–14 blue, 6–10 coral, 1–5 slate (out of 100: 90 / 70 / 55 / 30). */
export function valueTier(v: number, top: 20 | 100 = 20): ValueTier {
  if (top === 100) return v >= 90 ? 'v5' : v >= 70 ? 'v4' : v >= 55 ? 'v3' : v >= 30 ? 'v2' : 'v1';
  return v >= 19 ? 'v5' : v >= 15 ? 'v4' : v >= 11 ? 'v3' : v >= 6 ? 'v2' : 'v1';
}

export const VALUE_INK: Record<ValueTier, string> = { v5: '#ffd56a', v4: '#3fd98a', v3: '#7fb8ff', v2: '#ff9270', v1: '#aab5cf' };

/** Club colours are often dark; on a dark page each needs to read as text and as a bar. */
export function brighten(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.55) {
    const k = (0.62 - lum) / (1 - lum);
    [r, g, b] = [r, g, b].map((c) => Math.round(c + (255 - c) * k));
  }
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function hueSat(hex: string): [number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return [0, 0];
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / (1 - Math.abs(max + min - 1))];
}

/** Brabo's own colour on the chance bar: the orange of the home shirt, light enough to read. */
export const BRABO_INK = '#ff9a4d';
/**
 * The opponent's colour on the chance bar's loss part (O41; owner, O42): its own first club colour that is not grey,
 * brightened to read on the dark page, even when it sits near Brabo's orange (the words and percentages carry the
 * meaning, never the colour alone); a plain blue only for a club whose colours are all grey, black or white.
 */
export function rivalInk(colours: string[] | undefined): string {
  for (const c of colours ?? []) {
    if (!/^#?[0-9a-f]{6}$/i.test(c)) continue;
    const ink = brighten(c.startsWith('#') ? c : `#${c}`);
    if (hueSat(ink)[1] > 0.25) return ink;
  }
  return '#93c3dc';
}

/**
 * Workout colours: FILL colours for colour fields with text on them. Keyed by the app's session ids: the home
 * sessions are A and B (the redesign calls them H1 and H2), the gym ones G1 and G2. Mirrored in tokens.css (--wk-*).
 */
export type WorkoutKey = 'A' | 'B' | 'G1' | 'G2';
export const WORKOUT_NAME: Record<WorkoutKey, string> = { A: 'H1', B: 'H2', G1: 'G1', G2: 'G2' };
export const WORKOUT_INK: Record<WorkoutKey, string> = { A: '#c2408f', B: '#4150d4', G1: '#17847e', G2: '#b8862b' };
/** The text colour that sits on each fill (at least 4.5:1). */
export const WORKOUT_ON_INK: Record<WorkoutKey, string> = { A: '#ffffff', B: '#ffffff', G1: '#ffffff', G2: '#0e1020' };
/** The same hues lightened for use as text on the dark page (at least 4.5:1 on it). */
export const WORKOUT_TEXT_INK: Record<WorkoutKey, string> = { A: '#cc5ea2', B: '#7580e0', G1: '#2d9792', G2: '#b8862b' };
export const workoutKey = (sessionId: string): WorkoutKey | undefined =>
  sessionId === 'H1' ? 'A' : sessionId === 'H2' ? 'B' : sessionId === 'A' || sessionId === 'B' || sessionId === 'G1' || sessionId === 'G2' ? sessionId : undefined;

/** Result inks: win is Brabo orange, draw pearl (the chance bar's DRAW_INK), loss rose (the chance bar itself uses the rival's colour). */
export const RESULT_INK = { win: BRABO_INK, draw: '#c4c1cf', loss: '#e79a9a' } as const;

/** Card tier colours, as the cards already wear them (living.css). Always beside the tier's word. */
export const TIER_INK = { 'First light': '#8e8ba6', Clean: '#6fe0b0', Even: '#7fc4f0', Plated: '#d9e2ec' } as const;

/** The grounds the inks sit on: the page, and the near-black plate for crests off a painting. */
export const PAGE_GROUND = '#0e1020';
export const CREST_GROUND = ['#0d1426', '#070a13'] as const;
