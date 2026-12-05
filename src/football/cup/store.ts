// Cup runs' only writer: the run in progress (cupRuns, saved after every card and every stop), the record book
// (cupBook) and finished runs (cupDone, summary only). A run never touches the league: the only writes outside these
// tables are the research and the album card a run pays (spec §11), into the tree as its own gain.
import { perksOfSave } from '../store/cast';
import { MEAL_CARD } from './pool';
import { lastDivision, stageIn, stageOf, worldOf } from '../pyramid/shape';
import { eyeChoices } from '../desk/course';
import { coursePasses } from '../desk/rules';
import { db } from '../../db/db';
import { dayOfLogging, type DayKey } from '../../domain/dates';
import { ABROAD, WORLD_CHAMPS_2 } from '../data/continental';
import { CLUBS, clubById, rememberClubs } from '../data/load';
import { loanById } from '../globe/loans';
import { hashSeed } from '../rng';
import { loadHealth } from '../store/gather';
import { isScoutedBy } from '../fog/fog';
import { fogToday } from '../store/fog';
import { OWN } from '../store/season';
import { earnPack, engineOf, packPayText } from '../store/tree';
import { emptyBook, payFor, record, type CupBook, type Pay } from './book';
import { dealDeck, type Deal } from './deck';
import { dealInputFor } from './gather';
import { startRun, summary, type RunCtx, type RunState, type RunSummary } from './run';

export interface CupRun {
  /** 'current': one run in progress at a time (spec §2). */
  id: 'current';
  kind: 'run';
  /** The deck a run took at its start (spec §3.4), for "How your deck was dealt". */
  deal: Deal;
  run: RunState;
  /** Set once the run has ended and been settled: what it paid and which records it broke. */
  end?: { pay: Pay; news: string[] };
}
/** A finished run, summary only. */
export interface CupDone extends RunSummary { n?: number; paid: number; album: boolean; endedAt: number }

/** Today's deck, from the last seven days. Read-only. */
export async function dealToday(today: DayKey = dayOfLogging(Date.now())): Promise<Deal> {
  const [h, save] = await Promise.all([loadHealth(), db.fbSave.get('save')]);
  const loans = (save?.globe?.loans ?? [])
    .filter((l) => l.from <= today && today <= l.until)
    .map((l) => ({ id: l.loan, name: loanById(l.loan)?.name ?? 'Loan player', axis: l.unit }));
  return dealDeck(dealInputFor(h, today, loans));
}

/**
 * The clubs a run may meet, at their league ratings, and the ones scouted: style and weak side known (desk spec §4,
 * Fork 2; it replaced "met in the league", spec §5.3).
 */
export async function runCtx(): Promise<RunCtx> {
  const save = await db.fbSave.get('save');
  const season = save ? await db.fbSeasons.get(save.season) : undefined;
  const stored = await db.fbClubs.toArray();
  rememberClubs(stored);
  const live = new Map(stored.map((c) => [c.id, c]));
  // World 2 (league spec §9): the clubs are the stored world's, and each cup's levels read the club's stage.
  const w2 = worldOf(season) === 2;
  const clubs = [
    ...(w2 ? stored.filter((c) => !c.folded).map((c) => {
      const d = clubById(c.id);
      return { id: c.id, name: d.name, short: d.short, rating: c.rating, tier: c.pool ? 0 : stageOf(c.tier), style: c.style, colours: d.colours, country: d.country, kind: c.old ? 'old' : d.kind, ...(c.pool ? { abroad: true } : {}) };
    }) : []),
    ...CLUBS.filter((c) => !w2 && !live.get(c.id)?.folded).map((c) => {
      const d = clubById(c.id);
      const s = live.get(c.id);
      return { id: c.id, name: d.name, short: d.short, rating: s?.rating ?? c.rating ?? 40, tier: s?.tier ?? c.tier, style: s?.style ?? c.style, colours: d.colours, country: c.country, kind: c.kind };
    }),
    // World 2: the clubs abroad are the stored pool (above); only the Club World Cup's champions are added.
    ...(w2 ? WORLD_CHAMPS_2 : ABROAD).map((c) => ({ id: c.id, name: c.name, short: c.short, rating: c.rating ?? 70, tier: c.tier, style: c.style, colours: c.colours, country: c.country, kind: c.kind, abroad: true })),
  ];
  const today = fogToday();
  const scouted = save ? clubs.filter((c) => isScoutedBy(save, c.id, today)).map((c) => c.id) : [];
  return { clubs, scouted, ownTier: stageIn(season, season?.tierOf[OWN] ?? lastDivision(season)) };
}

