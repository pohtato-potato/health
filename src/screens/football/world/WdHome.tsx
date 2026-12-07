import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { useToday } from '../../../db/hooks';
import { fmtDayShort } from '../../../domain/format';
import { dayOfLogging } from '../../../domain/dates';
import { loadWorldFront, type WorldFrontData } from '../../../football/look/worldFront';
import { fmtDM } from '../../../football/look/people';
import { openWorld } from '../../../football/store/around';
import { Painting } from '../../../ui/Painting';
import { go } from '../../../router';
import { Door, Doors } from '../../../ui/kit/Kit';
import { Heading, StoryCard, Words } from '../b12/world/Bits';
import { Moved, NextCard } from '../b12/world/FrontParts';
import { ScoreBug } from '../b12/world/ScoreBug';
import { Arrive, CrestPlate } from '../b12/Parts';
import { WdTicker } from './WdTicker';

/** The World front page (board 12, B): the press room with the score bug, the lead on its own plate, then the rest. */
export function WdHomeView({ front, taken, lead, moved = [], next }: Partial<Omit<WorldFrontData, 'front'>> & { front: WorldFrontData['front'] }) {
  const items = front?.items ?? [];
  const headline = front?.headline !== false ? items[0] : undefined;
  const briefs = headline ? items.slice(1) : items;
  return (
    <Arrive>
      <section aria-label="World front page" className="b12-tv">
        <figure className="b12-tvfig">
          <Painting id="fb-room-press" className="b12-tvimg" />
          {headline && lead?.tile && <ScoreBug tile={lead.tile} />}
        </figure>
        <div className="b12-lower">
          {items.length === 0 ? <p className="b12-quiet">A quiet day around the world.</p> : (
            <>
              <time className="b12-date" dateTime={front?.date}>{fmtDayShort(front!.date)}</time>
              {headline && (
                <div className="b12-lead">
                  {lead && lead.crests.length > 0 && <span className="b12-leadc">{lead.crests.map((id) => <CrestPlate key={id} id={id} size={46} />)}</span>}
                  <h2 className="b12-lh"><Words text={headline.text} who={headline.who} /></h2>
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <Moved groups={moved} />
      {briefs.length > 0 && (
        <section aria-labelledby="b12-more-h" className="b12-sec">
          <Heading id="b12-more-h">Also in the world</Heading>
          <ul className="b12-list b12-cards">{briefs.map((item) => <StoryCard key={item.id} item={item} />)}</ul>
        </section>
      )}
      {next && <NextCard next={next} />}
      <div className="b12-tail">
        <WdTicker />
        <Doors label="Explore World">
          <Door icon="list" name="Round-up" value="Every 3 days" line family="world" onClick={() => go('/football/world/roundup')} />
          <Door icon="ground" name="Clubs" value="By division" line family="world" onClick={() => go('/football/world/clubs')} />
          <Door icon="list" name="Awards" value="Season and month" line family="world" onClick={() => go('/football/world/awards')} />
        </Doors>
        {taken && <p aria-label="About the World" className="fb-s">Real squads as of the snapshot taken on {fmtDM(taken, Number(dayOfLogging(Date.now()).slice(0, 4)))}; the world has gone its own way since.</p>}
      </div>
    </Arrive>
  );
}

export function WdHome() {
  const date = useToday();
  const data = useLiveQuery(() => loadWorldFront(date), [date]);
  useEffect(() => { void openWorld(date); }, [date]);
  return data ? <WdHomeView {...data} /> : null;
}
