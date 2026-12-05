// Football engine 2, layer 3 (the tree), inside the day-by-day play. play.ts calls these four hooks; nothing else
// in play.ts knows about the tree:
//   treeDay      every day, after the ground: habit counts, research, the track, bounties, projects, eurekas, the board
//   treeAbilities before a match: the tree's situational bonuses, boons and waiting boosts, as Brabo abilities
//   treeMatch    after a match: lesson points, a pack for a final won
//   treeSeasonEnd at the season's end: the board's verdicts, the tree's money, wages and leave, a promotion pack
// Taps (research, boons, bounties, packs, moments seen) write save.treeUser only, in store/treeActions.ts.
import { treeRotation } from '../tree/rotation';
import { addDays, weekStart, type DayKey } from '../../domain/dates';
import { BOUNTIES, BOARD_RESEARCH, TRACK_KIT_PIECES, TRACK_THEMES } from '../content/season';
import { BOOSTS, packPayoutAt } from '../content/packs';
import { ERAS } from '../content/tree';
import { STAFF, staffById } from '../content/staff';
import type { Reward } from '../content/types';
import { reachOf } from '../continental';
import { legendId } from '../rivals';
import { hashSeed, rng } from '../rng';
import type { MatchCtx } from '../engine';
import type { Ctx } from '../players/attributes';
import { playersOn } from '../players/catalogue';
import type { FbPlayer } from '../players/types';
import { freshnessOn } from '../rotation/condition';
import { breakToday } from '../rotation/limitBreak';
import { BASE_RULES, type RotationRules } from '../rotation/rules';
import { freshnessScale } from '../rotation/traits';
import type { Row } from '../table';
import type { BraboAbility, Tier } from '../types';
import { addMetrics, dayMetrics } from '../tree/metrics';
import { lastDivision, stageIn, worldOf, seasonMoneyScale } from '../pyramid/shape';
import { projectDay, projectOpen, TREE_PROJECTS } from '../tree/projects';
import { activeEffects, erasOpen, eurekasDue, lessonFor, LOGGED_DAY, ruleValue, settle, techById, type Active } from '../tree/research';
import { boardDef, boardFor, boonsThisSeason, bountiesPicked, bountyProgress, objectiveMet, strengthOf, trackDue, type SeasonFacts } from '../tree/season';
import { albumProgress, boostsWaiting, collected, drawCard, openEarnedPack } from '../tree/packs';
import { doctorLevel, healDays, payWages, treeIncome } from '../tree/staff';
import type { StaffEvent } from '../tree/staffLines';
import { emptyEngine, emptyUser, type PackEarned, type PackSource, type ResearchWhy, type TreeEngine, type TreeUser } from '../tree/types';
import type { Health } from './gather';
import { OWN } from './season';
import { on2b } from './switch2b';
import type { Roster } from './players';
import type { FbBundle, FbNews, FbSave, FbSeason, StoredMatch } from './tables';

/** Days of habit counts kept (eureka windows are at most 30 days, bounty weeks 7). */
export const KEEP_DAYS = 70;
const GAINS_KEPT = 60;

/** What the hooks need from play.ts's world. */
export interface TreeCtx {
  recordingDay?: DayKey;
  h: Health;
  save: FbSave;
  season: FbSeason;
  bundles: Map<string, FbBundle>;
  news: FbNews[];
  staffEvent?: (date: DayKey, event: StaffEvent) => void;
  /** Every Brabo match so far, oldest first (stored and this play's). */
  matches: () => StoredMatch[];
  clubs: Map<string, { id: string; tier: Tier; rating: number }>;
}

export const engineOf = (s: FbSave): TreeEngine => s.tree ?? emptyEngine();
export const userOf = (s: FbSave): TreeUser => s.treeUser ?? emptyUser();
export const researchedOf = (s: FbSave) => userOf(s).researched.map((r) => r.id);

const cardKey = (date: DayKey, why: string) => `${date}:card:${why}`;
const grantKey = (date: DayKey, why: string, seed: string) => `${cardKey(date, why)}:${seed}`;

