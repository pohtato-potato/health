import { addDays, type DayKey } from '../../domain/dates';
import { loanById } from '../globe/loans';
import { emptyGlobe } from '../globe/types';
import { applyLoanDeal } from './deal';
import {
  coolingUntil, dieReplies, marketStay, openingLoan, openingSponsor, openingWorldLoan, playRound, replies, secretsOf, startMood, talkState,
  type LoanTerms, type OddsCtx, type ReplyOption, type Reply, type Secrets, type SignTerms, type SponsorTerms, type TalkRound, type TalkRow, type TalkState, type Terms,
} from './market';
import { MOVE } from './relations';
import type { Tier } from '../types';
import type { DeskState, DeskView, Die, Effect, JobDef, Target } from '../desk/types';
import { perkValue, type HeldPerk } from '../cast/bonds';
import { leadTaken, studiedIn } from '../desk/jobs/leads';
import { dieFromScore } from '../desk/dice';
import { euros, oneBrandEach, SIGNING_SHARE, type Offer } from '../money';
import { seasonMoneyScale } from '../pyramid/shape';
import { hashSeed, rng } from '../rng';
import type { FbNews, FbSave } from '../store/tables';
import { on2b } from '../store/switch2b';

export const SPONSOR_PREFIX = 'sp:';
export const sponsorTalk = (slot: string, brand: string) => `${SPONSOR_PREFIX}${slot}:${brand}`;
export const splitTarget = (t: string): { talk: string; reply: Reply } => {
  const i = t.lastIndexOf('|');
  return { talk: t.slice(0, i), reply: t.slice(i + 1) as Reply };
};

export const GOOD_WEEK = { days: 7, need: 5, score: 4 };
const OFFER_DAYS = 7;

export function hasGoodWeek(date: DayKey, scoreOn: (day: DayKey) => number | undefined): boolean {
  let kept = 0;
  for (let i = 1; i <= GOOD_WEEK.days; i++) {
    if (dieFromScore(scoreOn(addDays(date, -i)) ?? 0) >= GOOD_WEEK.score) kept++;
  }
  return kept >= GOOD_WEEK.need;
}

export const tappedTalksOn = (save: FbSave, date: DayKey): boolean => Boolean(save.switch2a && date >= save.switch2a.on);

/** The effective rounds from the Desk, including the surviving loan talks. */
export function talkRows(desk: DeskState | undefined): TalkRow[] {
  const backs = new Set(desk?.backs);
  return (desk?.spends ?? []).filter((s) => !backs.has(s.id))
    .flatMap((s) => s.effects.flatMap((e) => e.kind === 'talk' ? [{ day: s.day, e }] : []));
}

/** The live Desk log carries any loan rounds played after the sponsor migration. */
export function loanTalkRows(save: Pick<FbSave, 'desk' | 'loanTalks'>): TalkRow[] {
  return [...talkRows(save.desk).filter((r) => !r.e.talk.startsWith(SPONSOR_PREFIX)), ...(save.loanTalks ?? [])];
}

export function carryTalks(save: FbSave): void {
  save.talks ??= talkRows(save.desk);
}

const sponsorSeason = (save: FbSave) => save.phase === 'event' ? save.season + 1 : save.season;
const opensOn = (save: FbSave, offer: Offer): DayKey => offer.openedOn ?? save.switch2a!.on;
const expiredOn = (save: FbSave, offer: Offer, date: DayKey) =>
  offer.openedOn !== undefined && date >= addDays(offer.openedOn < save.switch2a!.on ? save.switch2a!.on : offer.openedOn, OFFER_DAYS);

function sponsorRows(save: FbSave, offer: Offer) {
  const talk = sponsorTalk(offer.slot, offer.brand);
  return (save.talks ?? talkRows(save.desk)).filter((r) => r.e.talk === talk);
}

