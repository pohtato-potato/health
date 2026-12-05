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
import { leadsFrom, marketSlot, ROUNDS, talkState, openingWorldLoan, startMood, type Lead } from '../market/market';
import { CUP_COMPS, opinionOf, type RelationSource } from '../market/relations';
import type { FbNews, FbSave, StoredMatch } from './tables';
import { isProspect, prospectAge, scoutedIds } from './scouts';
import { academyProspect } from '../players/youth';
import { changeClub } from '../world/people';
import { pushStory, story } from '../world/stories';
import { globeOf, globeRules } from './globe';
import { OWN } from './season';
import { seasonRules, voteMoves } from '../congress/congress';
import { deskDayScore } from './desk';
import { loadHealth } from './gather';
import { tablesFor } from './league';
import { on2b } from './switch2b';
import { on3a } from './switch3a';
import { LOAN_DAYS } from '../globe/loans';
import { realRatingShown } from '../players/cards';
import { canLoan, endedLoans, loanSource, UNATTACHED, menteeOf, signForGood, signingFee, unitFor, unitNeed } from '../world/loans';
import type { Person } from '../world/types';
import type { Roster } from './players';
import { ageAt } from '../world/time';
import { scoutLevel } from './paused';

export { talkRows };

const nameOf = (id: string) => { if (id === UNATTACHED) return 'Free agents'; try { return clubById(id).name; } catch { return 'A club'; } };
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
  if (on3a(save, date)) return [];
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
    if (!save || !on2b(save, date) || on3a(save, date) || save.loanLeadStatus?.[talk] || !marketLeads(save, date).some((l) => l.key === talk)) return;
    await db.fbSave.put({ ...save, loanLeadStatus: { ...save.loanLeadStatus, [talk]: 'opened' } });
  });
}

/**
 * The market as the desk's jobs see it. Targets show from the morning after the scout found them (the report comes
 * with the parcel), as Fork 2 tells them.
 */
export function marketViewOf(save: FbSave, date: DayKey, tierOf: Record<string, number> | undefined, rel: RelationSource,
  people: ReadonlyMap<string, Person> = new Map(), roster: Roster = new Map(), days = LOAN_DAYS): MarketView {
  const ownTier = tierOf?.[OWN] ?? 6;
  const worldLoans = on3a(save, date);
  const talks = on2b(save, date) ? loanTalkRows(save) : talkRows(save.desk);
  const describe = (l: Lead) => ({
    ...l, clubName: nameOf(l.club), opinion: opinionOf(rel, l.club), poach: (tierOf?.[l.club] ?? -1) === ownTier,
  });
  const leads: MarketView['leads'] = [];
  if (worldLoans) {
    const need = unitNeed(roster);
    const scouting = (club: string) => {
      const level = scoutLevel(save, club, date);
      return level === 'full' ? 2 : level === 'style' ? 1 : 0;
    };
    const leadFor = (id: string, on: DayKey, club?: string) => {
      const p = people.get(id);
      const source = p && loanSource(p);
      if (!p?.position || !source || (club && source !== club)) return;
      const key = `world:${on}:${source}:${p.id}`;
      if (leads.some((l) => l.key === key)) return;
      const unit = unitFor(p.position, need);
      const knowledge = p.known ? 2 : scouting(source);
      const uncertainty = 2 - knowledge;
      const shown = realRatingShown(p.rating);
      const shownRating = { lo: Math.max(1, shown - uncertainty), hi: Math.min(20, shown + uncertainty) };
      leads.push({ ...describe({ key, club: source, loan: p.id, day: on }),
        world: { name: p.name, rating: p.rating, shownRating, unit, mentee: menteeOf(roster, unit), days, scouting: knowledge } });
    };
    const week = save.weeklyLoans;
    if (week && week.date <= date) for (const id of week.ids) leadFor(id, week.date);
    for (const key of new Set(talks.map(({ e }) => e.talk))) {
      if (!key.startsWith('world:')) continue;
      const state = talkState(talks, key, openingWorldLoan(days), startMood(0));
      if (!state.live || state.round > ROUNDS) continue;
      const [, on, club, ...id] = key.split(':');
      leadFor(id.join(':'), on, club);
    }
    const stays = globeOf(save).loans;
    const pending = new Set(stays.filter((s) => s.world && s.until >= date).map((s) => s.loan));
    for (const id of scoutedIds(save, date)) {
      const p = people.get(id);
      if (!p?.position || !isProspect(p, save, date) || pending.has(id)) continue;
      const unit = unitFor(p.position, need);
      const lead = describe({ key: `academy:${id}`, club: UNATTACHED, loan: id, day: date });
      leads.push({ ...lead, clubName: p.name,
        world: { name: p.name, rating: p.rating, unit, days, mentee: '', scouting: 2 },
        sign: { fee: signingFee(p, 0, prospectAge(p, save, date)) },
      });
    }
    const origin = save.switch3a!;
    for (const stay of endedLoans(stays, date)) {
      const p = people.get(stay.loan);
      if (!p || !canLoan(p) || pending.has(p.id)) continue;
      const on = addDays(stay.until, 1);
      const key = `sign:${stay.key}`;
      // Talks from existing saves used the source club as a suffix. Keep their history when the source changes.
      const previousKey = talks.find(({ e }) => e.talk.startsWith(`${key}:`) && !e.talk.slice(key.length + 1).includes(':'))?.e.talk;
      const lead = describe({ key: previousKey ?? key, club: p.clubId, loan: p.id, day: on });
      const age = ageAt(p, save.season - (origin.season ?? save.season), origin.seedDate ?? origin.on);
      leads.push({ ...lead,
        world: { name: p.name, rating: p.rating, unit: stay.unit, days, mentee: stay.world!.mentee, scouting: scouting(p.clubId) },
        sign: { fee: signingFee(p, lead.opinion, age) },
      });
    }
  } else {
    leads.push(...marketLeads(save, date).map(describe));
  }
  return {
    ownTier, ownStage: stageIn(save, ownTier), budget: save.budget, leads,
    ...(worldLoans ? { worldLoans: { days } } : {}),
    talks, fell: fellDeals(save.desk), feeShare: seasonRules(save.congress, save.season).loanFee,
    slot: marketSlot(globeOf(save).loans, pendingDeals(save), date),
    offers: tappedTalksOn(save, date) ? [] : (save.offers ?? []).map((o) => ({ slot: o.slot, brand: o.brand, what: o.what, risk: o.risk, perSeason: o.perSeason, seasons: o.seasons })),
  };
}

