/** Start an era, or change one you started: a name, a first day and, if it has one, a last day. */
import { useState } from 'react';
import { patchSettings } from '../../db/actions';
import type { DayKey } from '../../domain/dates';
import type { OwnEra } from '../../domain/types';
import { useToast } from '../../ui/Toasts';

export function EraForm({ era, today, onDone }: { era?: OwnEra; today: DayKey; onDone: () => void }) {
  const [d, setD] = useState<OwnEra>(() => era ?? { id: `era-${Date.now().toString(36)}`, name: '', from: today });
  const [err, setErr] = useState('');
  const toast = useToast();
  const without = (list: OwnEra[] | undefined) => (list ?? []).filter((e) => e.id !== d.id);
  const save = async () => {
    const why = !d.name.trim() ? 'Give the era a name.' : !d.from ? 'Pick a first day.' : d.to && d.to < d.from ? 'The last day is before the first. Pick a later one, or leave it empty.' : '';
    setErr(why);
    if (why) return;
    const next: OwnEra = { id: d.id, name: d.name.trim(), from: d.from, ...(d.to ? { to: d.to } : {}) };
    await patchSettings((s) => ({ myEras: [...without(s.myEras), next] }));
    toast({ text: 'Era saved' });
    onDone();
  };
  const remove = async () => {
    await patchSettings((s) => ({ myEras: without(s.myEras) }));
    onDone();
    toast({ text: 'Era removed', action: { label: 'Undo', run: () => void patchSettings((s) => ({ myEras: [...without(s.myEras), era!] })) } });
  };
  return (
    <div className="yo-form">
      <label>Name<input type="text" value={d.name} placeholder="What is this stretch about" onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
      <label>Starts<input type="date" value={d.from} onChange={(e) => setD({ ...d, from: e.target.value })} /></label>
      <label>Ends, if it has<input type="date" value={d.to ?? ''} onChange={(e) => setD({ ...d, to: e.target.value || undefined })} /></label>
      {err && <p className="yo-err" role="alert">{err}</p>}
      <button type="button" className="lk-btn wide" onClick={() => void save()}>{era ? 'Save changes' : 'Start this era'}</button>
      <button type="button" className="lk-btn wide" onClick={onDone}>Cancel</button>
      {era && <button type="button" className="lk-btn wide" onClick={() => void remove()}>Remove this era</button>}
    </div>
  );
}
