import { useLiveQuery } from 'dexie-react-hooks';
import { loadDesk } from '../../../football/store/desk';
import { useTonight } from '../../../football/store/hooks';
import { TalkPage } from './Market';

/** The existing market talks route still uses the Desk model. */
export function TalkRoute({ talk }: { talk: string }) {
  const t = useTonight();
  const m = useLiveQuery(async () => (t ? loadDesk(t) : null), [t]);
  return m ? <TalkPage m={m} talk={talk} /> : null;
}
