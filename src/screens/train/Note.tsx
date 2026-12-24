// A workout's note, kept in its `notes` field: the export hands it to the coach. It saves as you type.
import { useState } from 'react';
import { patchSession } from '../../db/actions';
import type { TrainingSession } from '../../domain/types';

export function WorkoutNote({ session }: { session: TrainingSession }) {
  const [text, setText] = useState(session.notes ?? '');
  return (
    <label className="tl-field">
      <span>Note for this workout</span>
      <textarea
        rows={3}
        value={text}
        placeholder="How it felt, what to change next time"
        onChange={(e) => {
          setText(e.target.value);
          void patchSession(session.id, { notes: e.target.value.trim() ? e.target.value : undefined });
        }}
      />
    </label>
  );
}
