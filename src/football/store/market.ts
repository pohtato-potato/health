// The loan market, relations and tapped sponsor talks. Loan market deals still fold at 4 am.
import { stageIn } from '../pyramid/shape';
import { useEffect } from 'react';
import { db } from '../../db/db';
import type { DayKey } from '../../domain/dates';
import { clubById } from '../data/load';
import type { DeskState, MarketView } from '../desk/types';
import { hasGoodWeek, sponsorRound, stampSeenOffers, tapRound, tappedTalksOn, talkRows, type SponsorRound } from '../market/talks';
import { loanLeads } from '../fog/fog';
import { leadsFrom, marketSlot, type Lead } from '../market/market';
import { CUP_COMPS, opinionOf, type RelationSource } from '../market/relations';
import type { FbSave, StoredMatch } from './tables';
import { globeOf } from './globe';
import { OWN } from './season';
import { seasonRules, voteMoves } from '../congress/congress';
import { deskDayScore } from './desk';
import { loadHealth } from './gather';
import { tablesFor } from './league';

export { talkRows };

const nameOf = (id: string) => { try { return clubById(id).name; } catch { return 'A club'; } };
const deskOf = (s: Pick<FbSave, 'desk'>): DeskState | undefined => s.desk;

/** Brabo's cup ties, for relations. */
export const cupTies = (matches: Pick<StoredMatch, 'opp' | 'date' | 'result' | 'comp'>[]) =>
  matches.filter((m) => CUP_COMPS.includes(m.comp)).map((m) => ({ opp: m.opp, date: m.date, result: m.result, comp: m.comp }));

/** What relations are worked out from. `matches`: Brabo's stored matches (only cup ties count). */
export function relationSourceOf(save: FbSave, matches: Pick<StoredMatch, 'opp' | 'date' | 'result' | 'comp'>[]): RelationSource {
  // World 2 (LG-4): relations start again at the move; only the desk's log and cup ties from then on count.
  const on = save.redrawn?.on;
  const desk = deskOf(save);
  return {
    rivals: save.rivals.map((r) => r.clubId), desk: on && desk ? { ...desk, spends: desk.spends.filter((s) => s.day >= on) } : desk,
    ties: cupTies(on ? matches.filter((m) => m.date >= on) : matches), stays: on ? globeOf(save).loans.filter((l) => l.from >= on) : globeOf(save).loans,
    votes: voteMoves(on ? save.congress?.filter((c) => c.on >= on) : save.congress),
  };
}
export async function loadRelations(save: FbSave): Promise<RelationSource> {
  return relationSourceOf(save, await db.fbMatches.where('comp').anyOf(CUP_COMPS).toArray());
}

/** Deals struck and not yet folded in (their day hasn't played): they hold the market slot already. */
export function pendingDeals(save: FbSave): { loan: string; days: number; day: DayKey }[] {
  const stays = globeOf(save).loans;
  return (save.desk?.spends ?? []).flatMap((s) => s.effects.flatMap((e) =>
    e.kind === 'deal' && (save.lastPlayed === undefined || s.day > save.lastPlayed) && !stays.some((x) => x.key === `market:${e.talk}:${e.n}`) ? [{ loan: e.loan, days: e.days, day: s.day }] : []));
}

/** Deals that fell through at the fold: the desk's `deal-fell` effects. */
export const fellDeals = (desk: DeskState | undefined): { talk: string; n: number }[] =>
  (desk?.spends ?? []).flatMap((s) => s.effects.flatMap((e) => (e.kind === 'deal-fell' ? [{ talk: e.talk, n: e.n }] : [])));

/** The targets on the market for a day: the scouts' leads since the world redraw, from the morning after they were found. One rule for the market, the Deals door and MarketDoor. */
export function marketLeads(save: Pick<FbSave, 'desk' | 'redrawn'>, date: DayKey): Lead[] {
  return leadsFrom(loanLeads(save.desk, save.redrawn?.on).filter((l) => l.day < date));
}

/**
 * The market as the desk's jobs see it. Targets show from the morning after the scout found them (the report comes
 * with the parcel), as Fork 2 tells them.
 */
