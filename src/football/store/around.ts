// Matchday §4–§5 (Fork B): the morning parcel, the ground at night and the target talks, read and written.
// Football writes only to its own tables, except the target talks, which set the Health target the owner signs.
import { castNote, type CastNote } from './cast';
import { db } from '../../db/db';
import { getSettings, setTargets } from '../../db/actions';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, dayOfLogging, type DayKey } from '../../domain/dates';
import { targetsOn } from '../../domain/rings';
import { physioDue } from '../../domain/treatment';
import type { Day } from '../../domain/types';
import { seasonLength } from '../calendar';
import { worldOf } from '../pyramid/shape';
import { ARRIVAL_NEWS, groundShut, parcelDue, parcelResearch, parcelTiles, type TileKind } from '../parcel';
import type { ResearchGain } from '../tree/types';
import { talkAsk, talkDue, talkTarget, talkWindow, type TalkHabit, type TalkOutcome, type TalkPick } from '../talks';
import { loadHealth, type Health } from './gather';
import type { Tonight } from './hooks';
import { OWN } from './season';
import { realRatingShown } from '../players/cards';
import { morningReports } from './fog';
import { isPending } from './known';
import { headOf } from './waiting';
import { loadChat } from './story4';
import type { ChatLine } from '../story4/types';
import type { AroundUser, FbNews, FbSave, PausedMatch, StoredMatch } from './tables';

export const aroundOf = (s: Pick<FbSave, 'around'> | undefined | null): AroundUser => s?.around ?? {};

export interface TalkOffer { habit: TalkHabit; current: number; ask: number; days: number }

/** The logged values the agents count: real step counts, and protein on days with food logged, sick days left out. */
export function talkValues(h: Health, habit: TalkHabit, today: DayKey, world: 1 | 2 = 2): number[] {
  const { from, to } = talkWindow(today, world);
  const sick = (d: DayKey) => h.days.get(d)?.status === 'sick';
  if (habit === 'steps') return [...h.days.values()].filter((d) => d.date >= from && d.date <= to && !sick(d.date) && d.steps != null && !d.stepsEstimated).map((d) => d.steps!);
  return [...h.kcal].filter(([d, k]) => d >= from && d <= to && !sick(d) && k.n > 0).map(([, k]) => k.protein);
}

export function talkOffers(h: Health, save: FbSave, today: DayKey): TalkOffer[] {
  const done = aroundOf(save).talks ?? [];
  const t = targetsOn(h.settings.targets ?? [], today);
  if (!t) return [];
  const out: TalkOffer[] = [];
  for (const habit of ['steps', 'protein'] as const) {
    if (!talkDue(save, done, habit)) continue;
    const current = habit === 'steps' ? t.steps : t.proteinG;
    const xs = talkValues(h, habit, today, worldOf(save));
    const ask = talkAsk(habit, xs, current);
    if (ask !== undefined) out.push({ habit, current, ask, days: xs.length });
  }
  return out;
}

/** Sign, haggle or hold: the target is set from today (never lowered) and the talk is recorded for the season. */
export async function holdTalk(o: TalkOffer, pick: TalkPick, today: DayKey): Promise<number> {
  const save = await db.fbSave.get('save');
  if (!save) return o.current;
  const to = talkTarget(o.habit, pick, o.current, o.ask);
  const rec: TalkOutcome = { season: save.season, habit: o.habit, pick, from: o.current, to, on: today, until: addDays(today, Math.max(0, seasonLength(worldOf(save)) - save.day)) };
  if (to > o.current) {
    const t = targetsOn((await getSettings()).targets, today);
    if (t) await setTargets(o.habit === 'steps' ? { ...t, steps: to } : { ...t, proteinG: to }, today);
  }
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (!s) return;
    const a = aroundOf(s);
    await db.fbSave.put({ ...s, around: { ...a, talks: [...(a.talks ?? []).filter((x) => !(x.season === rec.season && x.habit === rec.habit)), rec] } });
  });
  return to;
}

/** The parcel has been opened for this logging day. */
export async function openParcel(today: DayKey) {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (s && aroundOf(s).parcel !== today) await db.fbSave.put({ ...s, around: { ...aroundOf(s), parcel: today } });
  });
}

