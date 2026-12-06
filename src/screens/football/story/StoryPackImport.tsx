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
    <section className="fb-card" aria-label="Story pack">
      <b>Import a story pack</b>
      <input type="file" accept="application/json,.json" aria-label="Import a story pack" className="fb-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      {result && 'chapter' in result && <p className="fb-s" role="status">Chapter {result.chapter} is in. It plays out from tonight.</p>}
      {result && 'errors' in result && (
        <div role="alert">
          <p className="fb-s">This pack was refused:</p>
          <ul>{result.errors.map((e) => <li key={e} className="fb-s">{e}</li>)}</ul>
        </div>
      )}
      {result && 'undone' in result && <p className="fb-s" role="status">{result.undone ? 'The last chapter is undone. What had already happened stays.' : result.why}</p>}
      {undoChapter !== undefined && !confirming && <button type="button" className="fb-btn sm" onClick={onAsk}>Undo chapter {undoChapter}</button>}
      {undoChapter !== undefined && confirming && (
        <>
          <p className="fb-s">Undo chapter {undoChapter}: removes what it hasn't played yet; what already happened stays.</p>
          <div className="fb-btns">
            <button type="button" className="fb-btn pri sm" onClick={onConfirm}>Undo chapter {undoChapter}</button>
            <button type="button" className="fb-btn sm" onClick={onCancel}>Keep it</button>
          </div>
        </>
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
