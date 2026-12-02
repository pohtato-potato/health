import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { deleteCardio, saveCardio } from '../db/cardio';
import { db } from '../db/db';
import { useActiveSession } from '../db/hooks';
import { cardioFromDraft, cardioText, emptyCardio, type CardioDraft } from '../domain/cardio';
import { fmtInt } from '../domain/format';
import { askConfirm } from '../ui/Confirm';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { CardioFields } from './CardioFields';

/** "+ Cardio" in a running session, gym or home: treadmill, walk, cycle or cross-trainer. */
export function CardioSheet() {
  const session = useActiveSession();
  const toast = useToast();
  const [draft, setDraft] = useState<CardioDraft>(emptyCardio());
  const done = useLiveQuery(async () => (session ? (await db.cardio.where('sessionId').equals(session.id).toArray()).sort((a, b) => a.at - b.at) : []), [session?.id]);
  if (!session) return <Sheet title="Cardio">{null}</Sheet>;
  const ready = cardioFromDraft(draft);
  const save = async () => {
    if (!ready) return;
    const e = await saveCardio({ ...ready, date: session.date, sessionId: session.id });
    setDraft(emptyCardio(draft.kind));
    toast({ text: `${cardioText(e)} saved`, sub: e.steps ? `${fmtInt(e.steps)} steps added to the day.` : undefined });
  };
  return (
    <Sheet title="Cardio" sub="Added to this session" tall>
      {done && done.length > 0 && (
        <div className="list">
          {done.map((e) => (
            <div key={e.id} className="li" style={{ minHeight: 56 }}>
              <span className="s">
                <span>{cardioText(e)}</span>
                {e.steps ? <small>{fmtInt(e.steps)} steps added</small> : null}
              </span>
              <button
                type="button"
                className="link"
                style={{ minHeight: 44, color: 'var(--rose)' }}
                onClick={async () => {
                  if (await askConfirm({ title: 'Remove this cardio?', body: e.steps ? 'The steps it added come off the day.' : undefined, yes: 'Remove', danger: true })) await deleteCardio(e.id);
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      <CardioFields value={draft} onChange={setDraft} />
      <button type="button" className="btn lg block" disabled={!ready} onClick={save}>
        Add cardio
      </button>
    </Sheet>
  );
}