export function marketViewOf(save: FbSave, date: DayKey, tierOf: Record<string, number> | undefined, rel: RelationSource): MarketView {
  const ownTier = tierOf?.[OWN] ?? 6;
  const leads = marketLeads(save, date).map((l) => ({
    ...l, clubName: nameOf(l.club), opinion: opinionOf(rel, l.club), poach: (tierOf?.[l.club] ?? -1) === ownTier,
  }));
  return {
    ownTier, ownStage: stageIn(save, ownTier), budget: save.budget, leads, talks: talkRows(save.desk), fell: fellDeals(save.desk), feeShare: seasonRules(save.congress, save.season).loanFee,
    slot: marketSlot(globeOf(save).loans, pendingDeals(save), date),
    offers: tappedTalksOn(save, date) ? [] : (save.offers ?? []).map((o) => ({ slot: o.slot, brand: o.brand, what: o.what, risk: o.risk, perSeason: o.perSeason, seasons: o.seasons })),
  };
}

async function sponsorOdds(save: FbSave, date: DayKey) {
  const [health, season, matches] = await Promise.all([
    loadHealth(), db.fbSeasons.get(save.season), db.fbMatches.where('date').below(date).reverse().limit(5).toArray(),
  ]);
  const goodWeek = hasGoodWeek(date, (day) => deskDayScore(save, health, day));
  // League position and recent results each supply half of the sponsor's opinion.
  const table = season && tablesFor(season)[season.tierOf[OWN]];
  const place = table?.findIndex((r) => r.id === OWN) ?? -1;
  const rank = table && table.length > 1 && place >= 0 && table.some((r) => r.p > 0)
    ? 1 - 2 * place / (table.length - 1) : 0;
  const form = matches.length ? matches.reduce((sum, m) => sum + (m.result === 'W' ? 1 : m.result === 'L' ? -1 : 0), 0) / matches.length : 0;
  return { goodWeek, opinion: 50 * (rank + form) };
}

export async function loadSponsorRound(talk: string, date: DayKey): Promise<SponsorRound | undefined> {
  const save = await db.fbSave.get('save');
  if (!save) return undefined;
  save.offers = stampSeenOffers(save, date, talk) ?? save.offers;
  if (!sponsorRound(save, talk, date)) return undefined;
  return sponsorRound(save, talk, date, await sponsorOdds(save, date));
}

export async function noteSponsorOffersSeen(date: DayKey, talk?: string): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    const offers = save && stampSeenOffers(save, date, talk);
    if (save && offers) await db.fbSave.put({ ...save, offers });
  });
}

export function useSponsorOffersSeen(save: FbSave | null | undefined, date: DayKey, talk?: string) {
  const unseen = Boolean(save && tappedTalksOn(save, date) && save.offers?.some((offer) => !offer.openedOn));
  useEffect(() => {
    if (unseen) void noteSponsorOffersSeen(date, talk);
  }, [unseen, date, save?.offers, talk]);
}

/** A reply must still match the round and odds the owner saw. */
export async function tapSponsorReply(shown: SponsorRound, reply: SponsorRound['options'][number]['reply'], date: DayKey) {
  return db.transaction('rw', [
    db.fbSave, db.fbNews, db.fbSeasons, db.fbMatches, db.settings, db.days, db.sessions, db.entries, db.measurements,
    db.sets, db.walk, db.routes, db.checkins,
  ], async () => {
    const save = await db.fbSave.get('save');
    if (!save) return undefined;
    save.offers = stampSeenOffers(save, date, shown.state.talk) ?? save.offers;
    if (!sponsorRound(save, shown.state.talk, date)) return undefined;
    const odds = await sponsorOdds(save, date);
    const current = sponsorRound(save, shown.state.talk, date, odds);
    if (JSON.stringify(current) !== JSON.stringify(shown)) return undefined;
    const result = tapRound(save, shown.state.talk, reply, date, odds);
    await db.fbSave.put(save);
    if (result.news) await db.fbNews.put(result.news);
    return result;
  });
}
