import { addDays, type DayKey } from '../../domain/dates';
import { loanById } from '../globe/loans';
import {
  coolingUntil, dieReplies, openingLoan, openingSponsor, playRound, replies, secretsOf, startMood, talkState,
  type OddsCtx, type ReplyOption, type Reply, type Secrets, type SponsorTerms, type TalkRound, type TalkRow, type TalkState, type Terms,
} from './market';
import { MOVE } from './relations';
import type { Tier } from '../types';
import type { DeskState, DeskView, Die, Effect, JobDef, Target } from '../desk/types';
import { perkValue, type HeldPerk } from '../cast/bonds';
import { leadTaken, studiedIn } from '../desk/jobs/leads';
import { euros, oneBrandEach, type Offer } from '../money';
import { hashSeed, rng } from '../rng';
import type { FbNews, FbSave } from '../store/tables';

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
    if ((scoreOn(addDays(date, -i)) ?? 0) >= GOOD_WEEK.score) kept++;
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

export function carryTalks(save: FbSave): void {
  save.talks ??= talkRows(save.desk);
}

// Offers already waiting at the switch get seven days under the new rules.
const opensOn = (save: FbSave, offer: Offer): DayKey => offer.openedOn ?? save.switch2a!.on;
const lapsesOn = (save: FbSave, offer: Offer): DayKey => addDays(opensOn(save, offer) < save.switch2a!.on ? save.switch2a!.on : opensOn(save, offer), OFFER_DAYS);

function sponsorState(save: FbSave, offer: Offer) {
  const talk = sponsorTalk(offer.slot, offer.brand);
  const rows = (save.talks ?? talkRows(save.desk)).filter((r) => r.e.talk === talk);
  const { openedOn } = offer;
  const current = openedOn ? rows.filter((r) => r.day >= openedOn) : rows;
  const state = talkState(current, talk, openingSponsor(offer), startMood(0));
  if (current.length) return state;
  return { ...state, n: rows.reduce((last, r) => Math.max(last, r.e.n), 0) + 1 };
}

export function openSponsorOffers(save: FbSave, date: DayKey): Offer[] {
  if (!tappedTalksOn(save, date)) return [];
  const walked = new Set(save.walkedOut?.[save.season]);
  return oneBrandEach((save.offers ?? []).filter((o) =>
    !walked.has(o.brand) && date >= opensOn(save, o) && date < lapsesOn(save, o) && sponsorState(save, o).ended?.how !== 'deal'),
  save.sponsors ?? []);
}

type SponsorOdds = Pick<OddsCtx, 'goodWeek' | 'opinion'>;
const NEUTRAL: SponsorOdds = { goodWeek: false, opinion: 0 };
export interface SponsorRound {
  offer: Offer;
  season: number;
  state: TalkState & { terms: SponsorTerms };
  options: { reply: Reply | 'walk'; pct: number; edges: ReplyOption['edges']; terms: Terms }[];
}

export function sponsorRound(save: FbSave, talk: string, date: DayKey, odds: SponsorOdds = NEUTRAL): SponsorRound | undefined {
  const offer = openSponsorOffers(save, date).find((o) => sponsorTalk(o.slot, o.brand) === talk);
  if (!offer) return undefined;
  const state = sponsorState(save, offer);
  if (state.terms.kind !== 'sponsor') return undefined;
  const options = replies(state, { ...odds, studied: 0 }, save.budget).map(({ reply, pct, edges, terms }) => ({ reply, pct, edges, terms }));
  return { offer, season: save.season, state: { ...state, terms: state.terms }, options: [...options, { reply: 'walk', pct: 100, edges: [], terms: state.terms }] };
}

export function tapRound(save: FbSave, talk: string, reply: Reply | 'walk', date: DayKey, odds: SponsorOdds = NEUTRAL): { row: TalkRow; news?: FbNews } {
  const model = sponsorRound(save, talk, date, odds);
  const option = model?.options.find((o) => o.reply === reply);
  if (!model || !option) throw new Error('That reply is off the table.');
  const { state, offer } = model;
  const { n, round } = state;
  const pct = option.pct;
  const hit = reply === 'agree' || (reply !== 'walk' && rng(hashSeed('talk', talk, String(n), String(round)))() * 100 < pct);
  const e = playRound(state, reply, pct, hit, save.budget, true);
  const row = { day: date, e };
  carryTalks(save);
  save.talks = [...save.talks!, row];
  if (reply === 'walk') {
    save.walkedOut = { ...save.walkedOut, [save.season]: [...(save.walkedOut?.[save.season] ?? []), offer.brand] };
    save.offers = save.offers?.filter((o) => o.brand !== offer.brand);
  }
  if (e.end !== 'deal' || e.terms.kind !== 'sponsor') return { row };
  const { perSeason, seasons, bonus } = e.terms;
  const since = save.phase === 'event' ? save.season + 1 : save.season;
  const signed = [...(save.sponsors ?? []), { ...offer, perSeason, seasons: seasons as Offer['seasons'], since }];
  save.sponsors = signed;
  const roomForPartners = signed.filter((o) => o.slot === 'partner').length < 3;
  save.offers = oneBrandEach((save.offers ?? []).filter((o) => o.slot !== offer.slot || (o.slot === 'partner' && roomForPartners)), signed);
  save.budget = Math.round((save.budget + bonus) * 1000) / 1000;
  return { row, news: { id: `${date}:sponsor-talks:${offer.slot}:${offer.brand}`, date, kind: 'club', text: `${offer.brand} signs: ${euros(perSeason)} a season for ${seasons} ${seasons === 1 ? 'season' : 'seasons'}${bonus ? `, and ${euros(bonus)} on signing` : ''}.` } };
}

