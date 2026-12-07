import type { Person, Position } from '../world/types';

/** Where each of an eleven stands on a 68 × 105 pitch, own goal at the bottom. */
export const LINE_Y: Record<Position, number> = { GK: 94, DF: 74, MF: 46, FW: 20 };
export const PITCH_W = 68;
export const ROW_GAP = 12;

const spread = (n: number) => Array.from({ length: n }, (_, j) => (PITCH_W * (j + 1)) / (n + 1));

/**
 * Each player's place: a line of n sits at x = 68 × (j + 1) / (n + 1); no position counts as midfield; a line of more
 * than five splits into two rows 12 apart, centred on the line, the upfield row taking the first half. The result is in
 * the order given. Any size works, from none up.
 */
export function lineup(xi: Pick<Person, 'id' | 'position'>[]): { id: string; x: number; y: number }[] {
  const byLine = new Map<Position, number[]>();
  xi.forEach((p, i) => { const k = p.position ?? 'MF'; byLine.set(k, [...(byLine.get(k) ?? []), i]); });
  const place: { x: number; y: number }[] = Array(xi.length);
  for (const [pos, idx] of byLine) {
    const y = LINE_Y[pos];
    const rows = idx.length > 5 ? [idx.slice(0, Math.ceil(idx.length / 2)), idx.slice(Math.ceil(idx.length / 2))] : [idx];
    rows.forEach((row, r) => {
      const rowY = rows.length === 1 ? y : y + (r === 0 ? -ROW_GAP / 2 : ROW_GAP / 2);
      spread(row.length).forEach((x, j) => { place[row[j]] = { x, y: rowY }; });
    });
  }
  return xi.map((p, i) => ({ id: p.id, ...place[i] }));
}