export async function loadMarketTalkView(save: FbSave, date: DayKey): Promise<TalkView> {
  const world = on3a(save, date);
  const worldRows = world ? Promise.all([db.fbPeople.toArray(), db.fbPlayers.toArray(), db.fbBundles.toArray()]) : undefined;
  const [season, relations] = await Promise.all([db.fbSeasons.get(save.season), loadRelations(save)]);
  const [people, players, bundles] = await worldRows ?? [[], [], []];
  const desk = save.desk;
  const clocks = desk?.clocks.map((c) => ({ ...c, filled: clockFilled(desk, c) })) ?? [];
  return { date, clocks, market: marketViewOf(save, date, season?.tierOf, relations,
    new Map(people.map((p) => [p.id, p])), new Map(players.map((p) => [p.id, p])), globeRules(save, bundles, date).loan.days) };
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
  return db.transaction('rw', [...replyTables(), db.fbPeople, db.fbPlayers, db.fbBundles, db.fbSquad, db.fbStories], async () => {
    const save = await db.fbSave.get('save');
    if (!save || !on2b(save, date)) return undefined;
    const [health, view] = await Promise.all([loadHealth(), loadMarketTalkView(save, date)]);
    const goodWeek = hasGoodWeek(date, (day) => deskDayScore(save, health, day));
    const { talk } = shown.state;
    const current = loanRound(save, view, talk, goodWeek);
    if (JSON.stringify(current) !== JSON.stringify(shown)) return undefined;
    const result = tapLoanRound(save, view, talk, reply, goodWeek);
    if (result.signing) {
      const { personId, fee } = result.signing;
      const [person, players, squad, stories] = await Promise.all([
        db.fbPeople.get(personId), db.fbPlayers.toArray(), db.fbSquad.toArray(), db.fbStories.where('date').equals(date).toArray(),
      ]);
      if (!person) throw new Error('This player is unavailable to sign.');
      const roster: Roster = new Map(players.map((p) => [p.id, p]));
      const w = { save, people: new Map([[personId, person]]), roster, squad, stories: [...stories], news: [] as FbNews[] };
      if (talk.startsWith('academy:')) {
        if (!isProspect(person, save, date) || !scoutedIds(save, date).includes(personId) || !person.position) {
          throw new Error('This prospect is unavailable to sign.');
        }
        const youth = academyProspect(person, unitFor(person.position, unitNeed(roster)), save.season, date);
        await db.fbSquad.add(youth);
        person.kind = 'youth';
        changeClub(person, 'brabo', date);
        pushStory(w, story(date, { kind: 'signed', personId, habitId: '', fee }, {
          weight: 70, subjects: { clubs: ['brabo'], people: [personId], habits: [] },
        }));
        w.news.push({ id: `${date}:signed:${personId}`, date, kind: 'club', parcel: 'squad',
          text: `${person.name} joins Brabo's academy.` });
      } else {
        signForGood(w, personId, date, fee);
      }
      await db.fbPeople.put(w.people.get(personId)!);
      await db.fbPlayers.bulkPut([...w.roster.values()].filter((p) => roster.get(p.id) !== p));
      const kept = new Set(w.stories.map((s) => s.id));
      await db.fbStories.bulkDelete(stories.filter((s) => !kept.has(s.id)).map((s) => s.id));
      await db.fbStories.bulkPut(w.stories);
      await db.fbNews.bulkPut(w.news);
      result.news = w.news.find((n) => n.id === `${date}:signed:${personId}`);
    }
    await db.fbSave.put(save);
    if (result.news) await db.fbNews.put(result.news);
    return result;
  });
}
