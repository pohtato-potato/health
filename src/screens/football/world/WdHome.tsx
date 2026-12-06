import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { useToday } from '../../../db/hooks';
import { fmtDayShort } from '../../../domain/format';
import { openWorld } from '../../../football/store/around';
import { loadWorldDesk, type PrintedIssue } from '../../../football/world/desk';
import { go } from '../../../router';
import { FAMILIES } from '../../../ui/kit/families';
import { Door, Doors, Panel, Title } from '../../../ui/kit/Kit';
import { WdTicker } from './WdTicker';

export function WdHomeView({ front, taken }: { front: PrintedIssue | null; taken?: string }) {
  const items = front?.items ?? [];
  const headline = front?.headline !== false ? items[0] : undefined;
  const briefs = headline ? items.slice(1) : items;
  return (
    <>
      <section aria-label="World front page">
        {items.length === 0 ? <p className="fb-s">A quiet day around the world.</p> : (
          <Panel ink={FAMILIES.world.ink}>
            <time className="fb-lb" dateTime={front?.date}>{fmtDayShort(front!.date)}</time>
            {headline && <Title as="h2">{headline.text}</Title>}
            {briefs.length > 0 && <ul className="fb-moments">{briefs.map((item) => <li key={item.id}>{item.text}</li>)}</ul>}
          </Panel>
        )}
      </section>
      <WdTicker />
      <Doors label="Explore World">
        <Door icon="list" name="Round-up" value="Every 3 days" line family="world" onClick={() => go('/football/world/roundup')} />
        <Door icon="ground" name="Clubs" value="By division" line family="world" onClick={() => go('/football/world/clubs')} />
        <Door icon="list" name="Awards" value="Season and month" line family="world" onClick={() => go('/football/world/awards')} />
      </Doors>
      {taken && <p aria-label="About the World" className="fb-s">Real squads as of the snapshot taken on {taken}; the world has gone its own way since.</p>}
    </>
  );
}

export function WdHome() {
  const date = useToday();
  const data = useLiveQuery(() => loadWorldDesk(date), [date]);
  useEffect(() => { void openWorld(date); }, [date]);
  return data ? <WdHomeView front={data.front} taken={data.taken} /> : null;
}
