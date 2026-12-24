import { useState } from 'react';
import { saveBackup } from '../../db/backup';
import type { DueItem } from '../../domain/dueLines';
import { lastFullWeek } from '../../domain/weekly';
import { go } from '../../router';
import { Ln } from './kit';

export const STORY_SEEN_KEY = 'you-story-seen';

export function readStorySeen(): string | undefined {
  try {
    return localStorage.getItem(STORY_SEEN_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * What is due: one row each, the first first. A tap does it or opens it.
 */
export function DueLines({ items, today, onBridge }: { items: DueItem[]; today: string; onBridge?: () => void }) {
  const [failed, setFailed] = useState(false);
  if (!items.length && !failed) return null;
  const act = async (d: DueItem) => {
    if (d.id === 'backup') {
      setFailed(false);
      try {
        await saveBackup();
      } catch {
        setFailed(true);
      }
      return;
    }
    if (d.id === 'bridge') {
      onBridge?.();
      return;
    }
    if (d.id === 'story') {
      try {
        localStorage.setItem(STORY_SEEN_KEY, lastFullWeek(today));
      } catch {
        // Then it stays on the list. Nothing is lost.
      }
    }
    go(d.path);
  };
  return (
    <div>
      {items.map((d) => (
        <Ln key={d.id} name={d.text} value={<span className="yo-sw">{d.action}</span>} onClick={() => void act(d)} />
      ))}
      {failed && <p className="yo-err" role="alert">That backup didn't save. Nothing has changed; try again, or use Settings.</p>}
    </div>
  );
}
