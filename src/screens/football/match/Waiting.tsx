// Matchday depth (spec 2026-11-12 §2.1, §4): the match waiting to be watched, the oldest first. Watch or Skip, and no score until
// one of them. Fork B's morning parcel shows its own result tile and calls the same two actions. Several can wait (football
// revamp part 1): the count shows, and Skip to the latest clears all but the newest.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { chancePercents } from '../../../football/chance';
import { waitingChance } from '../../../football/store/chance';
import { clubCrestHtml, crestSvg } from '../../../football/art/crest';
import { clubById } from '../../../football/data/load';
import { finishPaused } from '../../../football/store/play';
import { skipToLatest } from '../../../football/store/matchGate';
import { clearNotices } from '../../../football/store/save';
import { cupLabel, headOf, waitingOf } from '../../../football/store/waiting';
import type { FbSave } from '../../../football/store/tables';
import { go } from '../../../router';
import { Art } from '../Tonight';
import { clubName } from './MatchBits';
import { Action, Panel } from '../../../ui/kit/Kit';

/** Opens the waiting match to watch live (before kick-off first). */
export const watchWaiting = (id: string) => go('/football/match', { live: '1', id });

/** What the assistant played for you, shown once: the lines are kept here while the notices are cleared from the save. */
export function AssistantNotes({ lines }: { lines?: string[] }) {
  const [shown, setShown] = useState<string[]>(lines ?? []);
  const key = (lines ?? []).join('|');
  useEffect(() => {
    if (!lines?.length) return;
    setShown((cur) => [...cur, ...lines.filter((l) => !cur.includes(l))]);
    void clearNotices();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown.length) return null;
  return (
    <Panel ink="#93c3dc" className="md-notes">
      {shown.map((l) => <span key={l} className="k-q">{l}</span>)}
    </Panel>
  );
}

/** The waiting match's own chance to win, as it will play when finished: shown on its card and before kick-off, never on Tonight. */
export function WaitingOdds({ id }: { id: string }) {
  const c = useLiveQuery(() => waitingChance(id), [id]);
  if (!c) return null;
  const [w] = chancePercents(c);
  return <span className="k-q">{w} in 100 to win, as it stands</span>;
}

export function WaitingMatch({ save }: { save: FbSave }) {
  const [busy, setBusy] = useState(false);
  const p = headOf(save);
  if (!p) return null;
  const count = waitingOf(save).length;
  const label = cupLabel(p);
  const opp = clubById(p.prep.oppId);
  const own = <Art svg={crestSvg(save.crest.step, save.crest.opt, 40)} className="crest-ground sm" />, them = <Art svg={clubCrestHtml(opp, 40)} className="crest-ground sm" />;
  const [l, r] = p.prep.braboHome ? [['Brabo', own], [clubName(opp.id), them]] as const : [[clubName(opp.id), them], ['Brabo', own]] as const;
  const skip = async () => {
    setBusy(true);
    const m = await finishPaused({ how: 'skipped', id: p.id });
    if (m) go('/football/match', { id: m.id, ft: '1' });
    else setBusy(false);
  };
  const skipAll = async () => {
    setBusy(true);
    try { await skipToLatest(); } finally { setBusy(false); }
  };
  return (
    <Panel ink="#ff7a1a" className="md-wait">
      <b className="k-lb">{count > 1 ? `${count} matches waiting` : 'Last night’s match is waiting'}</b>
      {label && <span className="k-q">{label}</span>}
      <div className="md-wduel">{l[1]}<b>{l[0]}</b><span className="k-q">v</span><b>{r[0]}</b>{r[1]}</div>
      <WaitingOdds id={p.id} />
      <span className="k-q">{label ? 'Watch it, or skip to the result. It waits for you.' : 'Watch it with your calls, or skip to the result. It waits for you.'}</span>
      <div className="lt-two">
        <Action quiet sm onClick={() => watchWaiting(p.id)} disabled={busy}>Watch</Action>
        <Action quiet sm onClick={() => void skip()} disabled={busy}>Skip</Action>
      </div>
      {count > 1 && <Action quiet sm onClick={() => void skipAll()} disabled={busy}>Skip to the latest</Action>}
    </Panel>
  );
}
