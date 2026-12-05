// The desk's results, folded into the world when a day plays at 4 am (desk spec §2–3). Pure: play.ts hands over the
// pieces of the world, and each day's spends are folded once (days play once, in order). Taps never write the
// engine's tables, so a match playing in the background can't lose a die spent at the same moment.
import { inSentence } from './words';
import type { DayKey } from '../../domain/dates';
import { addDays } from '../../domain/dates';
import type { TreeEngine } from '../tree/types';
import type { LoanStay } from '../globe/types';
import { applyLoanDeal, type LoanDeal } from '../market/deal';
import { euros, type Offer } from '../money';
import { spendsOn, unspentResearch } from './rules';
import type { DeskState, Die, Effect, Spend } from './types';

export interface FoldWorld {
  /** Fork 4: dice counted extra toward unspent research (the cast's `unspent-research` perk). */
  unspentBonus?: number;
  eng: TreeEngine;
  squad: { id: string; status: string; growth?: number; name: string }[];
  bundles: Map<string, { id: string; progress: Record<string, number>; done?: DayKey }>;
  /** The needs of every project and ground bundle, by id. */
  needs: (id: string) => { what: string; count: number }[] | undefined;
  news: { id: string; date: DayKey; kind: string; text: string; clubId?: string }[];
  /** Fork 3: the club's money, loans and sponsors, for deals struck in talks. Left out, deals wait. */
  club?: ClubWorld;
}
/** Pieces of the save a deal changes (play.ts copies them back). */
export interface ClubWorld { budget: number; loans: LoanStay[]; offers: Offer[]; sponsors: (Offer & { since: number })[]; season: number; phase: 'season' | 'event' }

/** A loan deal: the fee leaves the budget and the loan arrives the next day, in the market's own slot. No debt. */
function foldDeal(w: FoldWorld, e: LoanDeal, date: DayKey, spend: Spend) {
  if (!w.club) return;
  const result = applyLoanDeal(w.club, e, date);
  if (!result) return;
  w.news.push(result.news);
  if (result.fell && !spend.effects.some((x) => x.kind === 'deal-fell' && x.talk === e.talk && x.n === e.n)) {
    spend.effects.push({ kind: 'deal-fell', talk: e.talk, n: e.n });
  }
}
/** A sponsor deal from talks: signed on the terms reached, the bonus paid now. */
function foldSponsor(w: FoldWorld, e: Extract<Effect, { kind: 'sponsor' }>, date: DayKey) {
  const c = w.club;
  if (!c) return;
  const o = c.offers.find((x) => x.slot === e.slot && x.brand === e.brand);
  if (!o) return;
  const signed = { ...o, perSeason: e.perSeason, seasons: e.seasons as Offer['seasons'], since: c.phase === 'event' ? c.season + 1 : c.season };
  c.sponsors = [...c.sponsors.filter((x) => x.slot !== o.slot || o.slot === 'partner'), signed];
  c.offers = c.offers.filter((x) => x.slot !== o.slot || (o.slot === 'partner' && x !== o && x.brand !== o.brand));
  c.budget = Math.round((c.budget + e.bonus) * 1000) / 1000;
  w.news.push({ id: `${date}:sponsor-talks:${e.slot}:${e.brand}`, date, kind: 'club', text: `${e.brand} signs: ${euros(e.perSeason)} a season for ${e.seasons} ${e.seasons === 1 ? 'season' : 'seasons'}${e.bonus ? `, and ${euros(e.bonus)} on signing` : ''}.` });
}

/** Adds days to a project's least-finished need, capped at the need. Never takes anything away. */
export function pushProject(progress: Record<string, number>, needs: { what: string; count: number }[], n: number): Record<string, number> {
  const open = needs.filter((x) => (progress[x.what] ?? 0) < x.count);
  if (!open.length) return progress;
  const worst = open.reduce((b, x) => ((progress[x.what] ?? 0) / x.count < (progress[b.what] ?? 0) / b.count ? x : b));
  return { ...progress, [worst.what]: Math.min(worst.count, Math.round(((progress[worst.what] ?? 0) + n) * 10) / 10) };
}

function gain(eng: TreeEngine, on: DayKey, n: number, note: string) {
  if (n <= 0) return;
  eng.earned += n;
  eng.gains = [...eng.gains, { on, n, why: 'desk' as const, note }].slice(-60);
}

/** One effect into the world. Kinds read straight from the spend log (watch, course, clock) need nothing here. */
function foldEffect(w: FoldWorld, e: Effect, date: DayKey, spend: Spend) {
  switch (e.kind) {
    case 'research': gain(w.eng, date, e.n, 'The desk'); break;
    case 'grow': {
      const i = w.squad.findIndex((y) => y.id === e.youth);
      if (i >= 0 && w.squad[i].status === 'growing') w.squad[i] = { ...w.squad[i], growth: Math.round(((w.squad[i].growth ?? 0) + e.n) * 100) / 100 };
      break;
    }
    case 'project': {
      const needs = w.needs(e.id);
      const cur = w.bundles.get(e.id) ?? { id: e.id, progress: {} };
      if (needs && !cur.done) w.bundles.set(e.id, { ...cur, progress: pushProject(cur.progress, needs, e.n) });
      break;
    }
    case 'column':
      w.news.push({ id: `${addDays(date, 1)}:column:${e.line}`, date: addDays(date, 1), kind: 'press', text: e.to ? `The manager answers ${inSentence(e.to)} in the paper: “${e.text}”` : `From the manager's column: “${e.text}”` });
      break;
    case 'deal': foldDeal(w, e, date, spend); break;
    case 'sponsor': foldSponsor(w, e, date); break;
    case 'watch': case 'course': case 'clock': case 'scout': case 'lead': case 'talk': case 'opinion': case 'deal-fell': break;
  }
}

/** A day plays: its spends go into the world, and its unspent dice turn into a little research. */
export function deskFold(desk: DeskState | undefined, date: DayKey, dice: Die[], w: FoldWorld): void {
  const spent = desk ? spendsOn(desk, date) : [];
  for (const s of spent) for (const e of [...s.effects]) foldEffect(w, e, date, s);
  const left = dice.filter((d) => !spent.some((s) => s.axis === d.axis)).length;
  // The cast's `unspent-research` perk: research one die sooner, never past the day's cap.
  gain(w.eng, date, left ? unspentResearch(left + (w.unspentBonus ?? 0)) : 0, 'Dice left on the desk');
}
