// Football home: a big moment worth sending to the storymaster, as a letter on the Chronicle's wood and gold. Two buttons, either clears it.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { saveBackup } from '../../db/backup';
import { db } from '../../db/db';
import { clearBigMoment } from '../../football/master/importPack';
import type { BigMoment } from '../../football/master/state';

export function BigMomentView({ moment, onSend, onLater, busy, error }: { moment: BigMoment; onSend: () => void; onLater: () => void; busy?: boolean; error?: string }) {
  return (
    <section className="b12-bm" aria-label="A big moment">
      <h2 className="b12-bm-h">Big moment: {moment.text}.</h2>
      <p className="b12-bm-p">Send this to the storymaster.</p>
      {error && <p className="b12-bm-err" role="alert"><b>Could not send.</b> {error}</p>}
      <button type="button" className="b12-btn b12-btn-gold" onClick={onSend} disabled={busy}>Send the backup</button>
      <button type="button" className="b12-btn b12-btn-quiet" onClick={onLater} disabled={busy}>Not now</button>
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
