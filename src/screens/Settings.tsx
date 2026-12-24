import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { fmtDayMonth, fmtDuration, fmtInt } from '../domain/format';
import { DEFAULT_MEAL_TIMES, MEAL_NAMES, MEALS, prefOn, type ChecklistItem, type Place, type PlaceKind, type Settings, type Targets } from '../domain/types';
import { homePlace } from '../domain/places';
import { bump, patchSettings, setTargets } from '../db/actions';
import { backupWords } from '../db/backup';
import { canUseFingerprint, registerFingerprint } from '../checkin/lock';
import { uid } from '../db/db';
import { useSettings, useToday } from '../db/hooks';
import { go, openSheet, useRoute } from '../router';
import { DecField, IntField, Seg, SwitchRow, TimeTile } from '../ui/controls';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { INK, Ln, Loading, YOU_AIM, YouPage } from './you/kit';
import { Field } from '../look/Page';
import '../look/forms';
import { targetsFor } from '../state/derived';
import { ThemeSheet, useUnlockedIds } from '../ui/Theme';
import { themeById } from '../domain/themes';
import { askConfirm } from '../ui/Confirm';
import { setupGaps } from '../domain/setupCheck';


type Editor = null | 'targets' | 'item' | 'homes' | 'you' | 'theme';

