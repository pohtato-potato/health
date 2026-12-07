import type { CSSProperties } from 'react';
import { clubById } from '../data/load';
import { OWN } from '../store/season';

/** Football pages (board 12): a club's shirt colours and the colour key. Read-only; nothing here is stored. */

const HEX = /^#[0-9a-f]{6}$/i;
const FALLBACK_K = '#3a3f5c';
const FALLBACK_T = '#ffffff';
const BRABO = { k: '#ff8a1f', t: '#7b4fd6' };

const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** WCAG contrast ratio of two #rrggbb colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** White or black text, whichever contrasts more with the colour: always 4.5:1 or better. */
export const inkOn = (hex: string): '#ffffff' | '#000000' => (contrast(hex, '#ffffff') >= contrast(hex, '#000000') ? '#ffffff' : '#000000');

/** The most black a club's main colour may be mixed with so that white text reads on it. */
export const MAX_DARKEN = 0.14;
const MIN_CONTRAST = 4.5;

/** A colour mixed with a share of black, as #rrggbb. */
function darken(hex: string, share: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `#${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The colour a club's text sits on and the text colour for it. Where white falls under 4.5:1 but a little black (at most
 * 14%) brings it there, the colour is darkened and takes white: a mid red or green stays itself and reads. Any other
 * colour is kept, with whichever of white and black contrasts more.
 */
function readable(k: string): { k: string; i: string } {
  if (contrast(k, '#ffffff') < MIN_CONTRAST) {
    for (let share = 0.01; share <= MAX_DARKEN + 1e-9; share += 0.01) {
      const darker = darken(k, share);
      if (contrast(darker, '#ffffff') >= MIN_CONTRAST) return { k: darker, i: '#ffffff' };
    }
  }
  return { k, i: inkOn(k) };
}

/** A club's main colour `k`, trim `t` and the text colour `i` that reads on `k`. An unknown id never throws. */
export function kitOf(id: string): { k: string; t: string; i: string } {
  if (id === OWN || id === 'brabo') return { ...BRABO, ...readable(BRABO.k), t: BRABO.t };
  let colours: string[] = [];
  try { colours = clubById(id).colours ?? []; } catch { /* not a club we know: use the fallbacks */ }
  const k = HEX.test(colours[0] ?? '') ? colours[0] : FALLBACK_K;
  const t = HEX.test(colours[1] ?? '') ? colours[1] : FALLBACK_T;
  return { ...readable(k), t };
}

export type KitVars = CSSProperties & { '--k': string; '--t': string; '--i': string };
/** The three custom properties a part reads its club colours from. */
export function kitVars(id: string): KitVars {
  const { k, t, i } = kitOf(id);
  return { '--k': k, '--t': t, '--i': i };
}

export type Band = 'gr' | 'gd' | 'ok' | 'pr';
export const BAND_COLOUR: Record<Band, string> = { gr: '#3fbf7f', gd: '#9ed36a', ok: '#f2c46d', pr: '#e5484d' };

/** A match mark (1 to 10): 9 and up, 7 to 9, 6 to 7, under 6. */
export const markBand = (n: number): Band => (n >= 9 ? 'gr' : n >= 7 ? 'gd' : n >= 6 ? 'ok' : 'pr');
/** A player's rating out of 100: 82 and up, 78 to 81, under 78. */
export const ratingBand = (n: number): 'gr' | 'gd' | 'ok' => (n >= 82 ? 'gr' : n >= 78 ? 'gd' : 'ok');