export interface Parcel {
  tiles: TileKind[];
  due: boolean;
  shut: boolean;
  /** The league match still waiting for Watch or Skip (the head of `save.waiting`). */
  waiting?: PausedMatch;
  /** Last night's match once finished (Brabo's), for the result tile. */
  result?: StoredMatch;
  /** League pace (O36): the night's other matches, shown under the lead one (empty on a one-match night). */
  others: StoredMatch[];
  /** O41 11 (O42): what arrived at the club on the day just played. */
  club: FbNews[];
  squad: FbNews[];
  /** The latest two visible chat lines of the day just played. */
  chat: ChatLine[];
  talks: TalkOffer[];
  packs: number;
  /** Research the tour or the museum paid on the day just played (ledger O40). */
  research: ResearchGain[];
  /** Scouts back this morning (Fork 2, p3-scout): trips that ended yesterday, and loan targets a 6 turned up. */
  scouts: ReturnType<typeof morningReports> & { people: Record<string, { name: string; rating: number; potential: number }> };
  /** Fork 4: the cast's note, and a rank scene waiting. */
  cast?: CastNote;
  today: Pick<Day, 'date' | 'status' | 'physio'>;
  /** When the day was closed: shown on the night page only. */
  sealAt?: number;
}


/** Packs earned and not yet opened. */
export function packsWaiting(save: FbSave): number {
  const opened = new Set((save.treeUser?.opened ?? []).map((o) => o.id));
  return (save.tree?.packs ?? []).filter((p) => !opened.has(p.id)).length;
}

/** The latest two visible chat lines of the day just played (the fold date is yesterday). */
export async function parcelChat(date: DayKey): Promise<ChatLine[]> {
  const y = addDays(date, -1);
  return (await loadChat({ since: y })).filter((l) => l.date === y).slice(0, 2);
}

/** What the morning holds: the parcel's tiles and whether it is due now. */
export async function loadParcel(t: Tonight): Promise<Parcel> {
  const h = await loadHealth();
  const date = t.date;
  const day = h.days.get(date) ?? { date };
  const shut = groundShut(day);
  // League pace (O36): a night can hold three league matches (and cup ties on the way), in calendar order. The lead
  // is the one waiting, or else the night's first; the rest show under it, each with its own Watch or Skip.
  const night = (await db.fbMatches.where('date').equals(addDays(date, -1)).toArray()).filter((m) => m.home === OWN || m.away === OWN).sort((a, b) => a.day - b.day || (a.leg ?? 1) - (b.leg ?? 1));
  const result = isPending(t.save, addDays(date, -1)) ? undefined : [...night].reverse().find((m) => m.comp === 'league') ?? night[0];
  const others = night.filter((m) => m !== result);
  const talks = talkOffers(h, t.save, date);
  const packs = packsWaiting(t.save);
  const waiting = headOf(t.save);
  const reports = morningReports(t.save, date, (await db.fbSeasons.get(t.save.season))?.tierOf);
  const ids = [...new Set(reports.reports.flatMap((r) => r.people ?? []))];
  const people = ids.length ? await db.fbPeople.bulkGet(ids) : [];
  const scouts = { ...reports, people: Object.fromEntries(people.flatMap((p) => p ? [[p.id, { name: p.name, rating: realRatingShown(p.rating), potential: realRatingShown(p.potential) }]] : [])) };
  const cast = castNote(t.save, date);
  const research = parcelResearch(t.save.tree?.gains ?? [], addDays(date, -1));
  const news = await db.fbNews.where('date').equals(addDays(date, -1)).toArray();
  const club = news.filter((n) => ARRIVAL_NEWS.test(n.id));
  const since = aroundOf(t.save).parcel ?? t.save.switch2a?.on ?? t.save.founded;
  const squad = since < date
    ? await db.fbNews.where('date').between(since, date, true, false).filter((n) => n.parcel === 'squad').toArray()
    : [];
  const chat = await parcelChat(date);
  const tiles = parcelTiles({
    result: Boolean(waiting || result),
    club: club.length > 0,
    squad: squad.length > 0,
    chat: chat.length > 0,
    table: physioDue(day),
    talks: talks.length > 0,
    scout: scouts.reports.length > 0 || scouts.leads.length > 0,
    academy: t.morning.grew.length > 0,
    cast: Boolean(cast),
    video: Boolean(t.morning.video),
    research: research.length > 0,
    pack: packs > 0,
  }, date, t.save.switch2a?.on);
  return { tiles, due: parcelDue(aroundOf(t.save).parcel, date, shut, tiles), shut, waiting, result, others, club, squad, chat, talks, packs, research, scouts, cast, today: day, sealAt: day.seal?.at };
}

/** True from Close the day until the 4 am roll-over: packs and results wait for the morning. */
export function useGroundShut(now = Date.now()): boolean | undefined {
  const date = dayOfLogging(now);
  return useLiveQuery(async () => groundShut(await db.days.get(date)), [date]);
}
