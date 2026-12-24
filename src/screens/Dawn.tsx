import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAllDays, useAllSets, useEntries, useSessions, useSettings, useToday } from '../db/hooks';
import { addDays } from '../domain/dates';
import { fmt1, fmtClock, fmtInt } from '../domain/format';
import { findSession } from '../domain/plan';
import { regionAt } from '../domain/regions';
import { sleepMinutes, stepsGoal } from '../domain/rings';
import { kmFromSteps, positionAt } from '../domain/walk';
import { themeDayOn } from '../domain/calendar';
import { go } from '../router';
import { dayRings, nextUp } from '../state/derived';
import { ensureReveal } from '../state/reveal';
import '../styles/creatures.css';

export function nightLine(min: number): string {
  if (min >= 480) return 'A long, slow night.';
  if (min >= 420) return 'A good night.';
  if (min >= 360) return 'Not quite a full night.';
  return 'A short night.';
}

export interface DawnCard {
  id: string;
  body: ReactNode;
}

/** The morning reveal: tap to go on, one card at a time. Skip is always there, and the last card returns to Today. */
export function DawnPage() {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const sessions = useSessions();
  const sets = useAllSets();
  const yesterdayKey = addDays(today, -1);
  const entries = useEntries(yesterdayKey);
  const [marked, setMarked] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    void ensureReveal(today).then(() => setMarked(true));
  }, [today]);

  const leave = () => go('/today');
  const ready = !!settings && !!days && !!sessions && !!sets && !!entries && marked;

  const cards = useMemo<DawnCard[]>(() => {
    if (!ready || !settings || !days || !sessions || !sets || !entries) return [];
    const day = days.find((d) => d.date === today);
    const out: DawnCard[] = [];
    const min = day?.sleep ? sleepMinutes(day.sleep.asleep, day.sleep.woke) : undefined;
    const feel = day?.sleep?.rested ? ` You feel ${['worn out', 'tired', 'all right', 'good', 'fresh'][day.sleep.rested - 1]}.` : '';
    out.push({
      id: 'night',
      body: (
        <>
          <p className="dawn-lab">Last night</p>
          <p className="dawn-big tn">{min === undefined ? 'Not logged' : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`}</p>
          <p className="dawn-note">{day?.sleep ? `${fmtClock(day.sleep.asleep)} to ${fmtClock(day.sleep.woke)}.${feel}` : 'It can go in later.'}</p>
        </>
      ),
    });
    const y = days.find((d) => d.date === yesterdayKey);
    const { totals, rings, targets } = dayRings(settings, yesterdayKey, y, entries);
    const goal = stepsGoal(targets, totals.eased);
    const walked = kmFromSteps(days.reduce((n, d) => n + (d.steps ?? 0), 0));
    out.push({
      id: 'yesterday',
      body: (
        <>
          <p className="dawn-lab">Yesterday</p>
          <p className="dawn-big tn">{y?.steps === undefined ? 'No steps' : <>{fmtInt(y.steps)} <small>steps</small></>}</p>
          <p className="dawn-note">{y?.steps !== undefined && y.steps >= goal ? `Past your ${fmtInt(goal)}.` : 'A day on the board.'}{entries.length ? ` ${fmtInt(totals.kcal)} kcal, ${Math.round(totals.protein)} g protein.` : ''} {rings.closed} of {rings.of} closed.</p>
          {y?.steps !== undefined && <p className="dawn-note">{fmt1(kmFromSteps(y.steps))} km of walk. You’re past {positionAt(walked).from.name}.</p>}
        </>
      ),
    });
    const calendarOn = (d: string) => themeDayOn(d, regionAt(walked), { birthday: settings.birthday });
    const theme = calendarOn(today);
    const up = nextUp(settings, sessions, sets, days);
    const session = up && settings.plan ? findSession(settings.plan, up.sessionId)?.name : undefined;
    out.push({
      id: 'ahead',
      body: (
        <>
          <p className="dawn-lab">The day ahead</p>
          <h2 className="dawn-big dawn-name">{theme ? theme.name : session ?? 'An open day'}</h2>
          <p className="dawn-note">{theme ? theme.why : session ? 'Next up on the plan.' : 'Nothing on the plan to get to.'}</p>
        </>
      ),
    });
    return out;
    // Only the first read counts: the cards don't shuffle if the day changes underneath them.
  }, [!!ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="dawn" aria-busy="true"><DawnSky /></div>;
  if (!cards.length) {
    leave();
    return null;
  }
  return <DawnView cards={cards} i={i} onNext={() => setI(i + 1)} onLeave={leave} />;
}

/** The sky behind the cards: hills and a sun that stands higher on each one. Decoration only. */
function DawnSky({ at = 0 }: { at?: number }) {
  return (
    <div className="dawn-sky" aria-hidden="true">
      <svg viewBox="0 0 390 420" preserveAspectRatio="xMidYMax slice">
        <defs>
          <radialGradient id="dawn-air"><stop offset="0" stopColor="#ffdca6" /><stop offset=".3" stopColor="#ffb866" stopOpacity=".62" /><stop offset=".6" stopColor="#ff9a4a" stopOpacity=".2" /><stop offset="1" stopColor="#ff9a4a" stopOpacity="0" /></radialGradient>
        </defs>
        <g className="dawn-sun" key={at}>
          <g transform={`translate(195 ${[296, 250, 206][Math.min(at, 2)]})`}>
            <circle r="230" fill="url(#dawn-air)" />
            <circle r="68" fill="#ffe2b0" />
          </g>
        </g>
        <path d="M0 318q80-46 170-14t220-28V420H0Z" fill="#17314a" />
        <path d="M0 356q110-40 210-6t180-18V420H0Z" fill="#0d1c2c" />
      </svg>
    </div>
  );
}

/**
 * The morning reveal (board 23 `o23-dawn`): a sunrise behind the cards, one card at a time. "Tap to go on" and "Skip"
 * are buttons (a tap anywhere on the sky goes on too); the last card has "To today" in their place.
 */
export function DawnView({ cards, i, onNext, onLeave }: { cards: DawnCard[]; i: number; onNext: () => void; onLeave: () => void }) {
  if (!cards.length) return null;
  const at = Math.min(i, cards.length - 1);
  const card = cards[at];
  const last = at >= cards.length - 1;
  return (
    <div className="dawn" role="dialog" aria-label="The morning reveal" onClick={() => !last && onNext()}>
      <DawnSky at={at} />
      <div className="dawn-card" key={card.id} aria-live="polite">
        <div className="dawn-panel">{card.body}</div>
      </div>
      <div className="dawn-foot">
        <span className="dawn-pips" aria-hidden="true">
          {cards.map((c, k) => <i key={c.id} className={k === at ? 'on' : ''} />)}
        </span>
        <span className="sr-only">Card {at + 1} of {cards.length}</span>
        {last ? (
          <button type="button" className="dawn-next dawn-done" onClick={onLeave}>
            To today
          </button>
        ) : (
          <div className="dawn-acts">
            <button type="button" className="dawn-next" onClick={(e) => { e.stopPropagation(); onNext(); }}>Tap to go on</button>
            <button type="button" className="dawn-skip" onClick={(e) => { e.stopPropagation(); onLeave(); }}>Skip</button>
          </div>
        )}
      </div>
    </div>
  );
}