function sponsorState(save: FbSave, offer: Offer, opinion = 0) {
  const talk = sponsorTalk(offer.slot, offer.brand);
  const rows = sponsorRows(save, offer);
  const from = offer.deskTalkFrom ?? offer.openedOn;
  const current = from ? rows.filter((r) => r.day >= from) : rows;
  const state = talkState(current, talk, openingSponsor(offer), startMood(opinion));
  if (current.length) return state;
  return { ...state, n: rows.reduce((last, r) => Math.max(last, r.e.n), 0) + 1 };
}

/** The Desk's last walk-out still closes the brand in the season this offer belongs to. */
export function carrySponsorWalkouts(save: FbSave): void {
  const season = sponsorSeason(save);
  const walked = (save.offers ?? []).filter((offer) => sponsorState(save, offer).ended?.how === 'walked');
  if (walked.length) {
    const brands = new Set([...(save.walkedOut?.[season] ?? []), ...walked.map((offer) => offer.brand)]);
    save.walkedOut = { ...save.walkedOut, [season]: [...brands] };
    save.offers = save.offers?.filter((offer) => !brands.has(offer.brand));
  }
}

export function openSponsorOffers(save: FbSave, date: DayKey): Offer[] {
  if (!tappedTalksOn(save, date)) return [];
  const walked = new Set(save.walkedOut?.[sponsorSeason(save)]);
  return oneBrandEach((save.offers ?? []).filter((o) =>
    !walked.has(o.brand) && date >= opensOn(save, o) && !expiredOn(save, o, date) && !sponsorState(save, o).ended),
  save.sponsors ?? []);
}

/** Older unstamped offers get their full window when first shown. Any ongoing Desk round keeps its history. */
export function stampSeenOffers(save: FbSave, date: DayKey, talk?: string): Offer[] | undefined {
  const unseen = new Set(openSponsorOffers(save, date).filter((offer) =>
    !offer.openedOn && (talk === undefined || sponsorTalk(offer.slot, offer.brand) === talk)));
  if (!unseen.size) return undefined;
  return save.offers?.map((offer) => {
    if (!unseen.has(offer)) return offer;
    const state = sponsorState(save, offer);
    const deskTalkFrom = state.live ? sponsorRows(save, offer).find((r) => r.e.n === state.n)?.day : undefined;
    return { ...offer, openedOn: date, ...(deskTalkFrom ? { deskTalkFrom } : {}) };
  });
}

/** A quarter of the first season comes on signing, with any separately negotiated bonus. */
export function signSponsor(save: FbSave, offer: Offer, bonus = 0): Pick<FbSave, 'sponsors' | 'offers' | 'budget' | 'signed'> {
  const { brand, slot, perSeason, seasons, risk, line } = offer;
  const since = sponsorSeason(save);
  const advance = Math.round(perSeason * seasonMoneyScale(save) * SIGNING_SHARE * 1000) / 1000;
  const sponsors = [...(save.sponsors ?? []).filter((s) => s.slot !== slot || slot === 'partner'),
    { ...offer, since, advance: { season: since, amount: advance } }];
  const roomForPartners = sponsors.filter((s) => s.slot === 'partner').length < 3;
  const offers = oneBrandEach((save.offers ?? []).filter((o) =>
    o.brand !== brand && (o.slot !== slot || (slot === 'partner' && roomForPartners))), sponsors);
  return { sponsors, offers, budget: Math.round((save.budget + advance + bonus) * 1000) / 1000,
    signed: { brand, slot, perSeason, seasons, advance, since, risk, line } };
}

type SponsorOdds = Pick<OddsCtx, 'goodWeek' | 'opinion'>;
const NEUTRAL: SponsorOdds = { goodWeek: false, opinion: 0 };
export interface SponsorRound {
  offer: Offer;
  season: number;
  state: TalkState & { terms: SponsorTerms };
  options: { reply: Reply | 'walk'; pct: number; edges: ReplyOption['edges']; terms: Terms }[];
}