/** Album ownership and duplicate research use the same record as an opened single card. */
export function grantCard(save: FbSave, date: DayKey, why: string, seed: string): { card: string; dup: boolean } {
  const user = userOf(save);
  const id = grantKey(date, why, seed);
  const prior = user.opened.find((o) => o.id === id);
  const item = prior?.items[0] ?? drawCard(rng(hashSeed('card', date, why, seed)), collected(user));
  if (!prior) {
    const opened = [...user.opened, { id, on: date, items: [item] }];
    save.treeUser = settle(engineOf(save), { ...user, opened }, date).user;
  }
  return { card: item.id!, dup: Boolean(item.duplicate) };
}

export function awardCard(c: Pick<TreeCtx, 'save' | 'news'>, date: DayKey, event: string, note: string, seed: string, matchId?: string) {
  if (!on2b(c.save, date)) return;
  const opened = userOf(c.save).opened;
  const key = cardKey(date, event);
  const record = grantKey(date, event, seed);
  if (opened.some((o) => o.id === record)) return;
  // A double-header can earn the same event twice on one date.
  const id = opened.some((o) => o.id.startsWith(`${key}:`)) ? record : key;
  grantCard(c.save, date, event, seed);
  c.news.push({ id, date, kind: 'club', text: `${note}: a card for the album.`, ...(matchId ? { matchId } : {}) });
}

export function staffAtWork(save: FbSave, id: string): boolean {
  const staff = staffById(id);
  return Boolean(staff && researchedOf(save).includes(staff.tech) && !engineOf(save).leave.includes(id));
}
/** Every built project and ground bundle. */
export const builtOf = (bundles: Iterable<FbBundle>) => [...bundles].filter((b) => b.done).map((b) => b.id);

/** The effects switched on today: techs, staff at work, built projects, this season's boons, and any boosts named. */
export function activeFor(save: FbSave, bundles: Iterable<FbBundle>, boosts: string[] = []): Active {
  const eng = engineOf(save), user = userOf(save);
  return activeEffects({ researched: user.researched.map((r) => r.id), leave: eng.leave, projectsDone: builtOf(bundles), boons: boonsThisSeason(user, save.season), boosts });
}

function gain(eng: TreeEngine, on: DayKey, n: number, why: ResearchWhy, note?: string) {
  if (n <= 0) return;
  eng.earned += n;
  eng.gains = [...eng.gains, { on, n, why, ...(note ? { note } : {}) }].slice(-GAINS_KEPT);
}
type PackContext = Pick<TreeCtx, 'save'> & Partial<Pick<TreeCtx, 'season' | 'news' | 'bundles' | 'recordingDay'>>;

export function earnPack(c: PackContext, eng: TreeEngine, on: DayKey, source: PackSource, note: string,
  size: PackEarned['size'] = 'normal', id = `${source}:${on}:${eng.packs.length}`) {
  const { save, season } = c;
  if (!save.switch2a || on < save.switch2a.on) {
    const pack = { id, on, source, size, season: save.season };
    eng.packs = [...eng.packs, pack];
    const openedOn = c.recordingDay ?? save.lastPlayed ?? on;
    if (save.switch2a && openedOn >= save.switch2a.on) {
      openStoredPack(pack, c, eng, openedOn, c.bundles?.values() ?? []);
    }
    return undefined;
  }
  const stage = stageIn(season ?? save, season?.tierOf[OWN] ?? lastDivision(season ?? save));
  const payout = packPayoutAt(source, size, stage);
  gain(eng, on, payout.research, source === 'bounty' ? 'bounty' : 'pack', note);
  save.budget = Math.round((save.budget + payout.money) * 1000) / 1000;
  return payout;
}

export function packPayText(note: string, payout: { research: number; money: number }) {
  return `${note} pays ${Number(payout.research.toFixed(3))} research and ${payout.money}m.`;
}

function packNews(c: PackContext, eng: TreeEngine, on: DayKey, source: PackSource, note: string) {
  const payout = earnPack(c, eng, on, source, note);
  if (payout) c.news?.push({ id: `${on}:pack-pay:${source}`, date: on, kind: 'club', text: packPayText(note, payout) });
}

