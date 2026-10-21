import { useEffect, useRef, useState } from 'react';
import { go, useRoute } from '../../router';
import { Aurora } from '../../ui/live/Aurora';
import { MiniRing, Rings } from '../../ui/Rings';
import { ThemedRings } from '../../ui/rings/ThemedRings';
import { Scene } from '../../walk/art/scene';
import { regionAt } from '../../domain/regions';
import {
  CLOCK, Flip, GLANCE, HoldChip, MEAL, MEALS, MOMENTS, PART, Reveal, Sky, TIMES, USUAL, VOICE, WALK_KM, WalkFull, rings, totalsFor, walkAt,
  type Moment, type Time,
} from './TodayLiving';
import '../../styles/today-home.css';

/**
 * Design prototype, round 2 (sample numbers; nothing is read or saved): Today as a varied page in the Train world.
 * Glance + log, the pull-up drawer, numbers-only rings, one bright moment card, Next up as a strip.
 * Each area has an A/B variant (URL params top, rings, next, log, handle) for the mockup board.
 */

type AB = 'a' | 'b';
type Open = 'none' | 'detail' | 'walk' | 'reveal';

export function HomeProto() {
  const { params } = useRoute();
  const ab = (k: string): AB => (params.get(k) === 'b' ? 'b' : 'a');
  const pick = <T extends string>(k: string, all: readonly T[], d: T): T => {
    const v = params.get(k) as T | null;
    return v && all.includes(v) ? v : d;
  };
  const [time, setTime] = useState<Time>(pick('time', TIMES.map((t) => t[0]), 'evening'));
  const [moment, setMoment] = useState<Moment>(pick('moment', MOMENTS.map((m) => m[0]), 'none'));
  const [v, setV] = useState({ top: ab('top'), rings: ab('rings'), next: ab('next'), log: ab('log'), handle: ab('handle') });
  const [banner, setBanner] = useState(params.get('banner') ?? 'auto');
  const [open, setOpen] = useState<Open>(pick('open', ['none', 'detail', 'walk', 'reveal'] as const, 'none'));
  const [toast, setToast] = useState<string | null>(null);
  const dev = params.get('dev') !== '0';
  const scroller = useRef<HTMLDivElement>(null);
  const scrollTo = params.get('scroll');
  useEffect(() => {
    if (scrollTo && scroller.current) scroller.current.scrollTop = scrollTo === 'end' ? scroller.current.scrollHeight : Number(scrollTo);
  }, [scrollTo]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const sick = moment === 'sick';
  const t = totalsFor(time, moment);
  const rs = rings(t, sick);
  const closedN = rs.filter((r) => r.closed).length;
  const perfect = closedN === 3;
  const record = moment === 'record';
  const bannerNow = banner === 'auto' ? (time === 'afternoon' || time === 'evening' ? 'morning' : 'none') : banner;

  const set = (k: keyof typeof v, x: AB) => setV({ ...v, [k]: x });
  return (
    <div className={`lv td th tm-${time} mo-${moment}${perfect ? ' is-perfect' : ''}`}>
      <Aurora />
      <Sky time={time} moment={moment} />
      {dev && (
        <div className="lc-dev td-dev th-dev" aria-label="Prototype controls">
          <div className="lc-dev-row">
            {TIMES.map(([id, label]) => (
              <button key={id} type="button" className={time === id ? 'on' : ''} onClick={() => setTime(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="lc-dev-row">
            {MOMENTS.map(([id, label]) => (
              <button key={id} type="button" className={moment === id ? 'on' : ''} onClick={() => { setMoment(id); setOpen(id === 'arrival' ? 'walk' : 'none'); }}>
                {label}
              </button>
            ))}
          </div>
          <div className="lc-dev-row">
            {(['top', 'rings', 'next', 'log', 'handle'] as const).map((k) => (
              <span key={k} className="th-ab">
                {k}
                {(['a', 'b'] as const).map((x) => (
                  <button key={x} type="button" className={v[k] === x ? 'on' : ''} onClick={() => set(k, x)}>
                    {x.toUpperCase()}
                  </button>
                ))}
              </span>
            ))}
            {['auto', 'none', 'morning', 'backup', 'occasion'].map((b) => (
              <button key={b} type="button" className={banner === b ? 'on' : ''} onClick={() => setBanner(b)}>
                {b === 'auto' ? 'Banner: auto' : b}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="th-scroll" ref={scroller}>
        <Top variant={v.top} time={time} sick={sick} onOpen={() => setOpen('walk')} />
        <BannerSlot kind={bannerNow} onToast={setToast} onLog={() => setOpen('reveal')} />
        <Lede time={time} moment={moment} closedN={closedN} />
        <RingsHero variant={v.rings} rs={rs} theme={moment === 'theme'} perfect={perfect} closedN={closedN} time={time} onToast={setToast} />
        <MomentCard time={time} moment={moment} perfect={perfect} onReveal={() => setOpen('reveal')} onToast={setToast} />
        {record ? <RecordStrip /> : <NextStrip variant={v.next} time={time} sick={sick} />}
        <LogSection variant={v.log} time={time} onToast={setToast} />
        {v.handle === 'b' && (
          <button type="button" className="th-detail-row" onClick={() => setOpen('detail')}>
            <b>Today in detail</b>
            <span>Readiness, protein, the voice line, Close the day</span>
          </button>
        )}
      </div>

      {v.handle === 'a' && <Handle time={time} perfect={perfect} onOpen={() => setOpen('detail')} />}
      {open === 'detail' && <Drawer time={time} moment={moment} onClose={() => setOpen('none')} onToast={setToast} />}
      {open === 'walk' && <WalkFull arrival={moment === 'arrival'} time={time} sick={sick} onClose={() => setOpen('none')} />}
      {open === 'reveal' && <Reveal onClose={() => setOpen('none')} />}
      {toast && (
        <div className="th-toast" role="status">
          <span className="grow">{toast}</span>
          <button type="button" onClick={() => setToast(null)}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- top: the walk scene in the page's own sky ---------- */

function Top({ variant, time, sick, onOpen }: { variant: AB; time: Time; sick: boolean; onOpen: () => void }) {
  const w = walkAt(WALK_KM);
  const line = `Wed 21 Oct · Home${sick ? ' · sick' : ''}`;
  return (
    <button type="button" className={`th-top th-top-${variant}`} onClick={onOpen} aria-label={`${line}. Near ${w.pos.from.name}, ${w.toNext} km to ${w.label}. Open the walk, place and status`}>
      <Scene city={w.ahead.name} region={regionAt(WALK_KM)} part={PART[time]} people className="th-scene" />
      <span className="th-cap">
        <span className="th-date">{line}</span>
        <span className="th-near">Near {w.pos.from.name}</span>
        <span className="th-dist">
          Day 31 · <b className="tn">{w.toNext}</b> km to {w.label}
        </span>
      </span>
    </button>
  );
}

/* ---------- banners: one at a time, always in this spot ---------- */

function BannerSlot({ kind, onToast, onLog }: { kind: string; onToast: (s: string) => void; onLog: () => void }) {
  if (kind === 'none') return null;
  const b = {
    morning: { title: 'Morning log still open', sub: 'Weight and sleep, then the night’s visitors', act: 'Log', run: onLog },
    backup: { title: 'Back up this week', sub: 'Last backup 9 days ago', act: 'Back up', run: () => onToast('Backup saved to Downloads') },
    occasion: { title: 'Diwali in 18 days', sub: 'Occasion mode holds the rings steady for the week', act: 'Set up', run: () => onToast('Opens occasion mode') },
  }[kind];
  if (!b) return null;
  return (
    <div className={`th-banner th-banner-${kind}`} role="status">
      <span className="th-banner-text">
        <b>{b.title}</b>
        <span>{b.sub}</span>
      </span>
      <button type="button" className="th-banner-act" onClick={b.run}>
        {b.act}
      </button>
    </div>
  );
}

/* ---------- the lede: the day's headline on the sky; the voice only at moments ---------- */

function Lede({ time, moment, closedN }: { time: Time; moment: Moment; closedN: number }) {
  const voice = VOICE[moment];
  const text = moment === 'sick' ? 'Marked sick. Steps eased to 4,000, and Session C waits.' : voice ?? (time === 'closed' ? `Day closed with ${closedN} of 3 rings. Session D on Saturday.` : GLANCE[time]);
  return (
    <div className="th-lede-wrap">
      <p className={`th-lede${voice ? ' is-voice' : ''}${moment === 'perfect' || moment === 'record' ? ' gold' : ''}`}>
        {text} <span className="th-clock tn">{CLOCK[time]}</span>
      </p>
      {moment === 'theme' && (
        <p className="th-touch">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M8 1 L9.4 6.6 L15 8 L9.4 9.4 L8 15 L6.6 9.4 L1 8 L6.6 6.6 Z" fill="currentColor" />
          </svg>
          Dust from Halley’s comet, burning up overhead. The rings wear stars today.
        </p>
      )}
    </div>
  );
}

/* ---------- rings: the numbers, nothing else at rest ---------- */

function RingsHero({ variant, rs, theme, perfect, closedN, time, onToast }: { variant: AB; rs: ReturnType<typeof rings>; theme: boolean; perfect: boolean; closedN: number; time: Time; onToast: (s: string) => void }) {
  const [shown, setShown] = useState<string | null>(null);
  const progress: [number, number, number] = [rs[0].p, rs[1].p, rs[2].p];
  const num = (r: (typeof rs)[number]) => (r.key === 'protein' ? String(r.value).replace(/ g$/, '') : r.value);
  const unit = (r: (typeof rs)[number]) => (r.key === 'protein' ? 'g' : r.unit);
  const more = shown && rs.find((r) => r.key === shown);
  const detail = more && (
    <div className="th-ringmore">
      <span>{more.target}</span>
      {more.key === 'steps' ? (
        <span className="th-stepin">
          <input type="number" inputMode="numeric" aria-label="Steps today" defaultValue={rs[2].value.replace(/,/g, '')} />
          <button type="button" className="th-btn" onClick={() => setShown(null)}>
            Save
          </button>
        </span>
      ) : (
        <button type="button" className="th-btn" onClick={() => onToast('Opens Food')}>
          Log food
        </button>
      )}
      {more.key === 'steps' && (time === 'evening' || time === 'closed') && <span>Copy today’s total from Samsung Health.</span>}
    </div>
  );
  if (variant === 'b') {
    return (
      <section className="th-rings th-rings-b" aria-label={`Rings: ${closedN} of 3 closed`}>
        <div className="th-dials">
          {rs.map((r) => (
            <button key={r.key} type="button" className="th-dial" style={{ color: r.ink }} onClick={() => setShown(shown === r.key ? null : r.key)} aria-expanded={shown === r.key} aria-label={`${r.name} ${num(r)} ${unit(r)}${r.closed ? ', closed' : ''}. Show target`}>
              <MiniRing progress={Math.min(r.p, 1)} size={92} width={7} color={perfect && r.closed ? 'var(--gold)' : r.ink} label={r.name} />
              <b className="tn">
                <Flip value={num(r)} />
              </b>
              <span>{unit(r)}</span>
            </button>
          ))}
        </div>
        {detail}
      </section>
    );
  }
  return (
    <section className="th-rings th-rings-a" aria-label={`Rings: ${closedN} of 3 closed`}>
      <div className="th-rings-row">
        {theme ? (
          <ThemedRings style="stars" progress={progress} size={156} label={`Rings for the Orionids: ${closedN} of 3 closed`} center={`${closedN}/3`} />
        ) : (
          <Rings progress={progress} size={156} label={`Rings: ${closedN} of 3 closed`} center={`${closedN}/3`} gold={perfect} />
        )}
        <div className="th-nums">
          {rs.map((r) => (
            <button key={r.key} type="button" className="th-num" style={{ color: r.ink }} onClick={() => setShown(shown === r.key ? null : r.key)} aria-expanded={shown === r.key} aria-label={`${r.name} ${num(r)} ${unit(r)}${r.closed ? ', closed' : ''}. Show target`}>
              <b className="tn">
                <Flip value={num(r)} />
              </b>
              <span>{unit(r)}</span>
            </button>
          ))}
        </div>
      </div>
      {detail}
    </section>
  );
}

/* ---------- the moment card: the one bright card on the page ---------- */

function MomentCard({ time, moment, perfect, onReveal, onToast }: { time: Time; moment: Moment; perfect: boolean; onReveal: () => void; onToast: (s: string) => void }) {
  const card = (title: string, sub: string, actions: React.ReactNode, gold = false) => (
    <section className={`th-moment${gold ? ' gold' : ''}`}>
      <h2 className="th-moment-title">{title}</h2>
      <p className="th-moment-sub">{sub}</p>
      <div className="th-moment-acts">{actions}</div>
    </section>
  );
  if (moment === 'sick' && time !== 'closed') return card('Rest is the plan', 'Steps are eased to 4,000 and Session C waits. Water, food, sleep.', null);
  if (time === 'morning')
    return card('Last night is waiting', 'Log weight and sleep to see who visited.', <button type="button" className="th-primary" onClick={onReveal}>Log the morning</button>);
  if (time === 'afternoon')
    return card('3,880 steps to go', 'About 5 laps of the loop. A walk after lunch gets most of it.', <button type="button" className="th-secondary" onClick={() => onToast('Opens steps')}>Type steps</button>);
  if (time === 'evening') {
    if (perfect) return card('All three closed', 'Every ring, one day. Close it while it’s gold.', <button type="button" className="th-primary gold" onClick={() => go('/close')}>Close the day</button>, true);
    return card(
      'Ready to close the day?',
      '2 of 3 rings. Protein is 22 g short: Greek yogurt and two eggs would do it.',
      <>
        <button type="button" className="th-primary" onClick={() => go('/close')}>
          Close the day
        </button>
        <button type="button" className="th-secondary" onClick={() => onToast('Added Greek yogurt and 2 eggs · +24 g protein')}>
          Add both · 24 g
        </button>
      </>,
    );
  }
  return (
    <section className="th-moment th-postcard">
      <Scene city="Agra" region={regionAt(WALK_KM)} part="night" className="th-pc-scene" />
      <h2 className="th-moment-title">Today, kept</h2>
      <p className="th-moment-sub">2 of 3 rings near Mathura. The postcard went to Logbook’s shelf.</p>
    </section>
  );
}

/* ---------- training: Next up as a strip in the Train look ---------- */

function Week({ done }: { done: number }) {
  return (
    <span className="th-week" aria-label={`${done} of 4 sessions this week`}>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} className={i < done ? 'on' : i === done ? 'next' : ''} />
      ))}
      <span className="tn">{done} of 4</span>
    </span>
  );
}

function NextStrip({ variant, time, sick }: { variant: AB; time: Time; sick: boolean }) {
  const done = time === 'closed';
  const title = sick ? 'Session C waits' : done ? 'Session D · Saturday' : 'Session C tonight';
  const sub = sick ? 'Marked sick. The plan moves on when you’re better.' : done ? 'Rows, laterals and the farmer carry.' : 'Usually 92 min · 2 ready to go heavier';
  const ready = !sick && !done ? 'Ready, though sleep held it back a little' : null;
  return (
    <section className={`th-next th-next-${variant}`} aria-label="Training">
      <div className="th-next-main">
        <h2 className="th-next-title">{title}</h2>
        <p className="th-next-sub">{sub}</p>
        {ready && <p className="th-next-ready">{ready}</p>}
      </div>
      <div className="th-next-side">
        <Week done={done ? 3 : 2} />
        {time === 'evening' && !sick && (
          <button type="button" className="th-secondary" onClick={() => go('/proto/session')}>
            Start
          </button>
        )}
      </div>
    </section>
  );
}

function RecordStrip() {
  return (
    <section className="th-next th-next-a th-record" aria-label="Tonight's records">
      <div className="th-next-main">
        <h2 className="th-next-title goldtxt">2 records tonight</h2>
        <p className="th-next-sub">Romanian deadlift 10 kg × 19 · lean-away lateral 5 kg × 17</p>
        <p className="th-next-ready">Gold stays on Today until midnight.</p>
      </div>
      <div className="th-next-side">
        <button type="button" className="th-secondary gold" onClick={() => go('/proto/train', { state: 'after' })}>
          Finale
        </button>
      </div>
    </section>
  );
}

/* ---------- logging below the fold ---------- */

function LogSection({ variant, time, onToast }: { variant: AB; time: Time; onToast: (s: string) => void }) {
  const meal = MEAL[time];
  return (
    <section className="th-log" aria-label="Log">
      <h2 className="th-h">Your usual {meal}</h2>
      <div className="th-quick">
        {USUAL[meal].map(([name, amt]) => (
          <button key={name} type="button" className="th-food" onClick={() => onToast(`Added ${name}, ${amt} · your usual portion`)}>
            <b>{name}</b>
            <span>{amt}</span>
          </button>
        ))}
      </div>
      <label className="th-search">
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M13 13 L17.5 17.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input type="search" placeholder="Log anything: chai, waist, sleep" aria-label="Log anything" />
      </label>

      <h2 className="th-h">Meals today</h2>
      {variant === 'a' ? (
        <div className="th-meals">
          {MEALS.map((m) => {
            const on = m.on.includes(time);
            return (
              <button key={m.name} type="button" className={`th-meal${on ? '' : ' empty'}`} onClick={() => onToast(on ? `Opens ${m.name}` : `${m.name}: same as yesterday added`)}>
                <span className="th-meal-name">{m.name}</span>
                {on ? (
                  <>
                    <b className="tn">{m.kcal}</b>
                    <span>kcal</span>
                    <span className="tn">{m.protein} g protein</span>
                  </>
                ) : (
                  <>
                    <b>Empty</b>
                    <span>Same as yesterday</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="th-meallist">
          {MEALS.map((m) => {
            const on = m.on.includes(time);
            return (
              <button key={m.name} type="button" className={`th-mealrow${on ? '' : ' empty'}`} onClick={() => onToast(on ? `Opens ${m.name}` : `${m.name}: same as yesterday added`)}>
                <span className="th-meal-name">{m.name}</span>
                <span className="grow">{on ? `${m.kcal} kcal · ${m.protein} g protein` : 'Empty'}</span>
                <span className="th-same">{on ? 'Open' : 'Same as yesterday'}</span>
              </button>
            );
          })}
        </div>
      )}

      <h2 className="th-h">Checklist</h2>
      <p className="th-hint">Press and hold to tick.</p>
      <div className="th-chips">
        {[['Vitamin D', time !== 'morning'], ['Fish oil', time === 'evening' || time === 'closed'], ['Magnesium', time === 'closed']].map(([n, done]) => (
          <HoldChip key={n as string} name={n as string} done={done as boolean} />
        ))}
      </div>
    </section>
  );
}

/* ---------- the drawer: the behind-a-tap things ---------- */

function Handle({ time, perfect, onOpen }: { time: Time; perfect: boolean; onOpen: () => void }) {
  return (
    <button type="button" className="th-handle" onClick={onOpen} aria-label="Open today in detail">
      <i aria-hidden="true" />
      <span className="th-handle-row">
        <span>
          Ready <b className="tn">78</b>
        </span>
        <span>{perfect ? 'Protein closed' : time === 'closed' ? 'Protein 8 g short' : <>Protein <b className="tn">22</b> g to go</>}</span>
        <span>{time === 'closed' ? 'Day closed' : 'Close the day'}</span>
      </span>
    </button>
  );
}

function Drawer({ time, moment, onClose, onToast }: { time: Time; moment: Moment; onClose: () => void; onToast: (s: string) => void }) {
  return (
    <div className="th-scrim" onClick={onClose}>
      <div className="th-drawer" role="dialog" aria-label="Today in detail" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="th-grab" aria-label="Close" onClick={onClose}>
          <i aria-hidden="true" />
        </button>
        <p className="th-drawer-voice">{VOICE[moment] ?? 'Quiet day so far. The walk is three days from the Taj.'}</p>
        <div className="th-dgrid">
          <button type="button" className="th-dtile" onClick={() => onToast('Opens readiness')}>
            <b className="tn">78</b>
            <span>Ready</span>
            <small>Sleep held it back: 6 h 40 min.</small>
          </button>
          <button type="button" className="th-dtile" onClick={() => onToast('Added Greek yogurt and 2 eggs · +24 g protein')}>
            <b className="tn">{time === 'closed' ? '8' : '22'}</b>
            <span>g protein {time === 'closed' ? 'short' : 'to go'}</span>
            <small>Yogurt and two eggs · tap to add</small>
          </button>
        </div>
        <button type="button" className="th-primary" onClick={() => go('/close')}>
          {time === 'closed' ? 'Change the closed day' : 'Close the day'}
        </button>
      </div>
    </div>
  );
}
