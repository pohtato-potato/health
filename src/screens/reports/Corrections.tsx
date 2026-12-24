import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { addCorrection } from '../../db/corrections';
import { db } from '../../db/db';
import { useSettings, useToday } from '../../db/hooks';
import { spokenLine } from '../../domain/voice';
import { Loading, YouPage } from '../you/kit';
import { CorrLedger } from './CorrLedger';

/** The ledger of numbers put right, each with why. */
export function Corrections() {
  const settings = useSettings();
  const today = useToday();
  const [saved, setSaved] = useState(0);
  const list = useLiveQuery(() => db.corrections.toArray(), []);
  const [date, setDate] = useState(today);
  const [what, setWhat] = useState('');
  const [was, setWas] = useState('');
  const [now, setNow] = useState('');
  const [note, setNote] = useState('');
  if (!list) return <Loading />;
  const ready = what.trim() && now.trim() && note.trim() && date <= today;
  const save = async () => {
    await addCorrection({ date, what: what.trim(), was: was.trim() || 'not logged', now: now.trim(), note: note.trim() });
    setWhat(''); setWas(''); setNow(''); setNote('');
    setSaved(Date.now());
  };
  const rows = [...list].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <YouPage title="Correction notes" parent="/data" className="yu-page">
      <div className="lk-pad">
        {saved > 0 && settings && <p className="yo-p" role="status">{spokenLine(settings, today, 'correction', String(saved))}</p>}
        <p className="yo-p">A number put right shows this note wherever that week or month is read.</p>
        <div className="yo-form">
          <label>Day<input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>What<input value={what} placeholder="Steps" onChange={(e) => setWhat(e.target.value)} /></label>
          <label>It said<input value={was} onChange={(e) => setWas(e.target.value)} /></label>
          <label>It should say<input value={now} onChange={(e) => setNow(e.target.value)} /></label>
          <label>Why<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <button type="button" className="lk-btn main" disabled={!ready} onClick={save}>Save the correction</button>
        </div>
        <CorrLedger rows={rows} onRemove={(id) => void db.corrections.delete(id)} />
      </div>
    </YouPage>
  );
}