export function settleTree(c: PackContext, eng: TreeEngine, user: TreeUser, on: DayKey) {
  const result = settle(eng, user, on);
  const switchDay = c.save.switch2a?.on;
  if (!switchDay || on < switchDay) return result;
  for (const id of result.done) {
    const note = `Researching ${techById(id)!.name}`;
    const payout = earnPack(c, eng, on, 'tech', note, 'normal', `tech:${id}`);
    if (payout) c.news?.push({ id: `${on}:pack-pay:tech:${id}`, date: on, kind: 'club', text: packPayText(note, payout) });
  }
  return result;
}

export function openStoredPacks(save: FbSave, date: DayKey, bundles: Iterable<FbBundle> = [], c: PackContext = { save }): void {
  const eng = structuredClone(engineOf(save));
  const built = [...bundles];
  const opened = new Set(userOf(save).opened.map((p) => p.id));
  for (const pack of eng.packs) {
    if (opened.has(pack.id)) continue;
    openStoredPack(pack, c, eng, date, built);
    opened.add(pack.id);
  }
  if (save.tree) save.tree = eng;
}

function openStoredPack(pack: PackEarned, c: PackContext, eng: TreeEngine, date: DayKey, bundles: Iterable<FbBundle>) {
  const save = { ...c.save, tree: eng };
  const user = openEarnedPack(pack, save, activeFor(save, bundles), date);
  c.save.treeUser = settleTree(c, eng, user, date).user;
}
/** Pays a reward from the track or a bounty. */
function pay(c: TreeCtx, eng: TreeEngine, r: Reward, on: DayKey, source: PackSource, note: string) {
  const season = c.save.season;
  switch (r.kind) {
    case 'pack': return earnPack(c, eng, on, source, note, r.size === 'big' ? 'big' : 'normal');
    case 'album-card': return earnPack(c, eng, on, source, note, 'single');
    case 'research': gain(eng, on, r.n, source === 'bounty' ? 'bounty' : 'pack', note); break;
    case 'boon-pick': eng.boonExtra = { ...eng.boonExtra, [season]: (eng.boonExtra?.[season] ?? 0) + 1 }; break;
    case 'kit-piece': eng.kitPieces = [...eng.kitPieces, TRACK_KIT_PIECES[(season - 1) % TRACK_KIT_PIECES.length].id]; break;
    case 'theme': eng.themes = [...eng.themes, TRACK_THEMES[(season - 1) % TRACK_THEMES.length].id]; break;
    case 'icon-odds': eng.iconOdds += r.pct; break;
    case 'track-catchup': eng.track = { ...eng.track, catchups: eng.track.catchups + 1 }; break;
    case 'money': case 'boost': break;
  }
}

