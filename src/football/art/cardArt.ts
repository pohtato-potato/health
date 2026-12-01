// Which painting each card, loan, album card and pack shows, decided in one place (Phase 4).
import { ART } from '../../art/manifest';
import type { Unit } from '../content/types';
import { hashSeed } from '../rng';

const has = (id: string): string | undefined => (id in ART ? id : undefined);

export const PACK_WRAP = 'fb-pack-wrap';
export const TUNNEL = 'fb-tunnel-out';

/** Habit cards are matched by name, never by id. */
const HABIT_PAINTINGS: ReadonlyArray<readonly [RegExp, string]> = [
  [/creatine/i, 'fb-card-creatine'],
  [/\beye|drop/i, 'fb-card-eye-drops'],
  [/fibre|fiber/i, 'fb-card-fibre'],
];

/** The painting for a card: `kind:rest` gives `fb-card-<rest>`; habits match on their name. */
export function cardPainting(id: string, name?: string): string | undefined {
  const i = id.indexOf(':');
  if (i < 0) return undefined;
  if (id.slice(0, i) === 'habit') {
    const hit = name === undefined ? undefined : HABIT_PAINTINGS.find(([re]) => re.test(name));
    return hit && has(hit[1]);
  }
  return has(`fb-card-${id.slice(i + 1)}`);
}

export const loanPainting = (loanId: string): string | undefined => has(`fb-loan-${loanId}`);
export const albumPainting = (cardId: string): string | undefined => has(`fb-alb-${cardId}`);

export const loanScene = (unit: Unit, when: 'arrive' | 'bye'): string | undefined => has(`fb-loan-${when}-${unit.toLowerCase()}`);

export const cardBack = (seed: string): string | undefined => has(hashSeed(seed) % 2 === 0 ? 'fb-back-rose' : 'fb-back-beams');
