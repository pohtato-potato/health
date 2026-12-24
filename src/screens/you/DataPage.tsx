/** Your data: the daily copies, backup and restore, the check-up, edit history, corrections and exports. */
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type CSSProperties } from 'react';
import { patchSettings } from '../../db/actions';
import { backupWords, saveBackup, summarise, type FileCheck } from '../../db/backup';
import { db } from '../../db/db';
import { checkFullBackupFile, readBackupFile, restoreAll, saveFullBackup, type ParsedBackup } from '../../db/fullBackup';
import { useSettings, useToday } from '../../db/hooks';
import { listSnapshots, restoreSnapshot } from '../../db/snapshots';
import { dayKey } from '../../domain/dates';
import { parseFoodFixes, type FoodFix } from '../../domain/foodFixes';
import { fmtDayMonth, fmtDayShort } from '../../domain/format';
import { spokenLine } from '../../domain/voice';
import { saveAuditPack } from '../../export/saveAuditPack';
import { saveWorkbook } from '../../export/saveWorkbook';
import { Field, HUE } from '../../look/Page';
import { askPersist, usePwa } from '../../pwa';
import { go } from '../../router';
import { BridgeSyncSheet } from '../../sheets/BridgeSyncSheet';
import { FoodFixSheet } from '../../sheets/FoodFixSheet';
import { askConfirm } from '../../ui/Confirm';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toasts';
import { PROJECT_INSTRUCTIONS, ReviewSheet } from '../Review';
import '../../look/forms';
import { Ln, Loading, YOU_AIM, YouPage } from './kit';