/** Every day, after the ground: the tree's whole day. `youthDays` are academy-linked sessions today. */
export function treeDay(c: TreeCtx, date: DayKey, youthDays: number) {
  const s = c.save;
  const eng: TreeEngine = structuredClone(engineOf(s));
  let user: TreeUser = userOf(s);
  const researched = () => user.researched.map((r) => r.id);
  for (const e of erasOpen(researched())) if (!eng.eurekaBase[e]) eng.eurekaBase[e] = { on: date, m: { ...eng.total } };

  // 1. Habit counts.
  const m = dayMetrics(c.h, date, { bedtime: s.bedtime, youthDays });
  eng.days = [...eng.days.filter((d) => d.date !== date), { date, m }].slice(-KEEP_DAYS);
  eng.total = addMetrics(eng.total, m);
  if (m.logged) gain(eng, date, LOGGED_DAY, 'logged');
  // The pre-season tour (ledger O40): with its tech, each logged day between seasons (the days before the next
  // season's day 1) is a day on tour and pays the tech's research. From the day the tech is owned; no back-pay.
  const on = activeFor(s, c.bundles.values());
  const tour = ruleValue(on, 'research-tour', 0);
  if (tour > 0 && s.phase === 'event' && m.logged) {
    gain(eng, date, tour, 'tour', 'A day on tour');
    c.staffEvent?.(date, { staff: 'tour-manager', weight: 1, vars: {} });
  }
  // The museum (ledger O40): each finished album set pays its research once a week, on the week's first day.
  const museum = ruleValue(on, 'museum-research', 0);
  const sets = museum > 0 && weekStart(date) === date ? albumProgress(user).filter((p) => p.done).length : 0;
  if (sets) {
    gain(eng, date, sets * museum, 'museum', sets === 1 ? 'One finished album set' : `${sets} finished album sets`);
    c.staffEvent?.(date, { staff: 'curator', weight: 1, vars: {} });
  }

  // 2. The season track and the week's pack.
  if (s.phase === 'season') {
    if (eng.track.season !== s.season) eng.track = { season: s.season, steps: [], catchups: 0 };
    if (m.logged && !eng.track.steps.includes(date)) eng.track = { ...eng.track, steps: [...eng.track.steps, date] };
    // The weekly reward needs a logged day outside an international break.
    if (s.day % 7 === 0 && !(s.globe?.breaks ?? []).some((b) => b.days.includes(date)) && eng.days.some((d) => d.date > addDays(date, -7) && d.m.logged)) packNews(c, eng, date, 'week-finished', 'Finishing the week');
  }

  // 3. Bounties picked this week.
  const week = weekStart(date);
  for (const id of bountiesPicked(user, week)) {
    const key = `${week}:${id}`;
    const b = BOUNTIES.find((x) => x.id === id); // picks were checked against the offer when made
    if (!b || eng.bountiesDone.includes(key)) continue;
    if (bountyProgress(eng, b, week, date) >= b.target.count) {
      eng.bountiesDone = [...eng.bountiesDone, key];
      const payout = pay(c, eng, b.reward, date, 'bounty', b.name);
      c.news.push({ id: `${date}:bounty:${id}`, date, kind: 'club', text: payout ? packPayText(b.name, payout) : `Bounty done: ${b.name}.` });
    }
  }
  // Track rewards (after bounties, so a catch-up step pays the same day).
  if (s.phase === 'season') for (const step of trackDue(eng, s.season, worldOf(s))) {
    eng.trackPaid = [...eng.trackPaid, `${s.season}:${step.step}`];
    const note = `Track day ${step.step}`;
    const payout = pay(c, eng, step.reward!, date, 'track', note);
    if (payout) c.news.push({ id: `${date}:pack-pay:track:${step.step}`, date, kind: 'club', text: packPayText(note, payout) });
  }

  // 4. The club doctor: experience on days every medicine was kept, while at work.
  if (researched().includes('p-physioroom') && !eng.leave.includes('club-doctor') && m.meds) {
    const before = doctorLevel(eng.doctorXp);
    eng.doctorXp++;
    const level = doctorLevel(eng.doctorXp);
    if (level > before) {
      if (c.staffEvent && on2b(s, date)) {
        c.staffEvent(date, { staff: 'club-doctor', weight: 2, vars: { report: `Level ${level}. Knocks heal a day sooner.` } });
      } else {
        c.news.push({ id: `${date}:doctor`, date, kind: 'club', text: `The club doctor reaches level ${level}. Knocks heal a day sooner.` });
      }
    }
  }

  // 5. Projects from the tree: new stages and journeys.
  const tier = c.season.tierOf[OWN];
  // Projects open by stage (spec §9); the board below reads the division itself.
  const g = { tier: stageIn(c.season, tier), moved: Boolean(s.moved), done: builtOf(c.bundles.values()), researched: researched() };
  for (const p of TREE_PROJECTS) {
    if (on2b(s, date) && p.source !== 'journey') continue;
    if (!projectOpen(p, g)) continue;
    const cur = c.bundles.get(p.id) ?? { id: p.id, progress: {} };
    const { state, spent } = projectDay(p, cur, m, s.budget, date);
    c.bundles.set(p.id, state);
    if (!state.done) continue;
    s.budget = Math.round((s.budget - spent) * 1000) / 1000;
    g.done = [...g.done, p.id];
    if (p.place) s.openings = [...(s.openings ?? []), p.id];
    c.news.push({ id: `${date}:built:${p.id}`, date, kind: 'club', text: `${p.name} is ${p.place ? 'built' : 'done'}. ${p.reward}` });
  }

  // 6. Eurekas, then the bank settles the tech being saved for.
  for (const id of eurekasDue(eng, researched(), date)) {
    eng.eurekas = [...eng.eurekas, { id, on: date }];
    c.news.push({ id: `${date}:eureka:${id}`, date, kind: 'club', text: `Eureka: ${techById(id)!.name} costs half. ${techById(id)!.eureka.text}` });
  }
  const st = settleTree(c, eng, user, date);
  user = st.user;
  // O41 11 (O42): a tech that hires staff says who joins.
  for (const id of st.done) {
    const joins = STAFF.filter((x) => x.tech === id).map((x) => x.name);
    c.news.push({ id: `${date}:tech:${id}`, date, kind: 'club', text: `Researched: ${techById(id)!.name}.${joins.length ? ` ${joins.join(' and ')} ${joins.length === 1 ? 'joins' : 'join'} the staff.` : ''}` });
  }
  for (const e of erasOpen(researched())) if (!eng.eurekaBase[e]) {
    eng.eurekaBase[e] = { on: date, m: { ...eng.total } };
    c.news.push({ id: `${date}:era:${e}`, date, kind: 'club', text: `A new era: ${ERAS.find((x) => x.id === e)!.name}.` });
  }

  // 7. The board sets its two objectives on the season's first day.
  if (s.phase === 'season' && !eng.board.some((b) => b.season === s.season)) {
    const ids = Object.keys(c.season.tierOf).filter((id) => c.season.tierOf[id] === tier && id !== OWN);
    const own = c.clubs.get(OWN)?.rating ?? 50;
    const strength = strengthOf(own, ids.map((id) => c.clubs.get(id)?.rating ?? 50));
    const derbyOn = c.season.tierOf[legendId()] === tier;
    const objs = boardFor(s.season, strength, { inContinental: Boolean(c.season.continental?.field.includes(OWN)), derbyOn, divisionSize: ids.length + 1, topTier: tier === 1 }, worldOf(s));
    eng.board = [...eng.board, { season: s.season, strength, ids: objs.map((o) => o.id) }];
  }
  s.tree = eng;
  s.treeUser = user;
}