export function SettingsScreen() {
  const settings = useSettings();
  const today = useToday();
  const { params } = useRoute();
  const toast = useToast();
  const [editor, setEditor] = useState<Editor>(null);
  const [item, setItem] = useState<ChecklistItem | null>(null);
  const unlocked = useUnlockedIds();

  useEffect(() => {
    const at = params.get('at');
    if (at) {
      if (['data', 'backup', 'export', 'storage', 'backups'].includes(at)) return go('/data', undefined, { replace: true });
      const id = at === 'walk' ? 'walking' : at;
      requestAnimationFrame(() => document.getElementById(`s-${id}`)?.scrollIntoView({ block: 'start' }));
    }
  }, [params, settings === undefined]);

  const [q, setQ] = useState('');
  if (!settings) return <Loading />;
  const t = targetsFor(settings, today);
  const p = settings.prefs;
  const setPref = (k: keyof Settings['prefs'], v: boolean) => patchSettings((s) => ({ prefs: { ...s.prefs, [k]: v } }));

  const query = q.trim().toLowerCase();
  const found = (title: string, words: string, _hue?: string) => !query || `${title} ${words}`.toLowerCase().includes(query);
  const anyFound = Object.values(GROUPS).some(([title, words]) => found(title, words));
  const places = (settings.places?.length ? settings.places : settings.homes).map((h) => h.name).join(', ');

  const rings = [
    ['Calories', `${fmtInt(t.kcalMin)} to ${fmtInt(t.kcalMax)}`, INK.kcal, t.kcalMax / 3000],
    ['Protein', `${t.proteinG} g`, INK.protein, t.proteinG / 160],
    ['Steps', fmtInt(t.steps), INK.steps, t.steps / 16000],
    ['Sleep', fmtDuration(t.sleepMin), INK.sleep, t.sleepMin / 600],
  ] as const;

  return (
    <YouPage title="Settings" sub="What the app asks of you">
      <div className="lk-pad">
        <div className="yo-rings">
          {rings.map(([name, v, c, f]) => (
            <button key={name} type="button" onClick={() => setEditor('targets')} aria-label={`${name} target ${v}. Change targets`}>
              <svg viewBox="0 0 64 64" aria-hidden="true">
                <circle cx="32" cy="32" r="27" fill="none" stroke="#24384a" strokeWidth="7" />
                <circle cx="32" cy="32" r="27" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${Math.min(1, f) * 169.6} 170`} transform="rotate(-90 32 32)" />
              </svg>
              <b>{v}</b>
              <small>{name}</small>
            </button>
          ))}
        </div>
        <label className="yo-form yo-find">
          <span>Find a setting</span>
          <input type="search" placeholder="Search settings" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <SetupCard settings={settings} />
        {!anyFound && !found('Backups and data', backupWords(settings, today)) && <p className="yo-p">Nothing matches that word.</p>}
      </div>

      {found(...GROUPS.you) && (
        <Group id="you">
          <Ln name="Name" sub={settings.name || 'Not set'} onClick={() => setEditor('you')} />
          <Ln name="Height" sub={settings.heightCm ? `${settings.heightCm} cm` : 'Not set'} onClick={() => setEditor('you')} />
          <Ln name="Goal date" sub={settings.goalDate ? fmtDayMonth(settings.goalDate) + ` ${settings.goalDate.slice(0, 4)}` : 'Not set'} onClick={() => setEditor('you')} />
          <Ln name="Birthday" sub={settings.birthday ? fmtDayMonth(`2000-${settings.birthday}`) : 'Not set. For a theme on the day'} onClick={() => setEditor('you')} />
        </Group>
      )}

      {found(...GROUPS.targets) && (
        <Group id="targets">
          <Ln name="Calories" value={`${fmtInt(t.kcalMin)}–${fmtInt(t.kcalMax)}`} onClick={() => setEditor('targets')} />
          <Ln name="Protein" value={`${t.proteinG} g`} onClick={() => setEditor('targets')} />
          <Ln name="Steps" value={fmtInt(t.steps)} onClick={() => setEditor('targets')} />
          <Ln name="Sleep" sub="or more" value={fmtDuration(t.sleepMin)} onClick={() => setEditor('targets')} />
          <Ln name="Training" sub="sessions a week" value={t.sessionsPerWeek} onClick={() => setEditor('targets')} />
          <SwitchRow
            title="Free-meal save-up"
            sub="Landing under your calorie ceiling banks the difference for the week's free meal. Days under the floor never count."
            checked={prefOn(p, 'freeMealSaveUp')}
            onChange={(v) => setPref('freeMealSaveUp', v)}
          />
          <SwitchRow title="Suggest target changes" sub="Only ever more food or more steps, and only when you tap to accept" checked={prefOn(p, 'suggestTargets')} onChange={(v) => setPref('suggestTargets', v)} />
        </Group>
      )}

      {found(...GROUPS.walking) && (
        <Group id="walking">
        <div className="li" style={{ minHeight: 64 }}>
          <span className="s">
            <span>Your loop at home</span>
            <small>Steps for one lap, used for laps stats</small>
          </span>
          <div style={{ width: 92 }}>
            <IntField value={settings.loopSteps} onChange={(v) => patchSettings({ loopSteps: v })} placeholder="steps" className="field sm" />
          </div>
        </div>
        <div className="li" style={{ minHeight: 64 }}>
          <span className="s">
            <span>Your stride</span>
            <small>Metres per step, used for every distance on the walk. Changing it moves the whole walk at once. Leave empty for 0.74</small>
          </span>
          <div style={{ width: 92 }}>
            <DecField value={settings.strideM} onChange={(v) => patchSettings({ strideM: v === undefined || (v >= 0.3 && v <= 1.5) ? v : settings.strideM })} placeholder="0.74" label="Stride in metres" className="field sm" />
          </div>
        </div>
          <SwitchRow title="Confirm yesterday's steps each morning" sub="Samsung Health has the final count by then" checked={p.confirmSteps} onChange={(v) => setPref('confirmSteps', v)} />
          <Ln name="Places" sub={places ? `${places}. Each brings its meal times, step goal and the foods shown first` : 'Not set'} onClick={() => setEditor('homes')} />
        </Group>
      )}

      {found(...GROUPS.checklist) && (
        <Group id="checklist">
          <Ln name="Medicines" sub="Courses, stock, appointments and rewards" onClick={() => go('/medicines')} />
        {settings.checklist.map((i) => (
          <div key={i.id} className="li">
            <button type="button" className="s grow" style={{ textAlign: 'left' }} onClick={() => (setItem(i), setEditor('item'))}>
              <span>{i.name}</span>
              <small>{i.slots.join(' and ') || 'Daily'}</small>
            </button>
            <input
              type="checkbox"
              className="sw"
              aria-label={`${i.name} on the checklist`}
              checked={i.active}
              onChange={(e) => patchSettings((s) => ({ checklist: s.checklist.map((x) => (x.id === i.id ? { ...x, active: e.target.checked } : x)) }))}
            />
          </div>
        ))}
        <button type="button" className="li q" onClick={() => (setItem(null), setEditor('item'))}>
          + Add an item
        </button>
        <div className="li" style={{ minHeight: 44 }}>
          <small className="t12 d">No streaks or confetti here. It's a plain record you can show your doctor.</small>
        </div>
        </Group>
      )}

      {found(...GROUPS['food-categories']) && (
        <Group id="food-categories">
        {(settings.foodCategories ?? []).map((c) => (
          <div key={c.id} className="li">
            <input
              className="field inline-name"
              defaultValue={c.name}
              aria-label="Category name"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (!v) e.target.value = c.name;
                else if (v !== c.name) void patchSettings((st) => ({ foodCategories: (st.foodCategories ?? []).map((x) => (x.id === c.id ? { ...x, name: v } : x)) }));
              }}
            />
            <small className="t12 q">{c.foodIds.length} foods</small>
            <button
              type="button"
              className="chip sm"
              onClick={async () => {
                if (await askConfirm({ title: `Remove the category “${c.name}”?`, body: 'The foods stay; only the tab goes.', yes: 'Remove' })) void patchSettings((st) => ({ foodCategories: (st.foodCategories ?? []).filter((x) => x.id !== c.id) }));
              }}
            >
              Remove
            </button>
          </div>
        ))}
        <div className="li" style={{ minHeight: 44 }}>
          <small className="t12 d">Add a food to a category from the food's own page. Categories show as tabs when adding food.</small>
        </div>
        </Group>
      )}

      {found(...GROUPS.moments) && (
        <Group id="moments">
          <SwitchRow title="The Gremlin" sub="Its lines around the app. Off, the app just gives you the facts." checked={prefOn(p, 'gremlin')} onChange={(v) => { setPref('gremlin', v); void bump('voices', { value: v ? 'on' : 'off' }); }} />
          <Ln name="Theme" sub={themeById(settings.theme)?.name ?? 'Dusk'} onClick={() => setEditor('theme')} />
          <SwitchRow title="Moments" sub="Full-screen celebrations for records, firsts and perfect days" checked={prefOn(p, 'moments')} onChange={(v) => setPref('moments', v)} />
          <SwitchRow title="Seasonal themes" sub="Diwali, Holi and your birthday take over for the day" checked={prefOn(p, 'seasonal')} onChange={(v) => setPref('seasonal', v)} />
          <SwitchRow title="Quiet in public" sub="No confetti or buzz from 10 pm to 7 am, or while the app is in the background" checked={prefOn(p, 'quietPublic')} onChange={(v) => setPref('quietPublic', v)} />
        </Group>
      )}

      {found(...GROUPS.football) && (
        <Group id="football">
          <Ln name="Football settings" sub="Sound, bedtime and the club's own settings" onClick={() => go('/football/story', { view: 'settings' })} />
        </Group>
      )}

      {found(...GROUPS.session) && (
        <Group id="session">
          <Ln name="Session settings" sub="Plan, plates, band and buzz" onClick={() => openSheet('session-settings')} />
        </Group>
      )}

      {found(...GROUPS.privacy) && (
        <Group id="privacy">
          <SwitchRow title="Blur photos until tapped" checked={prefOn(p, 'blurPhotos')} onChange={(v) => setPref('blurPhotos', v)} />
        {canUseFingerprint() && (
          <SwitchRow
            title="Fingerprint to open photos"
            sub="Uses the phone's own screen lock. A gate for casual eyes: the photos never leave this phone either way."
            checked={prefOn(p, 'lockPhotos') && !!settings.photoKey}
            onChange={async (v) => {
              if (!v) return setPref('lockPhotos', false);
              try {
                const key = await registerFingerprint();
                await patchSettings((s) => ({ photoKey: key, prefs: { ...s.prefs, lockPhotos: true } }));
              } catch {
                toast({ text: 'The fingerprint wasn’t set up. Try again, or keep the blur on.' });
              }
            }}
          />
        )}
        </Group>
      )}

      {found(...GROUPS.lastfm) && (
        <Group id="lastfm">
          <p className="yo-p yo-soft">{settings.lastfm?.key ? 'Last.fm is connected.' : 'Last.fm is not connected.'}</p>
          <LastfmFields settings={settings} />
        </Group>
      )}

      {found('Backups and data', backupWords(settings, today)) && (
        <Field name="Backups and data" hue="#b5c4ff" id="s-data">
          <div className="yo-rows"><Ln name="Your data" sub={backupWords(settings, today)} onClick={() => go('/data')} /></div>
        </Field>
      )}

      <p className="yo-p yo-soft" style={{ textAlign: 'center' }}>
        Health {__APP_VERSION__}, everything stays on this phone
      </p>

      {editor === 'targets' && <TargetsEditor targets={t} onClose={() => setEditor(null)} />}
      {editor === 'item' && <ItemEditor item={item} onClose={() => setEditor(null)} />}
      {editor === 'homes' && <HomesEditor settings={settings} onClose={() => setEditor(null)} />}
      {editor === 'you' && <YouEditor settings={settings} onClose={() => setEditor(null)} />}
      {editor === 'theme' && unlocked && <ThemeSheet settings={settings} unlocked={unlocked} today={today} onClose={() => setEditor(null)} />}
    </YouPage>
  );
}

/** Each section's name, what it holds (so a search finds it by any of its settings) and its colour. */
const GROUPS = {
  you: ['About you', 'name height goal date birthday', '#8fd9ff'],
  targets: ['Targets', 'calories protein steps sleep training free meal suggest', '#a4f3cd'],
  walking: ['Places and the walk', 'loop stride places walk meal times yesterday', '#94cdff'],
  checklist: ['Checklist', 'medicines supplements items', '#c9b3ff'],
  'food-categories': ['Food categories', 'food categories tabs', '#ffc98a'],
  moments: ['Moments and themes', 'gremlin theme moments seasonal quiet confetti', '#cdc3ff'],
  football: ['Football', 'sound bedtime club', '#9fd2ff'],
  session: ['Sessions and plates', 'session plan plates band rest buzz', '#82efc2'],
  privacy: ['Privacy', 'photos blur fingerprint lock', '#8fe6f2'],
  lastfm: ['Connections', 'last.fm music', '#b5c4ff'],
} as const satisfies Record<string, readonly [string, string, string]>;

/** A Settings section: its name in its colour, then plain rows with thin lines. */
function Group({ id, children }: { id: keyof typeof GROUPS; children: ReactNode }) {
  const [title, , hue] = GROUPS[id];
  return (
    <Field name={title} hue={hue} id={`s-${id}`}>
      <div className="yo-rows">{children}</div>
    </Field>
  );
}

function TargetsEditor({ targets, onClose }: { targets: Targets; onClose: () => void }) {
  const [v, setV] = useState({ ...targets, waterL: targets.waterMl / 1000, sleepH: targets.sleepMin / 60 });
  const num = (k: keyof typeof v) => (x: number | undefined) => setV({ ...v, [k]: x ?? 0 });
  const ok = v.kcalMin > 0 && v.kcalMax >= v.kcalMin && v.proteinG > 0 && v.steps > 0;
  return (
    <Sheet title="Targets" sub="New targets apply from today. Past days keep theirs." onClose={onClose} page={YOU_AIM} className="lk-form yo-edit">
      <div className="grid2">
        <label className="flabel">
          <span className="lbl apri">Calories from</span>
          <IntField value={v.kcalMin} onChange={num('kcalMin')} />
        </label>
        <label className="flabel">
          <span className="lbl apri">Calories to</span>
          <IntField value={v.kcalMax} onChange={num('kcalMax')} />
        </label>
        <label className="flabel">
          <span className="lbl lav">Protein, g</span>
          <IntField value={v.proteinG} onChange={num('proteinG')} />
        </label>
        <label className="flabel">
          <span className="lbl sage">Steps</span>
          <IntField value={v.steps} onChange={num('steps')} />
        </label>
        <label className="flabel">
          <span className="lbl blue">Sleep, hours</span>
          <DecField value={v.sleepH} onChange={num('sleepH')} />
        </label>
        <label className="flabel">
          <span className="lbl">Sessions a week</span>
          <IntField value={v.sessionsPerWeek} onChange={num('sessionsPerWeek')} />
        </label>
      </div>
      <div className="t13 q lh">The calorie ring closes inside the range: a floor as well as a ceiling, so eating too little never counts.</div>
      <button
        type="button"
        className="btn lg block"
        disabled={!ok}
        onClick={async () => {
          await setTargets({
            kcalMin: v.kcalMin,
            kcalMax: v.kcalMax,
            proteinG: v.proteinG,
            steps: v.steps,
            waterMl: Math.round(v.waterL * 1000),
            sleepMin: Math.round(v.sleepH * 60),
            sessionsPerWeek: v.sessionsPerWeek,
          });
          onClose();
        }}
      >
        Save targets
      </button>
    </Sheet>
  );
}

function ItemEditor({ item, onClose }: { item: ChecklistItem | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [slots, setSlots] = useState(item?.slots.join(', ') ?? 'Morning');
  const save = async () => {
    const next: ChecklistItem = {
      id: item?.id ?? uid(),
      name: name.trim(),
      slots: slots
        .split(/,| and /)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => x.charAt(0).toUpperCase() + x.slice(1)),
      active: item?.active ?? true,
    };
    await patchSettings((s) => ({ checklist: item ? s.checklist.map((x) => (x.id === item.id ? next : x)) : [...s.checklist, next] }));
    onClose();
  };
  return (
    <Sheet title={item ? 'Edit item' : 'Add an item'} onClose={onClose} page={YOU_AIM} className="lk-form yo-edit">
      <label className="flabel">
        <span className="lbl">What</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vitamin D" autoFocus={!item} />
      </label>
      <label className="flabel">
        <span className="lbl">When, one tick each</span>
        <input className="field" value={slots} onChange={(e) => setSlots(e.target.value)} placeholder="Morning, 9 pm" />
        <span className="t12 q">Separate times with commas: “Morning, 9 pm” makes two ticks a day.</span>
      </label>
      <button type="button" className="btn lg block" disabled={!name.trim()} onClick={save}>
        Save
      </button>
      {item && (
        <button
          type="button"
          className="btn danger block"
          onClick={async () => {
            await patchSettings((s) => ({ checklist: s.checklist.filter((x) => x.id !== item.id) }));
            onClose();
          }}
        >
          Remove from the checklist
        </button>
      )}
    </Sheet>
  );
}

const KINDS: { id: PlaceKind; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'office', label: 'Office' },
  { id: 'trip', label: 'Trip' },
  { id: 'friends', label: 'Friends' },
];

/** A new place of a kind starts with that kind's usual rules. */
function newPlace(kind: PlaceKind): Place {
  const outside = kind !== 'home';
  return { id: uid(), name: KINDS.find((k) => k.id === kind)!.label, kind, meals: { ...(kind === 'office' ? DEFAULT_MEAL_TIMES.office : DEFAULT_MEAL_TIMES.home) }, eased: kind === 'office' || kind === 'trip', foodsFirst: outside ? 'outside' : 'home' };
}

function HomesEditor({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const [places, setPlaces] = useState<Place[]>(() => (settings.places?.length ? settings.places : [homePlace(settings)]).map((p) => ({ ...p, meals: { ...p.meals } })));
  const [open, setOpen] = useState<string | null>(null);
  const edit = (id: string, patch: Partial<Place>) => setPlaces(places.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    <Sheet title="Places" sub="The morning log asks where you are. Each place sets its meal times, step goal and which foods come first." onClose={onClose} tall page={YOU_AIM} className="lk-form yo-edit">
      {places.map((p) => (
        <div key={p.id} className="card" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 8 }}>
            <input className="field inline-name" value={p.name} aria-label="Place name" onChange={(e) => edit(p.id, { name: e.target.value })} />
            <button type="button" className="chip sm" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
              {open === p.id ? 'Done' : 'Edit'}
            </button>
          </div>
          <Seg options={KINDS} value={p.kind} onChange={(kind) => edit(p.id, { kind })} />
          {open === p.id && (
            <>
              {p.kind !== 'trip' && p.kind !== 'friends' ? (
                <div className="grid2">
                  {MEALS.map((m) => (
                    <TimeTile key={m} label={MEAL_NAMES[m]} minutes={p.meals[m]} onChange={(v) => edit(p.id, { meals: { ...p.meals, [m]: v } })} />
                  ))}
                </div>
              ) : (
                <div className="t13 q">Trips and friends' places keep home's meal times.</div>
              )}
              <SwitchRow title="Ease the step goal here" sub="2,000 fewer steps, never below 6,000" checked={p.eased} onChange={(eased) => edit(p.id, { eased })} />
              <div className="flabel">
                <span className="lbl">Foods shown first</span>
                <Seg
                  options={[
                    { id: 'home', label: 'Home food' },
                    { id: 'outside', label: 'Outside' },
                    { id: 'normal', label: 'As usual' },
                  ]}
                  value={p.foodsFirst}
                  onChange={(foodsFirst) => edit(p.id, { foodsFirst })}
                />
              </div>
              {places.length > 1 && (
                <button type="button" className="link" onClick={() => setPlaces(places.filter((x) => x.id !== p.id))}>
                  Remove this place
                </button>
              )}
            </>
          )}
        </div>
      ))}
      <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }}>
        {KINDS.map((k) => (
          <button key={k.id} type="button" className="chip sm" onClick={() => setPlaces([...places, newPlace(k.id)])}>
            + {k.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn lg block"
        onClick={async () => {
          const clean = places.map((p) => ({ ...p, name: p.name.trim() || KINDS.find((k) => k.id === p.kind)!.label }));
          // Foods still point at v1 home ids, which are the same ids as places.
          await patchSettings({ places: clean, homes: clean.map((p) => ({ id: p.id, name: p.name })) });
          onClose();
        }}
      >
        Save
      </button>
    </Sheet>
  );
}

function YouEditor({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const [name, setName] = useState(settings.name);
  const [height, setHeight] = useState<number | undefined>(settings.heightCm);
  const [goal, setGoal] = useState(settings.goalDate ?? '');
  const [birthday, setBirthday] = useState(settings.birthday ? `2000-${settings.birthday}` : '');
  const [birthYear, setBirthYear] = useState<number | undefined>(settings.birthYear);
  return (
    <Sheet title="You" onClose={onClose} page={YOU_AIM} className="lk-form yo-edit">
      <label className="flabel">
        <span className="lbl">Birth year, for the maintenance estimate</span>
        <IntField value={birthYear} onChange={setBirthYear} placeholder="e.g. 1995" />
      </label>
      <label className="flabel">
        <span className="lbl">Name, for the greeting</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="flabel">
        <span className="lbl">Height, cm</span>
        <DecField value={height} onChange={setHeight} />
      </label>
      <label className="flabel">
        <span className="lbl">Goal date</span>
        <input className="field" type="date" value={goal} onChange={(e) => setGoal(e.target.value)} />
      </label>
      <label className="flabel">
        <span className="lbl">Birthday, optional. Only the day and month are kept</span>
        <input className="field" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
      </label>
      <button
        type="button"
        className="btn lg block"
        onClick={async () => {
          await patchSettings({ name: name.trim(), heightCm: height, goalDate: goal || undefined, birthday: birthday ? birthday.slice(5) : undefined, birthYear: birthYear && birthYear > 1900 ? birthYear : undefined });
          onClose();
        }}
      >
        Save
      </button>
    </Sheet>
  );
}

/** Username and API key, typed here and kept only on this phone. */
function LastfmFields({ settings }: { settings: Settings }) {
  const [user, setUser] = useState(settings.lastfm?.users[0] ?? '');
  const [key, setKey] = useState(settings.lastfm?.key ?? '');
  const save = () => patchSettings({ lastfm: user.trim() && key.trim() ? { key: key.trim(), users: [user.trim()] } : undefined });
  return (
    <div className="col gap8" style={{ padding: '12px 0' }}>
      <label className="flabel">
        <span className="lbl">Username</span>
        <input className="field" value={user} onChange={(e) => setUser(e.target.value)} onBlur={save} autoCapitalize="none" autoComplete="off" />
      </label>
      <label className="flabel">
        <span className="lbl">API key</span>
        <input className="field" value={key} onChange={(e) => setKey(e.target.value)} onBlur={save} autoCapitalize="none" autoComplete="off" spellCheck={false} />
      </label>
      <small className="t12 q lh">Sessions show what was playing. The key stays on this phone and is left out of audit exports.</small>
    </div>
  );
}

/** What is still missing, at the top of Settings, so every feature can work. */
function SetupCard({ settings }: { settings: Settings }) {
  const gaps = setupGaps(settings);
  if (!gaps.length) return null;
  return (
    <div className="k-panel" role="status" style={{ '--ink': '#f2c46d' } as CSSProperties}>
      <span className="k-lb">Setup: {gaps.length} thing{gaps.length === 1 ? '' : 's'} missing</span>
      <span className="k-q">{gaps.map((g) => g.label).join(', ')}</span>
    </div>
  );
}