function drawRound(state: TalkState, reply: TalkRound['reply'], pct: number, budget: number): TalkRound {
  const hit = reply === 'agree' || (reply !== 'walk' && rng(hashSeed('talk', state.talk, String(state.n), String(state.round)))() * 100 < pct);
  return playRound(state, reply, pct, hit, budget, true);
}

export function sponsorRound(save: FbSave, talk: string, date: DayKey, odds: SponsorOdds = NEUTRAL): SponsorRound | undefined {
  const offer = openSponsorOffers(save, date).find((o) => sponsorTalk(o.slot, o.brand) === talk);
  if (!offer) return undefined;
  const state = sponsorState(save, offer, odds.opinion);
  if (state.terms.kind !== 'sponsor') return undefined;
  const options = replies(state, { ...odds, studied: 0 }, save.budget).map(({ reply, pct, edges, terms }) => ({ reply, pct, edges, terms }));
  return { offer, season: sponsorSeason(save), state: { ...state, terms: state.terms }, options: [...options, { reply: 'walk', pct: 100, edges: [], terms: state.terms }] };
}

export function tapRound(save: FbSave, talk: string, reply: Reply | 'walk', date: DayKey, odds: SponsorOdds = NEUTRAL): { row: TalkRow; news?: FbNews } {
  const model = sponsorRound(save, talk, date, odds);
  const option = model?.options.find((o) => o.reply === reply);
  if (!model || !option) throw new Error('That reply is off the table.');
  const { state, offer } = model;
  const e = drawRound(state, reply, option.pct, save.budget);
  const row = { day: date, e };
  save.offers = stampSeenOffers(save, date, talk) ?? save.offers;
  carryTalks(save);
  save.talks = [...save.talks!, row];
  if (reply === 'walk') {
    save.walkedOut = { ...save.walkedOut, [model.season]: [...(save.walkedOut?.[model.season] ?? []), offer.brand] };
    save.offers = save.offers?.filter((o) => o.brand !== offer.brand);
  }
  if (e.end !== 'deal' || e.terms.kind !== 'sponsor') return { row };
  const { perSeason, seasons, bonus } = e.terms;
  Object.assign(save, signSponsor(save, { ...offer, perSeason, seasons: seasons as Offer['seasons'] }, bonus));
  return { row, news: { id: `${date}:sponsor-talks:${offer.slot}:${offer.brand}`, date, kind: 'club', text: `${offer.brand} signs: ${euros(perSeason)} a season for ${seasons} ${seasons === 1 ? 'season' : 'seasons'}${bonus ? `, and ${euros(bonus)} on signing` : ''}.` } };
}

export function lapseTalks(save: FbSave, date: DayKey): FbNews[] {
  if (!tappedTalksOn(save, date)) return [];
  const expired = (save.offers ?? []).filter((o) => expiredOn(save, o, date));
  if (!expired.length) return [];
  save.offers = save.offers?.filter((o) => !expired.includes(o));
  return expired.map((o) => ({ id: `${date}:sponsor-lapsed:${o.slot}:${o.brand}`, date, kind: 'club', text: `The ${o.brand} offer lapsed.` }));
}

/** A talk's fixed context: who, the opening terms, the starting mood, what is known. */
export interface TalkCtx {
  talk: string;
  kind: 'loan' | 'sign' | 'sponsor';
  name: string;
  /** Their club (a loan), or the brand (a sponsor). */
  who: string;
  club?: string;
  loan?: string;
  opinion: number;
  poach: boolean;
  studied: number;
  scouting?: number;
  secrets?: Secrets;
  opening: Terms;
  state: TalkState;
}

export type TalkView = Pick<DeskView, 'date' | 'market' | 'clocks'>;
const talksOf = (v: TalkView) => v.market?.talks ?? [];