export function DataPage() {
  const settings = useSettings();
  const today = useToday();
  const snaps = useLiveQuery(listSnapshots, []);
  const pwa = usePwa();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [foodFixes, setFoodFixes] = useState<{ fixes: FoodFix[]; from?: string } | null>(null);
  const [checked, setChecked] = useState<FileCheck>();
  const [savedLine, setSavedLine] = useState('');
  const [sheet, setSheet] = useState<'bridge' | 'review' | null>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const fixesInput = useRef<HTMLInputElement>(null);
  const checkInput = useRef<HTMLInputElement>(null);
  if (!settings || !snaps) return <Loading />;

  const fail = (e: unknown) => toast({ text: (e as Error).message });
  const handed = (r: string, kicker: string) => r !== 'cancelled' && toast({ kicker, text: r === 'shared' ? 'Handed over. Pick Drive to keep it safe.' : 'Saved to Downloads.', tone: 'sage' });

  const restoreCopy = async (id: string, when: string) => {
    if (!(await askConfirm({ title: `Go back to ${when}?`, body: 'Your numbers return to how they were then. A snapshot of today is taken first, so you can come back.', yes: 'Go back' }))) return;
    try {
      await restoreSnapshot(id);
      toast({ text: `Back to ${when}`, tone: 'sage' });
    } catch (e) {
      fail(e);
    }
  };
  const pickBackup = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPending(await readBackupFile(f));
    } catch (e) {
      fail(e);
    }
  };
  const pickFixes = async (f: File | undefined) => {
    if (!f) return;
    let raw: unknown;
    try {
      raw = JSON.parse(await f.text());
    } catch {
      return toast({ text: 'That file doesn’t open as a food fix file.' });
    }
    const fixes = parseFoodFixes(raw);
    if (typeof fixes === 'string') return toast({ text: fixes });
    setFoodFixes({ fixes, from: typeof (raw as { from?: unknown }).from === 'string' ? (raw as { from: string }).from : undefined });
  };

  return (
    <YouPage title="Your data" sub="Everything stays on this phone" parent="/settings">
      <div className="lk-pad">
        <h1>{snaps.length >= 7 ? 'Seven copies of your numbers' : 'Copies of your numbers'}</h1>
        <p className="yo-p">One a day, kept on this phone, plus one from before the last big change. Tap one to go back to it. Photos are not included, so keep a backup too.</p>
        {snaps.length === 0 ? <p className="yo-p">The first copy is taken today.</p> : (
          <div className="yo-strata">
            {snaps.map((x, i) => {
              const when = fmtDayMonth(x.day);
              const before = x.kind === 'before';
              const isToday = !before && x.day === today;
              return (
                <button key={x.id} type="button" style={{ '--i': Math.min(i, 8) } as CSSProperties}
                  aria-label={`Go back to ${when}${isToday ? ', today' : ''}${before ? `, ${x.reason ?? 'before a big change'}` : ''}`} onClick={() => void restoreCopy(x.id, when)}>
                  {before ? <>{x.reason ?? 'Before the last big change'}<small>{when}</small></> : isToday ? `Today, ${when}` : fmtDayShort(x.day)}
                </button>
              );
            })}
          </div>
        )}
        <button type="button" className="lk-btn main wide" onClick={() => void saveBackup().then((r) => { handed(r, 'Backup'); if (r !== 'cancelled') setSavedLine(spokenLine(settings, today, 'backup', String(Date.now()))); }).catch(fail)}>Back up now</button>
        <h3 className="yo-p">{backupWords(settings, today)}</h3>
        <p className="yo-p">A quick backup holds every number you have logged, in one small file. A full backup adds your photos and form clips.
          {settings.backup.lastFull ? ` Last full backup: ${fmtDayMonth(dayKey(new Date(settings.backup.lastFull)))}${settings.backup.lastFullBytes ? `, ${(settings.backup.lastFullBytes / 1e6).toFixed(1)} MB` : ''}.` : ''}</p>
        <button type="button" className="lk-btn wide" disabled={busy} onClick={() => { setBusy(true); void saveFullBackup().then((r) => handed(r, 'Full backup')).catch(fail).finally(() => setBusy(false)); }}>Full backup, with photos</button>
        {savedLine && <p className="yo-p" role="status">{savedLine}</p>}
        <Ln name="Check a backup file" sub="Looks inside without restoring" onClick={() => checkInput.current?.click()} />
        <input ref={checkInput} type="file" accept="application/json,.json,application/zip,.zip" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void checkFullBackupFile(f).then(setChecked); }} />
        {checked && (
          <p className="yo-p" role="status"><b>{checked.ok ? 'This file opens and reads correctly.' : 'This file has a problem.'}</b> {checked.ok ? `${checked.newestDay ? `Up to ${fmtDayMonth(checked.newestDay)}. ` : ''}${checked.summary}.` : checked.why}</p>
        )}
        <Ln name="Restore from a backup" sub="A snapshot of your numbers is taken first" onClick={() => backupInput.current?.click()} />
        <input ref={backupInput} type="file" accept="application/json,.json,application/zip,.zip" hidden onChange={(e) => (void pickBackup(e.target.files?.[0]), (e.target.value = ''))} />
        <label className="yo-form">
          <span>Remind me to back up after</span>
          <select value={settings.backup.nudgeDays} onChange={(e) => void patchSettings((s) => ({ backup: { ...s.backup, nudgeDays: Number(e.target.value) } }))}>
            {[1, 2, 3, 7].map((n) => <option key={n} value={n}>{n} day{n === 1 ? '' : 's'}</option>)}
          </select>
        </label>
      </div>

      <Field name="Putting things right" hue={HUE.prog}>
        <Ln name="Data check-up" sub="Slips in your data, each with a fix" onClick={() => go('/checkup')} />
        <Ln name="Edit history" sub="Every change by day, with undo" onClick={() => go('/history')} />
        <Ln name="Correction notes" sub="A number put right, and why" onClick={() => go('/reports/corrections')} />
        <Ln name="Food fixes from a file" sub="Corrections the coach sends, each offered once" onClick={() => fixesInput.current?.click()} />
        <input ref={fixesInput} type="file" accept="application/json,.json" hidden onChange={(e) => (void pickFixes(e.target.files?.[0]), (e.target.value = ''))} />
        <Ln name="Health Bridge" sub="Sync from Google Drive or import day files" onClick={() => setSheet('bridge')} />
      </Field>

      <Field name="Exports and reviews" hue={HUE.back}>
        <p className="yo-p">The workbook has 12 sheets, every log and no photos.</p>
        <button type="button" className="lk-btn wide" onClick={() => void saveWorkbook().then((r) => handed(r, 'Workbook')).catch(fail)}>Export workbook</button>
        <button type="button" className="lk-btn wide" onClick={() => void saveAuditPack().then((r) => { if (r !== 'cancelled') toast({ kicker: 'Audit pack', text: 'Ready for Claude: the workbook, usage, edits and notes. No secrets inside.', tone: 'sage' }); }).catch(fail)}>Export the audit pack</button>
        <Ln name="Monthly review with Claude" sub="A ready-made prompt and the workbook" onClick={() => setSheet('review')} />
        <label className="yo-form">
          <span>Review day</span>
          <select value={settings.reviewDay ?? ''} onChange={(e) => void patchSettings({ reviewDay: e.target.value === '' ? undefined : Number(e.target.value) })}>
            <option value="">Off</option>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <button type="button" className="lk-btn wide" onClick={() => void navigator.clipboard.writeText(PROJECT_INSTRUCTIONS).then(() => toast({ kicker: 'Copied', text: 'Paste into a Claude Project’s instructions.', tone: 'sage' })).catch(() => toast({ kicker: 'Copy', text: 'Copying did not work here.' }))}>Copy Claude Project instructions</button>
      </Field>

      <Field name="This phone" hue={HUE.tool}>
        <Ln name={pwa.persisted ? 'Protected storage is on' : 'Protected storage is off'} sub={pwa.persisted ? 'Chrome will not clear Health’s data when space runs low.' : 'Ask Chrome not to clear Health’s data when space runs low.'} />
        {!pwa.persisted && <button type="button" className="lk-btn wide" onClick={() => void askPersist().then((ok) => toast({ text: ok ? 'Protected storage is on.' : 'Chrome said not yet. Installing the app usually unlocks it.' }))}>Turn on protected storage</button>}
        {!pwa.installed && <Ln name="Install" sub="In Chrome, open the menu, then Add to Home screen." />}
        <button type="button" className="lk-btn wide" onClick={async () => {
          if (!(await askConfirm({ title: 'Erase everything on this phone?', body: 'Make a backup first: this cannot be undone.', yes: 'Erase', danger: true }))) return;
          if (!(await askConfirm({ title: 'Really erase everything?', yes: 'Erase everything', danger: true }))) return;
          await db.delete();
          window.location.replace(window.location.pathname);
        }}>Erase everything on this phone</button>
      </Field>

      {sheet === 'bridge' && <BridgeSyncSheet onClose={() => setSheet(null)} />}
      {sheet === 'review' && <ReviewSheet onClose={() => setSheet(null)} />}
      {pending && (
        <Sheet title="Restore this backup?" onClose={() => setPending(null)} page={YOU_AIM} className="lk-form yo-edit">
          <div className="t15 lh">
            From {new Date(pending.file.exportedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}: {summarise(pending.file)}
            {pending.media ? `, ${pending.media.photos.length} photos and ${pending.media.clips.length} clips` : ''}.
          </div>
          <div className="t15 lh">This replaces everything on this phone with the backup. Anything logged since then is lost, so back up first if unsure.</div>
          <button type="button" className="btn lg block" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await restoreAll(pending);
              setPending(null);
              toast({ kicker: 'Restored', text: summarise(pending.file), tone: 'sage' });
            } catch (e) {
              fail(e);
            } finally {
              setBusy(false);
            }
          }}>Replace and restore</button>
        </Sheet>
      )}
      {foodFixes && <FoodFixSheet fixes={foodFixes.fixes} from={foodFixes.from} onClose={() => setFoodFixes(null)} />}
    </YouPage>
  );
}
