import type { DayKey } from '../../domain/dates';
import { clubById } from '../data/load';
import type { Effect } from '../desk/types';
import { loanById } from '../globe/loans';
import type { LoanStay } from '../globe/types';
import { euros } from '../money';
import type { FbNews } from '../store/tables';
import { marketStay } from './market';

export type LoanDeal = Extract<Effect, { kind: 'deal' }>;

function clubName(id: string): string {
  try { return clubById(id).name; } catch { return 'their club'; }
}

/** Reserve the slot and pay once. The stay starts the morning after the deal. */
export function applyLoanDeal(club: { budget: number; loans: LoanStay[] }, deal: LoanDeal, date: DayKey): { news: FbNews; fell?: true } | undefined {
  const def = loanById(deal.loan);
  if (!def) return undefined;
  const stay = marketStay(deal, def.unit, def.tier, date);
  if (club.loans.some((x) => x.key === stay.key)) return undefined;
  if (club.budget < deal.fee) {
    return { fell: true, news: { id: `${date}:market-short:${stay.key}`, date, kind: 'club', text: `The deal for ${def.name} falls through: the budget no longer covers ${euros(deal.fee)}. Nothing is owed.` } };
  }
  club.budget = Math.round((club.budget - deal.fee) * 1000) / 1000;
  club.loans = [...club.loans, stay];
  return { news: { id: `${date}:market-in:${stay.key}`, date: stay.from, kind: 'club', clubId: deal.club, text: `${def.name} joins on loan from ${clubName(deal.club)} for ${deal.days} days (${euros(deal.fee)}). ${def.arrival}` } };
}
