/**
 * The You tab (design board 5): how far you have come, then and now, and Earned. Everything else is one tap away.
 * Figures live in domain/youStats; this file only says them.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../db/db';
import { reviewBridgeMeals } from '../db/bridgeApply';
import { ACTIVE_ACHIEVEMENTS } from '../domain/achievements';
import { dataCheckup } from '../domain/checkup';
import { dueItems } from '../domain/dueLines';
import { fmtDayMonth, fmtInt, fmtTime } from '../domain/format';
import { doseSchedule, nextDose } from '../domain/medicines';
import { momentumOn } from '../domain/momentum';
import { spokenLine } from '../domain/voice';
import { returnedAfterGap } from '../domain/slowDay';
import { wornTitle } from '../domain/titles';
import { eras, roman, totals } from '../domain/youStats';
import { Field, HUE, LookPage, PageTop } from '../look/Page';
import { go } from '../router';
import { BridgeSyncSheet } from '../sheets/BridgeSyncSheet';
import { useLevel } from './Character';
import { useBadges, useYou } from './you/data';
import { DueLines, readStorySeen } from './you/DueLines';
import { Hero } from './you/Hero';
import { Figures, Ln, tint, YOU_AIM } from './you/kit';
import { Medal } from './you/Medal';
import { MORE } from './you/more';
import { ThenAndNow } from './you/ThenAndNow';

export function You() {
  const you = useYou();
  const badges = useBadges();
  const lv = useLevel();
  const checkins = useLiveQuery(() => db.checkins.toArray(), []);
  const bevel = useLiveQuery(reviewBridgeMeals, []);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const score = useMemo(() => you && momentumOn(you.today, you), [you]);
  if (!you || !checkins || !badges) return <LookPage aim={YOU_AIM} className="yo">{null}</LookPage>;

  const { today, settings, days, entries, sessions } = you;
  const title = lv ? wornTitle(settings, lv.unlocked, lv.level) : undefined;
  const lastCheckIn = checkins.map((c) => c.date).sort().pop();
  const checkupCount = dataCheckup({ today, settings, days, entries, sessions }).length;
  const due = dueItems({ today, settings, days, lastCheckIn, storySeenWeek: readStorySeen(), checkupCount, bridgeMeals: bevel?.length ?? 0 });
  const nothing = !days.length && !entries.length && !sessions.length && !you.measurements.length;
  const newest = badges[0];
  const t = totals(you);
  const era = eras(settings, you.start, today).at(-1);
  const meds = settings.checklist.filter((i) => i.med), day = days.find((d) => d.date === today);
  const dose = nextDose(Date.now(), doseSchedule(meds, today, settings, day), day?.ticks, day?.missed);
  /** What each row can say about today; the rest keep their plain line. */
  const now: Record<string, string | undefined> = {
    '/momentum': score === undefined ? undefined : `${score} of 100${era ? `. Era ${roman(era.n)}, ${era.name}` : ''}`,
    '/checkin': due.some((d) => d.id === 'checkin') ? 'Due now: tape and photos' : lastCheckIn && `Last on ${fmtDayMonth(lastCheckIn)}`,
    '/medicines': dose && `${dose.name} at ${fmtTime(dose.at)}`,
  };

  return (
    <LookPage aim={YOU_AIM} className="yo">
      <PageTop title="You" sub={title} end={<button type="button" className="lk-btn" onClick={() => go('/settings')}>Settings</button>} />
      {returnedAfterGap(days, today) && <p className="lk-pad">{spokenLine(settings, today, 'returned', today)}</p>}
      {due.length > 0 && <div className="lk-pad"><DueLines items={due} today={today} onBridge={() => setBridgeOpen(true)} /></div>}

      {nothing ? (
        <div className="yo-empty">
          <h2>This is day one</h2>
          <p>Log steps, sleep or a meal today. Comparisons and stars appear here from tomorrow.</p>
          <button type="button" className="lk-btn main wide" style={tint('#a9d7ff')} onClick={() => go('/today')}>Open Today</button>
        </div>
      ) : (
        <>
          <Hero you={you} />
          <div className="lk-pad">
            <Figures items={[
              { v: fmtInt(t.days), label: t.days === 1 ? 'day so far' : 'days so far', c: '#ffdc93' },
              { v: t.steps === undefined ? undefined : fmtInt(t.steps), label: 'steps', c: '#a4f3cd' },
              { v: fmtInt(t.workouts), label: t.workouts === 1 ? 'workout' : 'workouts', c: '#82efc2' },
              { v: fmtInt(t.sets), label: t.sets === 1 ? 'set' : 'sets', c: '#82efc2' },
            ]} />
          </div>
          <ThenAndNow you={you} />
        </>
      )}

      <Field name="Earned" hue="#ffd97a" end={<button type="button" className="lk-btn" onClick={() => go('/earned')}>Open</button>}>
        <button type="button" className="yo-earn" onClick={() => go('/earned')}>
          <Medal size={92} def={newest?.def} />
          <span>
            {newest ? <><small>Newest badge, {fmtDayMonth(newest.date)}</small><b>{newest.def.name}</b></> : <b>No badges yet</b>}
            <small>{newest ? `${fmtInt(badges.length)} of ${ACTIVE_ACHIEVEMENTS.length} earned` : 'Your first logs earn the first ones.'}</small>
          </span>
        </button>
      </Field>

      <Field name="More about you" hue={HUE.tool}>
        {MORE.map((m) => <Ln key={m.path} name={m.name} sub={now[m.path] ?? m.sub} onClick={() => go(m.path)} />)}
      </Field>
      {bridgeOpen && <BridgeSyncSheet onClose={() => setBridgeOpen(false)} />}
    </LookPage>
  );
}