export function talkCtx(v: TalkView, talk: string): TalkCtx | undefined {
  const m = v.market;
  if (!m) return undefined;
  if (talk.startsWith(SPONSOR_PREFIX)) {
    const o = m.offers.find((x) => sponsorTalk(x.slot, x.brand) === talk);
    if (!o) return undefined;
    const opening = openingSponsor(o);
    return { talk, kind: 'sponsor', name: o.brand, who: o.brand, opinion: 0, poach: false, studied: 0, opening, state: talkState(m.talks, talk, opening, startMood(0)) };
  }
  const lead = m.leads.find((l) => l.key === talk);
  if (lead?.world) {
    const opening: LoanTerms | SignTerms = lead.sign ? { kind: 'sign', fee: lead.sign.fee } : openingWorldLoan(lead.world.days);
    return {
      talk, kind: opening.kind, name: lead.world.name, who: lead.clubName, club: lead.club, loan: lead.loan,
      opinion: lead.opinion, poach: lead.poach, studied: studiedIn(v, talk), scouting: lead.world.scouting, secrets: secretsOf(talk),
      opening, state: talkState(m.talks, talk, opening, startMood(lead.opinion)),
    };
  }
  const def = lead && loanById(lead.loan);
  if (!lead || !def) return undefined;
  const opening = openingLoan(def.tier, (m.ownStage ?? m.ownTier) as Tier, lead.opinion, m.feeShare ?? 1);
  const studied = studiedIn(v, talk);
  return {
    talk, kind: 'loan', name: def.name, who: lead.clubName, club: lead.club, loan: lead.loan, opinion: lead.opinion, poach: lead.poach,
    studied, secrets: secretsOf(talk), opening, state: talkState(m.talks, talk, opening, startMood(lead.opinion)),
  };
}

/** The talk under way, if any: only one at a time. */
export function liveTalk(v: TalkView): TalkCtx | undefined {
  const live = [...new Set(talksOf(v).map((x) => x.e.talk))].map((t) => talkCtx(v, t)).filter((c): c is TalkCtx => !!c && c.state.live);
  return live[0];
}

/** Why a talk can't start now, or undefined when it can. */
export function talkBlocked(v: TalkView, c: TalkCtx): string | undefined {
  if (c.kind !== 'sponsor' && leadTaken(v, c.talk)) return `${c.name} is already signed`;
  const live = liveTalk(v);
  if (live && live.talk !== c.talk) return `Talks with ${live.who} are open: finish them first`;
  const cool = coolingUntil(c.state);
  if (!c.state.live && cool && v.date < cool) return `${c.who} won’t take a call until ${cool}`;
  if (c.kind === 'loan' && !c.state.live && v.market?.slot) return `The market slot is taken until ${v.market.slot.until}`;
  return undefined;
}

export interface LoanRound {
  name: string;
  who: string;
  /** The club across the table, from the talk's own lead. Absent or 'unattached': a free agent. Read-only. */
  readonly club?: string;
  state: TalkState & { terms: LoanTerms | SignTerms };
  options: (Omit<ReplyOption, 'reply'> & { reply: TalkRound['reply'] })[];
}

export function loanRound(save: FbSave, view: TalkView, talk: string, goodWeek = false): LoanRound | undefined {
  if (!on2b(save, view.date) || save.loanLeadStatus?.[talk] === 'lapsed' || !view.market) return undefined;
  const v = { ...view, market: { ...view.market, talks: loanTalkRows(save) } };
  const c = talkCtx(v, talk);
  if (!c || c.state.terms.kind === 'sponsor' || (c.kind === 'loan' && view.market.slot) || talkBlocked(v, c)) return undefined;
  const { state, name, who, studied, scouting, secrets, opinion } = c;
  return { name, who, club: c.club, state: { ...state, terms: c.state.terms },
    options: [...replies(state, { goodWeek, studied, scouting, secrets, opinion }, save.budget),
      { reply: 'walk', pct: 100, edges: [], terms: state.terms, ok: true }],
  };
}

