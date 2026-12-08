// Settings: import a story pack, and undo the last chapter for a week.
import { useState } from 'react';
import { dayOfLogging, type DayKey } from '../../../domain/dates';
import { canUndo, importPack, undoLastChapter } from '../../../football/master/importPack';
import type { FbSave } from '../../../football/store/tables';

export type PackResult = { ok: true; chapter: number } | { ok: false; errors: string[] } | { undone: true } | { undone: false; why: string };

export function StoryPackImportView({ result, undoChapter, confirming, onFile, onAsk, onConfirm, onCancel }: {
  result?: PackResult; undoChapter?: number; confirming?: boolean;
  onFile: (f: File) => void; onAsk: () => void; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <section className="b12-sp" aria-label="Story pack">
      <h3 className="b12-sp-h">Story pack</h3>
      <p className="b12-sp-p">Load a chapter the storymaster wrote.</p>
      <label className="b12-sp-pick">
        <input type="file" accept="application/json,.json" aria-label="Import a story pack" className="b12-sp-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
        <span>Choose a story pack</span>
      </label>
      {result && 'chapter' in result && <p className="b12-sp-note b12-sp-ok" role="status"><b>Accepted.</b> Chapter {result.chapter} is in. It plays out from tonight.</p>}
      {result && 'errors' in result && (
        <div className="b12-sp-note b12-sp-bad" role="alert">
          <p><b>Refused.</b> This pack was refused:</p>
          <ul>{result.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      {result && 'undone' in result && (
        <p className={`b12-sp-note ${result.undone ? 'b12-sp-ok' : 'b12-sp-bad'}`} role="status">
          {result.undone ? <><b>Undone.</b> The last chapter is undone. What had already happened stays.</> : <><b>Not undone.</b> {result.why}</>}
        </p>
      )}
      {undoChapter !== undefined && !confirming && <button type="button" className="b12-btn b12-btn-quiet" onClick={onAsk}>Undo chapter {undoChapter}</button>}
      {undoChapter !== undefined && confirming && (
        <div className="b12-sp-note b12-sp-ask">
          <p><b>Check first.</b> Undo chapter {undoChapter}: removes what it hasn't played yet; what already happened stays.</p>
          <button type="button" className="b12-btn b12-btn-gold" onClick={onConfirm}>Undo chapter {undoChapter}</button>
          <button type="button" className="b12-btn b12-btn-quiet" onClick={onCancel}>Keep it</button>
        </div>
      )}
    </section>
  );
}

export function StoryPackImport({ save, today = dayOfLogging(Date.now()) }: { save: FbSave; today?: DayKey }) {
  const [result, setResult] = useState<PackResult>();
  const [confirming, setConfirming] = useState(false);
  const undoChapter = canUndo(save, today) ? save.master!.lastImport!.chapter : undefined;
  const onFile = async (f: File) => {
    setConfirming(false);
    let raw: unknown;
    try { raw = JSON.parse(await f.text()); } catch { setResult({ ok: false, errors: ['This file could not be read as JSON.'] }); return; }
    try { setResult(await importPack(raw, today)); } catch (err) { setResult({ ok: false, errors: [`This pack could not be taken in: ${err instanceof Error ? err.message : 'unknown error'}`] }); }
  };
  const undo = async () => {
    setConfirming(false);
    const r = await undoLastChapter(today);
    setResult(r.ok ? { undone: true } : { undone: false, why: r.why });
  };
  return <StoryPackImportView result={result} undoChapter={undoChapter} confirming={confirming} onFile={(f) => void onFile(f)} onAsk={() => setConfirming(true)} onConfirm={() => void undo()} onCancel={() => setConfirming(false)} />;
}