/** The run in progress (a layer-2 try match is dropped: it has no map). */
export async function loadRun(): Promise<CupRun | undefined> {
  const r = await db.cupRuns.get('current');
  if (r && (r as { kind: string }).kind !== 'run') { await db.cupRuns.delete('current'); return undefined; }
  return r;
}
export const loadBook = async (): Promise<CupBook> => (await db.cupBook.get('book')) ?? emptyBook();

/** Deals today's deck and starts a run of a cup. One run at a time: refuses if one is in progress. */
export async function startCupRun(cup: number, now = Date.now()): Promise<CupRun> {
  const cur = await loadRun();
  if (cur && !cur.run.over) throw new Error('a run is in progress');
  const date = dayOfLogging(now);
  const deal = await dealToday(date);
  const save = await db.fbSave.get('save');
  // The cast's heirlooms and meal card join this run's pool once a bond rank brings them (Fork 4).
  const held = save ? perksOfSave(save) : [];
  const cast = [...held.filter((p) => p.key === 'heirloom' && p.item).map((p) => p.item!), ...(held.some((p) => p.key === 'meal-card') ? [MEAL_CARD] : [])];
  const run = startRun({ cup, seed: hashSeed('cup-run', date, String(now)), date, now, deck: deal.cards, eye: eyeChoices(coursePasses(save?.desk)), cast });
  const rec: CupRun = { id: 'current', kind: 'run', deal, run };
  await db.cupRuns.put(rec);
  return rec;
}

/** Saves the run after every card and every stop; once it has ended, settles it once. */
export async function saveRun(run: RunState, now = Date.now()): Promise<CupRun['end'] | undefined> {
  return db.transaction('rw', [db.cupRuns, db.cupBook, db.cupDone, db.fbSave, db.fbSeasons], async () => {
    const cur = await db.cupRuns.get('current');
    if (!cur) return undefined;
    if (cur.end) return cur.end;
    if (!run.over) { await db.cupRuns.update('current', { run }); return undefined; }
    const end = await settle(run, now);
    await db.cupRuns.put({ ...cur, run, end });
    return end;
  });
}

async function settle(run: RunState, now: number): Promise<NonNullable<CupRun['end']>> {
  const today = dayOfLogging(now);
  const s = summary(run);
  const book0 = (await db.cupBook.get('book')) ?? emptyBook();
  const pay = payFor(book0, s, today);
  const { book, news } = record(book0, s, today, pay.research > 0 || pay.album);
  await db.cupBook.put(book);
  if (pay.research > 0 || pay.album) {
    const save = await db.fbSave.get('save');
    if (save) {
      const eng = structuredClone(engineOf(save));
      if (pay.research > 0) {
        eng.earned += pay.research;
        eng.gains = [...eng.gains, { on: today, n: pay.research, why: 'cup' as const, note: 'A cup run' }].slice(-60);
      }
      if (pay.album) {
        const season = await db.fbSeasons.get(save.season);
        const payout = earnPack({ save, season }, eng, today, 'cup-final', 'Reaching the cup final', 'single');
        if (payout) {
          pay.album = false;
          pay.research += payout.research;
          pay.why = `The first run to end today pays ${pay.research} research. ${packPayText('Reaching the cup final', payout)}`;
        }
      }
      await db.fbSave.put({ ...save, tree: eng });
    }
  }
  await db.cupDone.add({ ...s, paid: pay.research, album: pay.album, endedAt: now });
  return { pay, news };
}

/** Leaves a finished run: the next one can start. */
export const clearRun = () => db.cupRuns.delete('current');