export function tapLoanRound(save: FbSave, view: TalkView, talk: string, reply: TalkRound['reply'], goodWeek = false): {
  row: TalkRow; news?: FbNews; signing?: { personId: string; fee: number };
} {
  const model = loanRound(save, view, talk, goodWeek);
  const option = model?.options.find((o) => o.reply === reply && o.ok);
  const c = talkCtx(view, talk);
  if (!model || !option || !c?.club || !c.loan) throw new Error('That reply is off the table.');
  const { date } = view;
  const e = drawRound(model.state, reply, option.pct, save.budget);
  const row = { day: date, e };
  let news: FbNews | undefined;
  let signing: { personId: string; fee: number } | undefined;
  if (e.end === 'deal' && e.terms.kind === 'loan') {
    const globe = save.globe ?? emptyGlobe();
    const club = { budget: save.budget, loans: globe.loans };
    const { days, fee, promise } = e.terms;
    const deal = { kind: 'deal' as const, talk, n: e.n, club: c.club, loan: c.loan, days, fee, promise };
    const world = view.market?.leads.find((l) => l.key === talk)?.world;
    if (world) {
      const stay = marketStay(deal, world.unit, 'gold', date);
      club.loans = [...club.loans, { ...stay, world: { name: world.name, rating: world.rating, mentee: world.mentee, done: [] } }];
    } else {
      const outcome = applyLoanDeal(club, deal, date);
      if (!outcome || outcome.fell) throw new Error('That deal is off the table.');
      news = outcome.news;
    }
    save.budget = club.budget;
    save.globe = { ...globe, loans: club.loans };
  }
  if (e.end === 'deal' && e.terms.kind === 'sign') {
    signing = { personId: c.loan, fee: e.terms.fee };
    save.budget = Math.round((save.budget - e.terms.fee) * 1000) / 1000;
  }
  const moves = loanOpinionEffects({ ...c, state: model.state }, e);
  if (moves.length) save.loanTalkMoves = [...(save.loanTalkMoves ?? []), ...moves.map((m) => ({ club: m.club, day: date, d: m.d, why: m.why, kind: m.move }))];
  save.loanTalks = [...(save.loanTalks ?? []), row];
  return { row, news, ...(signing ? { signing } : {}) };
}

/** Every talk that could be held: open targets and sponsor offers. */
export function talkList(v: DeskView): TalkCtx[] {
  const m = v.market;
  if (!m) return [];
  const all = [...m.leads.map((l) => l.key), ...m.offers.map((o) => sponsorTalk(o.slot, o.brand))];
  return all.map((t) => talkCtx(v, t)).filter((c): c is TalkCtx => !!c && !(c.kind !== 'sponsor' && leadTaken(v, c.talk)));
}

/** The replies this round for a die, with their odds. */
export function optionsFor(v: DeskView, c: TalkCtx, die: Die): ReplyOption[] {
  return dieReplies(c.state, { die: die.value, studied: c.studied, secrets: c.secrets, opinion: c.opinion }, v.market?.budget ?? 0);
}

/** The round a reply would play, the effects it leaves, given whether a push came off. */
function roundEffects(v: DeskView, c: TalkCtx, reply: Reply, pct: number, hit: boolean): Effect[] {
  const round: TalkRound = playRound(c.state, reply, pct, hit, v.market?.budget ?? 0);
  const out: Effect[] = [round];
  const t = round.terms;
  if (round.end === 'deal' && t.kind === 'loan' && c.club && c.loan) {
    out.push({ kind: 'deal', talk: c.talk, n: round.n, club: c.club, loan: c.loan, days: t.days, fee: t.fee, promise: t.promise });
  }
  if (round.end === 'deal' && t.kind === 'sponsor') {
    const [, slot, ...brand] = c.talk.split(':');
    out.push({ kind: 'sponsor', slot, brand: brand.join(':'), perSeason: t.perSeason, seasons: t.seasons, bonus: t.bonus });
  }
  return [...out, ...loanOpinionEffects(c, round)];
}

