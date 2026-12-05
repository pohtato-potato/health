// The loan market, relations and tapped talks.
import { stageIn } from '../pyramid/shape';
import { useEffect } from 'react';
import { db } from '../../db/db';
import { addDays, type DayKey } from '../../domain/dates';
import { clubById } from '../data/load';
import { clockFilled } from '../desk/rules';
import type { DeskState, MarketView } from '../desk/types';
import { hasGoodWeek, loanRound, loanTalkRows, sponsorRound, stampSeenOffers, tapLoanRound, tapRound, tappedTalksOn,
  talkRows, type LoanRound, type SponsorRound, type TalkView } from '../market/talks';
import { loanLeads } from '../fog/fog';
import { loanById } from '../globe/loans';
import { leadsFrom, marketSlot, type Lead } from '../market/market';
import { CUP_COMPS, opinionOf, type RelationSource } from '../market/relations';
import type { FbNews, FbSave, StoredMatch } from './tables';
import { globeOf } from './globe';
import { OWN } from './season';
import { seasonRules, voteMoves } from '../congress/congress';
import { deskDayScore } from './desk';
import { loadHealth } from './gather';
import { tablesFor } from './league';
import { on2b } from './switch2b';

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
    loanTalks: save.loanTalkMoves?.filter((m) => !on || (m.day !== undefined && m.day >= on)),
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

type LeadSave = Pick<FbSave, 'desk' | 'redrawn' | 'switch2b' | 'loanLeadStatus' | 'loanTalks'>;

function foundLeads(save: LeadSave, date: DayKey): Lead[] {
  const switchDay = save.switch2b?.on;
  return leadsFrom(loanLeads(save.desk, save.redrawn?.on)
    .filter((l) => l.day < date && (!switchDay || l.day <= switchDay)));
}

function expiredLoanLeads(save: LeadSave, date: DayKey, leads: Lead[]): Lead[] {
  if (!save.switch2b || !on2b(save, date)) return [];
  const opened = new Set(loanTalkRows(save).map((r) => r.e.talk));
  const fallback = addDays(save.switch2b.on, 7);
  return leads.filter((l) => !save.loanLeadStatus?.[l.key] && !opened.has(l.key) && date >= (l.expiresOn ?? fallback));
}

/** The scouts' leads show from the morning after they were found. */
export function marketLeads(save: LeadSave, date: DayKey): Lead[] {
  const leads = foundLeads(save, date);
  const expired = new Set(expiredLoanLeads(save, date, leads));
  return leads.filter((l) => save.loanLeadStatus?.[l.key] !== 'lapsed' && !expired.has(l));
}

export function lapseLoanLeads(save: FbSave, date: DayKey): FbNews[] {
  const expired = expiredLoanLeads(save, date, foundLeads(save, date));
  if (!expired.length) return [];
  const status = { ...save.loanLeadStatus };
  for (const lead of expired) status[lead.key] = 'lapsed';
  save.loanLeadStatus = status;
  return expired.map((l) => ({ id: `market-lapsed:${l.key}`, date, kind: 'club', text: `${loanById(l.loan)!.name}'s loan went elsewhere.` }));
}

export async function noteLoanLeadOpened(talk: string, date: DayKey): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    if (!save || !on2b(save, date) || save.loanLeadStatus?.[talk] || !marketLeads(save, date).some((l) => l.key === talk)) return;
    await db.fbSave.put({ ...save, loanLeadStatus: { ...save.loanLeadStatus, [talk]: 'opened' } });
  });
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
    ownTier, ownStage: stageIn(save, ownTier), budget: save.budget, leads,
    talks: on2b(save, date) ? loanTalkRows(save) : talkRows(save.desk), fell: fellDeals(save.desk), feeShare: seasonRules(save.congress, save.season).loanFee,
    slot: marketSlot(globeOf(save).loans, pendingDeals(save), date),
    offers: tappedTalksOn(save, date) ? [] : (save.offers ?? []).map((o) => ({ slot: o.slot, brand: o.brand, what: o.what, risk: o.risk, perSeason: o.perSeason, seasons: o.seasons })),
  };
}

export async function loadMarketTalkView(save: FbSave, date: DayKey): Promise<TalkView> {
  const [season, relations] = await Promise.all([db.fbSeasons.get(save.season), loadRelations(save)]);
  const desk = save.desk;
  const clocks = desk?.clocks.map((c) => ({ ...c, filled: clockFilled(desk, c) })) ?? [];
  return { date, clocks, market: marketViewOf(save, date, season?.tierOf, relations) };
}

export async function loadLoanRound(talk: string, date: DayKey): Promise<LoanRound | undefined> {
  const save = await db.fbSave.get('save');
  if (!save || !on2b(save, date)) return undefined;
  const [health, view] = await Promise.all([loadHealth(), loadMarketTalkView(save, date)]);
  return loanRound(save, view, talk, hasGoodWeek(date, (day) => deskDayScore(save, health, day)));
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

const replyTables = () => [
    db.fbSave, db.fbNews, db.fbSeasons, db.fbMatches, db.settings, db.days, db.sessions, db.entries, db.measurements,
    db.sets, db.walk, db.routes, db.checkins,
];

/** A reply must still match the round and odds the owner saw. */
export async function tapSponsorReply(shown: SponsorRound, reply: SponsorRound['options'][number]['reply'], date: DayKey) {
  return db.transaction('rw', replyTables(), async () => {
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

export async function tapLoanReply(shown: LoanRound, reply: LoanRound['options'][number]['reply'], date: DayKey) {
  return db.transaction('rw', replyTables(), async () => {
    const save = await db.fbSave.get('save');
    if (!save || !on2b(save, date)) return undefined;
    const [health, view] = await Promise.all([loadHealth(), loadMarketTalkView(save, date)]);
    const goodWeek = hasGoodWeek(date, (day) => deskDayScore(save, health, day));
    const { talk } = shown.state;
    const current = loanRound(save, view, talk, goodWeek);
    if (JSON.stringify(current) !== JSON.stringify(shown)) return undefined;
    const result = tapLoanRound(save, view, talk, reply, goodWeek);
    await db.fbSave.put(save);
    if (result.news) await db.fbNews.put(result.news);
    return result;
  });
}