export function lapseTalks(save: FbSave, date: DayKey): FbNews[] {
  if (!tappedTalksOn(save, date)) return [];
  const expired = (save.offers ?? []).filter((o) => date >= lapsesOn(save, o));
  if (!expired.length) return [];
  save.offers = save.offers?.filter((o) => !expired.includes(o));
  return expired.map((o) => ({ id: `${date}:sponsor-lapsed:${o.slot}:${o.brand}`, date, kind: 'club', text: `The ${o.brand} offer lapsed.` }));
}

/** A talk's fixed context: who, the opening terms, the starting mood, what is known. */
export interface TalkCtx {
  talk: string;
  kind: 'loan' | 'sponsor';
  name: string;
  /** Their club (a loan), or the brand (a sponsor). */
  who: string;
  club?: string;
  loan?: string;
  opinion: number;
  poach: boolean;
  studied: number;
  secrets?: Secrets;
  opening: Terms;
  state: TalkState;
}

const talksOf = (v: DeskView) => v.market?.talks ?? [];

export function talkCtx(v: DeskView, talk: string): TalkCtx | undefined {
  const m = v.market;
  if (!m) return undefined;
  if (talk.startsWith(SPONSOR_PREFIX)) {
    const o = m.offers.find((x) => sponsorTalk(x.slot, x.brand) === talk);
    if (!o) return undefined;
    const opening = openingSponsor(o);
    return { talk, kind: 'sponsor', name: o.brand, who: o.brand, opinion: 0, poach: false, studied: 0, opening, state: talkState(m.talks, talk, opening, startMood(0)) };
  }
  const lead = m.leads.find((l) => l.key === talk);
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
export function liveTalk(v: DeskView): TalkCtx | undefined {
  const live = [...new Set(talksOf(v).map((x) => x.e.talk))].map((t) => talkCtx(v, t)).filter((c): c is TalkCtx => !!c && c.state.live);
  return live[0];
}

/** Why a talk can't start now, or undefined when it can. */
export function talkBlocked(v: DeskView, c: TalkCtx): string | undefined {
  if (c.kind === 'loan' && leadTaken(v, c.talk)) return `${c.name} is already signed`;
  const live = liveTalk(v);
  if (live && live.talk !== c.talk) return `Talks with ${live.who} are open: finish them first`;
  const cool = coolingUntil(c.state);
  if (!c.state.live && cool && v.date < cool) return `${c.who} won’t take a call until ${cool}`;
  if (c.kind === 'loan' && !c.state.live && v.market?.slot) return `The market slot is taken until ${v.market.slot.until}`;
  return undefined;
}

/** Every talk that could be held: open targets and sponsor offers. */
export function talkList(v: DeskView): TalkCtx[] {
  const m = v.market;
  if (!m) return [];
  const all = [...m.leads.map((l) => l.key), ...m.offers.map((o) => sponsorTalk(o.slot, o.brand))];
  return all.map((t) => talkCtx(v, t)).filter((c): c is TalkCtx => !!c && !(c.kind === 'loan' && leadTaken(v, c.talk)));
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
    const sharp = c.state.won.includes('fee') || (reply === 'fee' && hit);
    out.push(sharp
      ? { kind: 'opinion', club: c.club, d: MOVE.sharp, why: `A hard bargain over ${c.name}`, move: 'deal' }
      : { kind: 'opinion', club: c.club, d: MOVE.fair, why: `A fair deal for ${c.name}`, move: 'deal' });
    if (c.poach) out.push({ kind: 'opinion', club: c.club, d: MOVE.poach, why: `Took ${c.name} from a club in your own division`, move: 'poach' });
  }
  if (round.end === 'deal' && t.kind === 'sponsor') {
    const [, slot, ...brand] = c.talk.split(':');
    out.push({ kind: 'sponsor', slot, brand: brand.join(':'), perSeason: t.perSeason, seasons: t.seasons, bonus: t.bonus });
  }
  if (round.end === 'walked' && c.club) out.push({ kind: 'opinion', club: c.club, d: MOVE.walked, why: `Talks over ${c.name} broke down`, move: 'talks' });
  return out;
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