/**
 * New Club legends (spec §4; ledger O40, Testimonials): the day a player becomes one, Story says so; with the
 * Testimonials tech, the night brings a pack. Never a match, so no result, table or chance moves. Only legends made
 * from now on: a legend from before the tech gets nothing back.
 */
export const TESTIMONIALS_TECH = 'n-testimonials';
export const LEGEND_REASONS: Record<NonNullable<FbPlayer['clubLegend']>['why'], string> = {
  apps: '100 appearances',
  record: 'a club record held for 26 weeks',
  seasons: 'three seasons in the squad',
  years: 'two years at the club',
  sessions: '300 sessions',
  matches: '100 matches for Brabo',
};

export function treeLegends(c: PackContext & Pick<TreeCtx, 'news'>, date: DayKey, legends: { id: string; name: string; why: keyof typeof LEGEND_REASONS }[]) {
  const s = c.save;
  const owned = researchedOf(s).includes(TESTIMONIALS_TECH);
  const eng: TreeEngine = structuredClone(engineOf(s));
  for (const p of legends) {
    c.news.push({ id: `${date}:legend:${p.id}`, date, kind: 'club', text: `${p.name} is a Club legend: ${LEGEND_REASONS[p.why]}.` });
    if (!owned) continue;
    const id = `testimonial:${p.id}`;
    if (eng.packs.some((x) => x.id === id) || eng.testimonialsPaid?.includes(p.id)) continue;
    const payout = earnPack(c, eng, date, 'testimonial', `A testimonial night for ${p.name}`, 'normal', id);
    if (payout) eng.testimonialsPaid = [...(eng.testimonialsPaid ?? []), p.id];
    c.news.push({ id: `${date}:testimonial:${p.id}`, date, kind: 'club', text: `A testimonial night for ${p.name}: old teammates, a full stand and no league points. ${payout ? packPayText('It', payout) : 'It brings a pack.'}` });
    awardCard(c, date, 'testimonial', `A testimonial for ${p.name}`, p.id);
  }
  if (owned) s.tree = eng;
}

/** Waiting boosts that fit this match: a derby boost waits for a derby, a cup boost for a cup night, a home boost for home. */
function boostFits(id: string, ctx: MatchCtx, home: boolean): boolean {
  const b = BOOSTS.find((x) => x.id === id);
  if (!b || b.kind === 'kit-trim') return false;
  const w = 'when' in b.effect ? b.effect.when : 'always';
  if (w === 'derby') return Boolean(ctx.derby);
  if (w === 'cup') return ['bigcup', 'tiercup', 'playoff', 'continental', 'clubworld', 'event'].includes(ctx.comp ?? '');
  if (w === 'home-late' || w === 'home') return home;
  return true;
}
/**
 * Before a match: the tree's situational bonuses as Brabo abilities (under the ±3 cap), the knock healing, and the
 * boosts used tonight (marked used on the save).
 */
