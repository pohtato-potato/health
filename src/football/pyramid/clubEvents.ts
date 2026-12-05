// Club events and ability-driven rating changes at the end of a season.
import { pick } from '../rng';
import type { Tier } from '../types';

export interface WorldClub { id: string; name: string; rating: number; tier: Tier; kind: string; abilities?: string[]; style?: string }
export interface RatingChange { id: string; d: number; why: string }
export interface Headline { kind: 'world'; text: string; clubId: string }
export function worldTurn(clubs: WorldClub[], r: () => number, o: { trouble?: number; bands?: Record<string, [number, number]> } = {}): { changes: RatingChange[]; headlines: Headline[]; deductions: Record<string, number>; styles: Record<string, string> } {
  const others = clubs.filter((c) => c.kind !== 'own' && c.kind !== 'old');
  const changes: RatingChange[] = [], headlines: Headline[] = [];
  const deductions: Record<string, number> = {}, styles: Record<string, string> = {};
  const say = (c: WorldClub, text: string) => headlines.push({ kind: 'world', text, clubId: c.id });
  for (const c of others) {
    if (r() < 1 / 6) { styles[c.id] = pick(r, ['press', 'possession', 'low-block', 'direct', 'counter', 'grit']); say(c, `${c.name} sack the manager. The new one wants a different game.`); }
  }
  const signings = 2 + Math.floor(r() * 3);
  for (let i = 0; i < signings; i++) { const c = pick(r, others); changes.push({ id: c.id, d: 3, why: 'record signing' }); say(c, `${c.name} break their transfer record.`); }
  { const c = pick(r, others); changes.push({ id: c.id, d: 4, why: 'takeover' }); say(c, `New money at ${c.name}. The fans have questions.`); }
  if (r() < 0.5) { const c = pick(r, others); changes.push({ id: c.id, d: -4, why: 'asset strippers' }); say(c, `${c.name}'s new owners sell the training ground. Protests outside.`); }
  { const c = (o.trouble ?? 1) > 1 && o.bands ? weighted(r, others, (x) => (x.rating > (o.bands![String(x.tier)]?.[1] ?? Infinity) ? o.trouble! : 1)) : pick(r, others);
    deductions[c.id] = 6 + Math.floor(r() * 7); say(c, `${c.name} in financial trouble: a ${deductions[c.id]}-point deduction next season.`); }
  for (const c of others) for (const a of c.abilities ?? []) {
    if (a === 'Lakeside money') changes.push({ id: c.id, d: 3, why: a });
    if (a === 'Fallen giant' && c.tier > (c.id === 's04' ? 2 : 1)) changes.push({ id: c.id, d: 4, why: a });
    if (a === 'Fallen seven-time champions' && c.tier > 2) changes.push({ id: c.id, d: 3, why: a });
    if (a === 'Academy' || a === 'Our own') changes.push({ id: c.id, d: a === 'Our own' ? 1 : 2, why: a });
    if (a === 'Galácticos budget') changes.push({ id: c.id, d: 3, why: a });
  }
  // Swabian thrift: never drops more than 2 a season
  const net = new Map<string, number>();
  for (const ch of changes) net.set(ch.id, (net.get(ch.id) ?? 0) + ch.d);
  for (const c of others) if (c.abilities?.includes('Swabian thrift') && (net.get(c.id) ?? 0) < -2) changes.push({ id: c.id, d: -2 - (net.get(c.id) ?? 0), why: 'Swabian thrift' });
  return { changes, headlines, deductions, styles };
}
/** One club, each as likely as its weight. */
function weighted<T>(r: () => number, xs: T[], w: (x: T) => number): T {
  const total = xs.reduce((t, x) => t + w(x), 0);
  let at = r() * total;
  for (const x of xs) { at -= w(x); if (at < 0) return x; }
  return xs[xs.length - 1];
}
