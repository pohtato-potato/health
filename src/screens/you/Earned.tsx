/** Earned, achievements and character, on one page. */
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { patchSettings } from '../../db/actions';
import { db } from '../../db/db';
import { useAllSets, useSightings, useToday } from '../../db/hooks';
import { buildStats } from '../../domain/achStats';
import { ACH_SETS, ACTIVE_ACHIEVEMENTS, ACHIEVEMENTS, CATEGORIES, fmtProgress, setProgress, text, type AchDef } from '../../domain/achievements';
import { firsts, milestones, odometers, shelves } from '../../domain/earned';
import { fmtDayMonth } from '../../domain/format';
import { CONFETTI, hasReward, rewardAch, TITLES } from '../../domain/rewards';
import { availableThemes } from '../../domain/themes';
import { TITLE_DEFS, wornTitle } from '../../domain/titles';
import { pickedTrophies, trophyCandidates } from '../../domain/trophies';
import { prefOn, type Settings } from '../../domain/types';
import { Field, HUE } from '../../look/Page';
import { go, useRoute } from '../../router';
import { useAchInput } from '../../state/Achievements';
import { ThemeSheet } from '../../ui/Theme';
import { useToast } from '../../ui/Toasts';
import { useLevel, useTitleStats } from '../Character';
import { RewardRows, ThemeSwatches, Wardrobe, type RewardRow, type WardrobeRow } from '../earned/CharacterParts';
import { Shelves } from '../earned/Shelves';
import { TrophyShelf } from '../earned/TrophyShelf';
import { wear } from '../earned/TitlesWall';
import { Figures, INK, Ln, Loading, tint, YouPage } from './kit';
import { Medal } from './Medal';

/** A group shows this many badges before "show all". */
const FIRST = 6;

const lockedLine = (r: string) => {
  const a = rewardAch(r);
  return a ? (a.cat === 'secret' ? 'Unlocked by a secret achievement' : `Unlock: ${a.name}`) : '';
};

function rewardRows(settings: Settings, unlocked: Set<string>): RewardRow[] {
  const row = (id: string, name: string, reward: string, c: string, line: string, on: boolean, set: (v: boolean) => void): RewardRow => {
    const open = hasReward(unlocked, reward);
    return { id, name, c, open, on, line: open ? line : lockedLine(reward), onToggle: set };
  };
  return [
    row('goldRings', 'Gold rings', 'Gold rings', '#ffc94d', 'Closed rings on Today turn gold', prefOn(settings.prefs, 'goldRings'), (v) => void patchSettings((s) => ({ prefs: { ...s.prefs, goldRings: v } }))),
    row('gym', 'Gym mode', 'Gym mode', '#b9a0ff', 'Loads from a full dumbbell rack, not your plates', !!settings.equipment.gym, (v) => void patchSettings((s) => ({ equipment: { ...s.equipment, gym: v } }))),
    row('goldRoute', 'Gold route', 'A gold route on your map', '#ff9a5c', 'Your walked route is drawn in gold', prefOn(settings.prefs, 'goldRoute'), (v) => void patchSettings((s) => ({ prefs: { ...s.prefs, goldRoute: v } }))),
  ];
}

