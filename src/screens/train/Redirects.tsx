// The live workout screen is retired. Every old way into it lands on the page that took its place, so nothing
// is left stranded: an unfinished live workout waits on Train, to be kept or thrown away.
import { useEffect } from 'react';
import { go, useRoute } from '../../router';

export function OldSession() {
  const { params } = useRoute();
  useEffect(() => {
    const start = params.get('start');
    // "next" (the home-screen shortcut) isn't a workout: the logger works out which one is due.
    go(start ? '/session/log' : '/train', start && start !== 'next' ? { s: start } : undefined, { replace: true });
  }, [params]);
  return null;
}

export function OldReplay() {
  const { params } = useRoute();
  useEffect(() => {
    const id = params.get('id');
    go(id ? '/session/view' : '/train/history', id ? { id } : undefined, { replace: true });
  }, [params]);
  return null;
}

/** The old "Log a past workout" sheet, still linked from Settings. */
export function OldPastSheet() {
  useEffect(() => {
    go('/session/log', undefined, { replace: true });
  }, []);
  return null;
}