function loanOpinionEffects(c: TalkCtx, round: TalkRound): Extract<Effect, { kind: 'opinion' }>[] {
  if (!c.club) return [];
  if (round.end === 'walked') return [{ kind: 'opinion', club: c.club, d: MOVE.walked, why: `Talks over ${c.name} broke down`, move: 'talks' }];
  if (round.end !== 'deal') return [];
  const sharp = c.state.won.includes('fee') || (round.reply === 'fee' && round.hit);
  const moves: Extract<Effect, { kind: 'opinion' }>[] = [sharp
    ? { kind: 'opinion', club: c.club, d: MOVE.sharp, why: `A hard bargain over ${c.name}`, move: 'deal' }
    : { kind: 'opinion', club: c.club, d: MOVE.fair, why: `A fair deal for ${c.name}`, move: 'deal' }];
  if (c.poach) moves.push({ kind: 'opinion', club: c.club, d: MOVE.poach, why: `Took ${c.name} from a club in your own division`, move: 'poach' });
  return moves;
}

function pick(v: DeskView, target?: string): { c: TalkCtx; reply: Reply } | undefined {
  if (!target) return undefined;
  const { talk, reply } = splitTarget(target);
  const c = talkCtx(v, talk);
  return c ? { c, reply } : undefined;
}

/** The die spend still used by the loan market and pre-switch sponsor talks. */
export const marketNegotiation: Pick<JobDef, 'open' | 'targets' | 'blocked' | 'spend'> = {
  open: (v) => talkList(v).length > 0,
  targets(v): Target[] {
    const out: Target[] = [];
    for (const c of talkList(v)) {
      if (talkBlocked(v, c)) continue;
      for (const r of dieReplies(c.state, { die: 3, studied: c.studied, secrets: c.secrets, opinion: c.opinion }, v.market?.budget ?? 0)) {
        if (r.ok) out.push({ id: `${c.talk}|${r.reply}`, name: `${c.name}: ${r.reply}` });
      }
    }
    return out;
  },
  blocked(v) {
    const list = talkList(v);
    if (!list.length) return 'No one to talk to yet: a scout’s 6 can find a loan target';
    return list.every((c) => talkBlocked(v, c)) ? talkBlocked(v, list[0]) : undefined;
  },
  spend(die, v, target, r) {
    const p = pick(v, target);
    if (!p) return { effects: [] };
    const o = optionsFor(v, p.c, die).find((x) => x.reply === p.reply);
    if (!o) return { effects: [] };
    if (p.reply === 'agree') return { effects: roundEffects(v, p.c, 'agree', 100, true) };
    const hit = r() * 100 < o.pct;
    return { effects: roundEffects(v, p.c, p.reply, o.pct, hit), risk: { pct: o.pct, line: 'the push comes off.', hit } };
  },
};

/** "the 22nd": a day of the month in words, for the scout's hint. */
export function dayInWords(d: DayKey): string {
  const n = Number(d.slice(8, 10));
  const s = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `the ${n}${s}`;
}
export const untilFor = (date: DayKey, days: number) => dayInWords(addDays(date, days));

/**
 * The scout's `negotiate-reroll` perk: once a talk, the last round's reply can be taken back, when its push failed
 * (a deal is never undone). Returns the spend to take back, or undefined. The die stays spent; the round, its mood
 * drop and any cooling it caused no longer count.
 */
export function takeBackable(desk: DeskState | undefined, perks: HeldPerk[] | undefined): string | undefined {
  if (!desk || perkValue(perks ?? [], 'negotiate-reroll') <= 0) return undefined;
  const backs = new Set(desk.backs ?? []);
  const rounds = desk.spends.filter((s) => !backs.has(s.id)).flatMap((s) => s.effects.flatMap((e) => (e.kind === 'talk' ? [{ s, e }] : [])));
  const last = rounds[rounds.length - 1];
  if (!last || last.e.hit || last.e.end === 'deal') return undefined;
  const used = desk.spends.some((s) => backs.has(s.id) && s.effects.some((e) => e.kind === 'talk' && e.talk === last.e.talk && e.n === last.e.n));
  return used ? undefined : last.s.id;
}