export function EarnedPage() {
  const lv = useLevel();
  const stats = useTitleStats(lv);
  const today = useToday();
  const sets = useAllSets();
  const sightings = useSightings();
  const moments = useLiveQuery(() => db.moments.toArray(), []);
  const achieved = useLiveQuery(() => db.achievements.toArray(), []);
  const achInput = useAchInput(today);
  const ach = useMemo(() => (achInput ? buildStats(achInput) : undefined), [achInput]);
  const toast = useToast();
  const { params } = useRoute();
  const [group, setGroup] = useState<string | undefined>(() => (params.get('f') === 'secret' ? 'secret' : undefined));
  const [open, setOpen] = useState<string>();
  const [still, setStill] = useState(false);
  const [titles, setTitles] = useState(false);
  const [soFar, setSoFar] = useState(() => params.get('v') === 'story');
  const [themes, setThemes] = useState(false);
  if (!lv || !stats || !sets || !sightings || !moments || !achieved || !ach) return <Loading />;

  const { settings, days, entries, sessions, unlocked, level } = lv;
  const got = (a: AchDef) => ach.unlocked.get(a.id);
  const have = ACTIVE_ACHIEVEMENTS.filter(got).sort((a, b) => got(b)!.at - got(a)!.at);
  const newest = have[0];
  const progressOf = (a: AchDef) => (!got(a) && a.progress && !a.soon ? a.progress(ach) : undefined);
  const share = (a: AchDef) => { const p = progressOf(a); return p && p[1] > 0 ? Math.min(p[0] / p[1], 0.99) : 0; };
  const near = ACTIVE_ACHIEVEMENTS.filter((a) => a.cat !== 'secret' && share(a) >= 0.25).sort((a, b) => share(b) - share(a)).slice(0, 4);
  // Secret hints unlock as you go: one per five achievements, the Konami code's first.
  const secrets = ACTIVE_ACHIEVEMENTS.filter((a) => a.cat === 'secret');
  const hintsOpen = Math.floor(have.length / 5);
  const hinted = new Set(secrets.filter((a) => !got(a)).sort((x, y) => Number(y.name === 'Konami code') - Number(x.name === 'Konami code')).slice(0, hintsOpen).map((a) => a.id));
  const about = (a: AchDef) => {
    const u = got(a);
    if (a.cat === 'secret' && !u) return hinted.has(a.id) ? `Hint: ${a.hint}` : `A hint opens at ${(hintsOpen + 1) * 5} achievements.`;
    const p = progressOf(a);
    return `${text(a.desc, ach)}${u && !u.quiet ? ` ${fmtDayMonth(u.date)}.` : ''}${p && p[0] > 0 ? ` ${fmtProgress(p)}.` : ''}${!u && a.soon ? ' Arrives with a later update.' : ''}${u && a.reward ? ` Unlocked: ${a.reward}.` : ''}`;
  };
  const nameOf = (a: AchDef) => (a.cat === 'secret' && !got(a) ? '???' : a.name);
  const badge = (a: AchDef) => (
    <button key={a.id} type="button" className={`yo-badge${got(a) ? '' : ' no'}`} aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? undefined : a.id)}>
      <Medal def={a} got={!!got(a)} />
      <span>{nameOf(a)}</span>
    </button>
  );
  const groups = CATEGORIES.map((c) => ({ ...c, all: ACTIVE_ACHIEVEMENTS.filter((a) => a.cat === c.id) })).filter((g) => g.all.length);

  const allTitles: WardrobeRow[] = [
    ...TITLE_DEFS.map((t) => ({ id: t.id, name: t.name, how: t.how, has: t.rule(stats) })),
    ...TITLES.map((t) => ({ id: t.id, name: t.name, how: t.how, has: t.unlocked(unlocked, level) })),
  ];
  const worn = wornTitle(settings, unlocked, level);
  const seen = settings.titlesSeen ?? [];
  const offer = TITLE_DEFS.find((t) => t.rule(stats) && !seen.includes(t.id));
  const confetti = settings.confetti ?? 'classic';
  const trophies = trophyCandidates({ today, settings, days, entries, sets, sightings });
  const names = new Map(ACHIEVEMENTS.map((a) => [a.id, a.name]));

  return (
    <YouPage title="Earned" sub="Badges from what you have done">
      <div className="lk-pad" style={{ textAlign: 'center' }}>
        <h1>You have earned {have.length} of {ACTIVE_ACHIEVEMENTS.length} badges</h1>
        {newest ? (
          <>
            <Medal def={newest} size={176} />
            <p className="yo-p yo-soft">Newest badge</p>
            <h2>{newest.name}</h2>
            <p className="yo-p">{about(newest)}</p>
          </>
        ) : <p className="yo-p">The first one comes from your first logged days.</p>}
      </div>

      {near.length > 0 && (
        <Field name="Nearly yours" hue="#8fe6f2">
          {near.map((a) => (
            <div key={a.id} className="yo-near">
              <h3>{a.name}</h3>
              <p>{text(a.desc, ach)}</p>
              <div className="yo-bar" role="img" aria-label={fmtProgress(progressOf(a)!)}><i style={{ width: `${share(a) * 100}%` }} /></div>
              <p className="yo-howfar"><b>{fmtProgress(progressOf(a)!)}</b><span>{(Math.round((progressOf(a)![1] - progressOf(a)![0]) * 10) / 10).toLocaleString('en-IN')} to go</span></p>
            </div>
          ))}
        </Field>
      )}

      <Field name={`All ${have.length}`} hue={INK.gold}>
        <p className="yo-p yo-soft">Tap a badge to see what it was for.</p>
        {groups.map((g) => {
          const mine = g.all.filter(got);
          const list = still ? [...mine, ...g.all.filter((a) => !got(a)).sort((a, b) => share(b) - share(a))] : mine;
          if (!list.length) return null;
          const shown = group === g.id ? list : list.slice(0, FIRST);
          const picked = shown.find((a) => a.id === open);
          return (
            <section key={g.id} className="yo-group">
              <h3>{g.name} <span className="yo-soft">{mine.length} of {g.all.length}</span></h3>
              <div className="yo-badges">{shown.map(badge)}</div>
              {picked && <p className="yo-p" role="status"><b>{nameOf(picked)}.</b> {about(picked)}</p>}
              {list.length > FIRST && <button type="button" className="lk-btn wide" aria-expanded={group === g.id} onClick={() => setGroup(group === g.id ? undefined : g.id)}>{group === g.id ? 'Show fewer' : `Show all ${list.length}`}</button>}
            </section>
          );
        })}
        <button type="button" className="lk-btn wide" aria-expanded={still} onClick={() => setStill(!still)}>{still ? 'Hide' : 'Show'} still to earn</button>
        <h3 className="yo-p">Sets</h3>
        {ACH_SETS.map((set) => {
          const p = setProgress(set, new Set(have.map((a) => a.id)));
          return <Ln key={set.id} name={set.name} sub={p.complete ? `Finished: ${set.unlocks} is yours.` : `Finish it for ${set.unlocks}.`} value={`${p.done} of ${p.total}`} />;
        })}
      </Field>

      <Field name="Your title" hue={HUE.night}>
        {offer && (
          <div className="yo-near">
            <p className="yo-soft">A new title</p>
            <h3>{offer.name}</h3>
            <p>{offer.how}</p>
            <div className="lk-acts">
              <button type="button" className="lk-btn main" onClick={() => wear(settings, offer.id, offer.name, toast)}>Wear it</button>
              <button type="button" className="lk-btn" onClick={() => void patchSettings({ titlesSeen: [...seen, offer.id] })}>Not now</button>
            </div>
          </div>
        )}
        <b className="yo-title">{worn ?? 'None yet'}</b>
        <p className="yo-p">Level {level}. The title you pick shows under your name.</p>
        <button type="button" className="lk-btn wide" aria-expanded={titles} onClick={() => setTitles(!titles)}>Change title</button>
        {titles && <Wardrobe rows={allTitles} worn={settings.title} onWear={(r) => wear(settings, r.id, r.name, toast)} />}
      </Field>

      <Field name="Your numbers" hue={HUE.prog}>
        <TrophyShelf all={trophies} picks={settings.trophyPicks} shown={pickedTrophies(trophies, settings.trophyPicks, 6)} />
        <button type="button" className="lk-btn wide" onClick={() => go('/records')}>Personal records</button>
        <button type="button" className="lk-btn wide" aria-expanded={soFar} onClick={() => setSoFar(!soFar)}>So far: shelves and firsts</button>
        {soFar && (
          <>
            <Figures items={odometers({ days, sessions, sets }).map((o) => ({ v: String(o.value), label: o.label, c: INK.gold }))} />
            <Shelves shelves={shelves({ moments, achievements: achieved.flatMap((a) => (a.date ? [{ id: a.id, date: a.date, name: typeof names.get(a.id) === 'string' ? (names.get(a.id) as string) : undefined }] : [])), sets })} />
            {([['Firsts', firsts({ days, sessions, sets, sightings })], ['Milestones', milestones({ days, sessions })]] as const).map(([title, rows]) => rows.length > 0 && (
              <div key={title}>
                <h3 className="yo-p">{title}</h3>
                {rows.map((r) => <Ln key={r.id} name={r.text} sub={fmtDayMonth(r.date)} onClick={() => go('/day', { d: r.date })} />)}
              </div>
            ))}
          </>
        )}
      </Field>

      <Field name="Rewards and theme" hue={HUE.list}>
        <p className="yo-p">Confetti</p>
        <div className="yo-chips" role="group" aria-label="Confetti">
          {CONFETTI.map((c) => {
            const can = !c.reward || hasReward(unlocked, c.reward);
            return <button key={c.id} type="button" className="lk-btn" disabled={!can} aria-pressed={confetti === c.id} title={can ? undefined : lockedLine(c.reward!)} onClick={() => void patchSettings({ confetti: c.id })}>{confetti === c.id ? '✓ ' : ''}{c.name}</button>;
          })}
        </div>
        <RewardRows rows={rewardRows(settings, unlocked)} />
        <p className="yo-p" style={tint(INK.gold)}>Theme</p>
        <ThemeSwatches themes={availableThemes(unlocked).map((t) => ({ id: t.id, name: t.name, colours: t.swatch }))} picked={settings.theme ?? 'dusk'} onPick={(id) => void patchSettings({ theme: id as Settings['theme'] })} />
        <button type="button" className="lk-btn wide" onClick={() => setThemes(true)}>Every theme, and how to earn them</button>
      </Field>
      {themes && <ThemeSheet settings={settings} unlocked={unlocked} today={today} onClose={() => setThemes(false)} />}
    </YouPage>
  );
}