export function treeAbilities(c: Pick<TreeCtx, 'save' | 'bundles'>, ctx: MatchCtx, home: boolean): { abilities: BraboAbility[]; heal: number; boosts: string[] } {
  const eng = engineOf(c.save), user = userOf(c.save);
  const waiting = boostsWaiting(user, eng.boostsUsed).filter((b) => boostFits(b.id, ctx, home));
  const a = activeFor(c.save, c.bundles.values(), waiting.map((b) => b.id));
  const abilities: BraboAbility[] = [];
  a.named.forEach(({ name, effect: e }, i) => {
    if (e.kind === 'axis') abilities.push({ id: `tree:${i}`, name, axis: e.axis, d: e.d, when: e.when, side: e.side === 'both' ? undefined : e.side, tree: true });
    if (e.kind === 'retake') abilities.push({ id: `tree-retake:${i}`, name, when: e.when === 'always' ? undefined : e.when, retake: true });
  });
  if (waiting.length) c.save.tree = { ...eng, boostsUsed: [...eng.boostsUsed, ...waiting.map((b) => b.key)] };
  const doctorAtWork = researchedOf(c.save).includes('p-physioroom') && !eng.leave.includes('club-doctor');
  return { abilities, heal: healDays(a, eng.doctorXp, doctorAtWork), boosts: waiting.map((b) => b.id) };
}

/** After a match: lesson points (losses teach the most), and a pack for a final won. */
export function treeMatch(c: PackContext & Pick<TreeCtx, 'bundles' | 'staffEvent'>, m: StoredMatch) {
  const eng = structuredClone(engineOf(c.save));
  const a = activeFor(c.save, c.bundles.values());
  const l = lessonFor(m.result, a);
  gain(eng, m.date, l.n, l.why);
  if (m.result === 'L') c.staffEvent?.(m.date, { staff: 'press-officer', weight: 1, vars: {} });
  if (m.result === 'D') c.staffEvent?.(m.date, { staff: 'tour-manager', weight: 1, vars: {} });
  if (m.result === 'W' && /(^|, )Final$|Playoff final/.test(m.round ?? '')) packNews(c, eng, m.date, 'final-won', 'Winning the final');
  c.save.tree = eng;
}

/** The season's facts the board reads. */
export function seasonFacts(c: Pick<TreeCtx, 'season' | 'save'> & { matches: StoredMatch[] }, tables: Record<Tier, Row[]>, promoted: boolean): SeasonFacts {
  const tier = c.season.tierOf[OWN];
  const rows = tables[tier] ?? [];
  const pos = Math.max(1, rows.findIndex((r) => r.id === OWN) + 1);
  const mine = c.matches.filter((m) => m.season === c.save.season);
  const league = mine.filter((m) => m.comp === 'league');
  let run = 0, best = 0;
  for (const m of league.filter((x) => x.braboHome)) { run = m.result === 'L' ? 0 : run + 1; best = Math.max(best, run); }
  const reached = (b?: { rounds: { name: string; ties: { home: string; away: string | null }[] }[]; winner?: string }) =>
    b ? [...b.rounds.filter((r) => r.ties.some((t) => t.home === OWN || t.away === OWN)).map((r) => r.name), ...(b.winner === OWN ? ['win'] : [])] : [];
  const tc = Object.values(c.season.tiercups).find((b) => b.rounds.some((r) => r.ties.some((t) => t.home === OWN || t.away === OWN)));
  const ant = c.season.tierOf[legendId()];
  const antPos = rows.findIndex((r) => r.id === legendId()) + 1;
  const reach = reachOf(c.season.continental, OWN);
  const contMap = { phase: 'group', qf: 'r16', sf: 'sf', final: 'final', winner: 'final' } as const;
  return {
    position: pos, divisionSize: rows.length, promoted,
    playoffs: Boolean(c.season.playoffs[tier]?.semis?.some(([h, aw]) => h === OWN || aw === OWN)),
    goals: rows.find((r) => r.id === OWN)?.gf ?? 0,
    cleanSheets: mine.filter((m) => m.score[1] === 0).length,
    derbyWins: mine.filter((m) => m.opp === legendId() && m.result === 'W').length,
    homeUnbeaten: best,
    aboveRival: ant === undefined ? undefined : ant > tier ? true : ant < tier ? false : antPos ? pos < antPos : undefined,
    bigcup: reached(c.season.bigcup), tiercup: reached(tc),
    continental: reach ? contMap[reach] : undefined,
    inContinental: Boolean(c.season.continental?.field.includes(OWN)),
    derbyOn: ant === tier,
  };
}

