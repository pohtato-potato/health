// Football home: a big moment worth sending to the storymaster. Two buttons, either clears the card.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { saveBackup } from '../../db/backup';
import { db } from '../../db/db';
import { clearBigMoment } from '../../football/master/importPack';
import type { BigMoment } from '../../football/master/state';

export function BigMomentView({ moment, onSend, onLater, busy, error }: { moment: BigMoment; onSend: () => void; onLater: () => void; busy?: boolean; error?: string }) {
  return (
    <section className="fb-card hot" aria-label="A big moment">
      <b>Big moment: {moment.text}.</b>
      <p className="fb-s">Send this to the storymaster.</p>
      {error && <p className="fb-s" role="alert">{error}</p>}
      <div className="fb-btns">
        <button type="button" className="fb-btn pri sm" onClick={onSend} disabled={busy}>Send the backup</button>
        <button type="button" className="fb-btn sm" onClick={onLater} disabled={busy}>Not now</button>
      </div>
    </section>
  );
}

export function BigMomentCard() {
  const moment = useLiveQuery(async () => (await db.fbSave.get('save'))?.master?.bigMoment ?? null, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!moment) return null;
  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await saveBackup();
      if (r !== 'cancelled') await clearBigMoment();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  return <BigMomentView moment={moment} busy={busy} error={error} onSend={() => void send()} onLater={() => void clearBigMoment()} />;
}
