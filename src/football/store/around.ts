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
import { loadWorldDesk, readStorySubjects, readWorldNearness, worldStoryVisibility, type WorldParcelNews } from '../world/desk';
import { visibleStories } from '../world/stories';
import { nearnessOf, type NearnessContext } from '../world/storyteller';
import type { Story } from '../world/types';
import { loadHealth, type Health } from './gather';
import type { Tonight } from './hooks';
import { OWN } from './season';
import { realRatingShown } from '../players/cards';
import { on3a } from './switch3a';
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

/** Has the owner seen the stories dated `date`? A folded issue is seen once World was opened at or after it. */
const dotSeen = (save: FbSave, date: DayKey, today: DayKey) =>
  [save.worldDesk?.dotSeen, date === today ? save.worldDesk?.dotToday : undefined].some((seen) => seen !== undefined && seen >= date);

/** `date` is the day the stories are dated: the fold's day, which is the morning before the one the owner sees them on. */
export function worldDot(save: FbSave, stories: Story[], date: DayKey, ctx?: NearnessContext, watched = (_id: string) => false, today: DayKey = date): boolean {
  if (!on3a(save, date) || dotSeen(save, date, today)) return false;
  const nearness = ctx ?? { braboTier: 0, rivals: [], tierOf: {}, habitPeople: new Set<string>() };
  return visibleStories(stories, watched).some((s) => {
    if (s.date !== date || s.weight < 70) return false;
    const near = nearnessOf(s, nearness);
    return near === 'brabo' || near === 'former'
      || (near === 'division' && s.subjects.clubs.some((id) => id === nearness.nextOpp));
  });
}

/**
 * The tab dot. The night for day D is folded on D+1, so its stories are dated D while the owner looks on D+1: the dates
 * read are the latest folded issue's and today's own (a signing made today).
 */
export async function loadWorldDot(today: DayKey): Promise<boolean> {
  return db.transaction('r', [db.fbSave, db.fbStories, db.fbMatches, db.fbSeasons, db.fbPeople, db.fbPlayers, db.fbSquad], async () => {
    const save = await db.fbSave.get('save');
    if (!save || !on3a(save, today)) return false;
    const issue = save.worldDesk?.front.date;
    const dates = [...new Set([today, ...(issue && issue >= addDays(today, -1) && issue <= today ? [issue] : [])])]
      .filter((d) => !dotSeen(save, d, today));
    if (!dates.length) return false;
    const stories = await db.fbStories.where('date').anyOf(dates).filter((s) => s.weight >= 70).toArray();
    if (!stories.length) return false;
    const ctx = await readWorldNearness(save, await readStorySubjects(stories));
    const watched = await worldStoryVisibility(stories, save);
    return dates.some((d) => worldDot(save, stories, d, ctx, watched, today));
  });
}

export function useWorldDot(date: DayKey): boolean {
  return useLiveQuery(() => loadWorldDot(date), [date], false);
}

/** World was opened: the latest folded issue is seen, and so is everything dated today. */
export async function openWorld(today: DayKey): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    if (!save) return;
    const desk = save.worldDesk ?? { front: { date: '', ids: [] }, roundups: [], used: [] };
    const issue = desk.front.date <= today ? desk.front.date : '';
    const seen = issue > (desk.dotSeen ?? '') ? issue : desk.dotSeen;
    if (seen === desk.dotSeen && desk.dotToday === today) return;
    await db.fbSave.update('save', { worldDesk: { ...desk, dotSeen: seen, dotToday: today } });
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
  world?: WorldParcelNews;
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
  const world = on3a(t.save, date) ? (await loadWorldDesk(date, true)).parcel : undefined;
  const chat = await parcelChat(date);
  const tiles = parcelTiles({
    result: Boolean(waiting || result),
    world: Boolean(world),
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
  return { tiles, due: parcelDue(aroundOf(t.save).parcel, date, shut, tiles), shut, waiting, result, others, world, club, squad, chat, talks, packs, research, scouts, cast, today: day, sealAt: day.seal?.at };
}

/** True from Close the day until the 4 am roll-over: packs and results wait for the morning. */
export function useGroundShut(now = Date.now()): boolean | undefined {
  const date = dayOfLogging(now);
  return useLiveQuery(async () => groundShut(await db.days.get(date)), [date]);
}