/**
 * The season's end (after the income is in): the board's verdicts (10 research each met, a dry note otherwise), the
 * tree's money, a pack for promotion, then wages in hiring order. Staff the budget can't cover go on leave.
 */
export function treeSeasonEnd(c: TreeCtx, date: DayKey, tables: Record<Tier, Row[]>, promoted: boolean, base: { gate: number; tv: number; sponsors: number; shop: number; continental: number }) {
  const s = c.save;
  const eng = structuredClone(engineOf(s));
  const facts = seasonFacts({ season: c.season, save: s, matches: c.matches() }, tables, promoted);
  const set = eng.board.find((b) => b.season === s.season);
  if (set && !set.verdicts) {
    set.verdicts = set.ids.map((id) => ({ id, met: objectiveMet(boardDef(id, worldOf(s)), facts) }));
    for (const v of set.verdicts) {
      const o = boardDef(v.id, worldOf(s));
      if (v.met) gain(eng, date, BOARD_RESEARCH, 'board', o.text);
      c.news.push({ id: `${date}:board:${o.id}`, date, kind: 'club', text: `From the chairman: ${v.met ? o.met : o.missed}` });
    }
  }
  if (promoted) packNews(c, eng, date, 'promotion', 'Promotion');
  const tier = stageIn(c.season, c.season.tierOf[OWN]);
  const a = activeFor(s, c.bundles.values());
  const lines = treeIncome(a, tier, base);
  if (lines.length) {
    const sum = lines.reduce((t, l) => t + l.amount, 0);
    s.budget = Math.round((s.budget + sum) * 1000) / 1000;
    s.income = s.income ? { ...s.income, lines: [...s.income.lines, ...lines] } : { season: s.season, lines };
  }
  const bill = payWages(researchedOf(s), tier, s.budget, seasonMoneyScale(c.season));
  s.budget = bill.budget;
  const back = eng.leave.filter((id) => !bill.leave.includes(id));
  const off = bill.leave.filter((id) => !eng.leave.includes(id));
  eng.leave = bill.leave;
  eng.wages = { season: s.season, paid: bill.paid, staff: bill.staff };
  if (bill.paid) s.income = { ...(s.income ?? { season: s.season, lines: [] }), lines: [...(s.income?.lines ?? []), { name: 'Staff wages', amount: -bill.paid }] };
  if (off.length) c.news.push({ id: `${date}:leave`, date, kind: 'club', text: `${off.length === 1 ? 'One of the staff goes' : `${off.length} staff go`} on leave until the budget can cover the wages. No debt.` });
  if (back.length) c.news.push({ id: `${date}:back`, date, kind: 'club', text: `Back from leave: wages covered again.` });
  s.tree = eng;
}

/** Knock healing tonight (the physio, the recovery pool, the club doctor's levels). */
export function healNow(save: FbSave, bundles: Map<string, FbBundle>): number {
  const eng = engineOf(save);
  const doctorAtWork = researchedOf(save).includes('p-physioroom') && !eng.leave.includes('club-doctor');
  return healDays(activeFor(save, bundles.values()), eng.doctorXp, doctorAtWork);
}
/** Seats the tree's new stages add (upper tiers, corners); ground.ts counts the shipped stands. */
export const stageCapacity = (done: string[]) => TREE_PROJECTS.filter((p) => p.capacity && done.includes(p.id)).reduce((t, p) => t + p.capacity!, 0);

/** The tree's hand on tonight's rotation: rules, open formations, unit captains (see tree/rotation.ts). */
export const rotationOf = (save: FbSave, bundles: Iterable<FbBundle>) => treeRotation(activeFor(save, bundles));

/** Read the just-recorded player changes against the same calculation with each staff rule removed. */
export function rotationStaffEvents(c: Pick<TreeCtx, 'h' | 'save' | 'staffEvent'>, date: DayKey, ctx: Ctx, before: Roster, after: Roster, rules: RotationRules) {
  if (!c.staffEvent) return;
  if (rules.fuelBreakDays < BASE_RULES.fuelBreakDays && staffAtWork(c.save, 'nutritionist')) {
    const fuelBreaks = [...after.values()].filter((p) => p.limitBreaks.length > (before.get(p.id)?.limitBreaks.length ?? 0)
      && p.limitBreaks.some((b) => b.on === date && (b.why === 'calories' || b.why === 'protein')));
    if (fuelBreaks.length) {
      const defs = playersOn(c.h, date);
      const base = { ...rules, fuelBreakDays: BASE_RULES.fuelBreakDays };
      const helped = fuelBreaks.find((p) => {
        const old = before.get(p.id);
        const def = defs.find((d) => d.id === p.id);
        return old && def && !breakToday(ctx, { ...def, signed: old.signed }, { ...old, status: p.status }, date, base);
      });
      if (helped) c.staffEvent(date, { staff: 'nutritionist', weight: 2, vars: { player: helped.name } });
    }
  }

  const strength = rules.freshnessReturn > BASE_RULES.freshnessReturn && staffAtWork(c.save, 'strength-coach');
  const hydro = rules.freshnessCost < BASE_RULES.freshnessCost && staffAtWork(c.save, 'hydrotherapist');
  if (!strength && !hydro) return;
  const exercises = [...after.values()].filter((p) => p.on === date && p.kind === 'exercise' && p.status === 'squad' && p.fresh != null);
  const helped = (restDay: boolean, base: RotationRules) => exercises.find((p) => {
    const refs = p.refs ?? [p.ref!];
    const trained = (day: DayKey) => !ctx.sick.has(day) && refs.some((id) => ctx.setsBy.get(id)?.some((s) => s.date === day && !s.drop));
    return (restDay ? !trained(date) : trained(date) && trained(addDays(date, -1)))
      && p.fresh! > freshnessOn(trained, date, base, freshnessScale(p));
  });
  const rested = strength && helped(true, { ...rules, freshnessReturn: BASE_RULES.freshnessReturn });
  if (rested) c.staffEvent(date, { staff: 'strength-coach', weight: 2, vars: { player: rested.name } });
  const trained = hydro && helped(false, { ...rules, freshnessCost: BASE_RULES.freshnessCost });
  if (trained) c.staffEvent(date, { staff: 'hydrotherapist', weight: 2, vars: { report: `${trained.name} came through two training days with fresher legs.` } });
}

/**
 * Past days count toward what the club was given on arrival (owner's letter A, O41; finding 12, O42): once per placed
 * save, every building and project open and unbuilt gets the 28 days before arrival, counted the way each counts a day.
 * Nothing completes here (a finished one is paid for and announced on the next real day); `credit` marks it done.
 */
export function creditArrival(c: TreeCtx, ground: { add: (date: DayKey) => void }) {
  const r = c.save.redrawn;
  if (!r?.on || c.save.arrivalCredit) return;
  const from = addDays(r.on, -28);
  const g = { tier: stageIn(c.season, c.season.tierOf[OWN]), moved: Boolean(c.save.moved), done: builtOf(c.bundles.values()), researched: userOf(c.save).researched.map((x) => x.id) };
  const open = TREE_PROJECTS.filter((p) => projectOpen(p, g) && !c.bundles.get(p.id)?.done);
  for (let d = from; d < r.on; d = addDays(d, 1)) {
    const m = dayMetrics(c.h, d, { bedtime: c.save.bedtime, youthDays: 0 });
    for (const p of open) {
      const cur = c.bundles.get(p.id) ?? { id: p.id, progress: {} };
      c.bundles.set(p.id, { ...projectDay(p, cur, m, -1, d).state, credit: r.on });
    }
    ground.add(d);
  }
  c.save.arrivalCredit = r.on;
}
