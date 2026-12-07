import type { CSSProperties } from 'react';
import { addDays } from '../../../../domain/dates';
import { fmtDayMonth } from '../../../../domain/format';
import { kitVars } from '../../../../football/look/colours';
import { goalsInWords, winWords, type Highlight } from '../../../../football/look/worldHighlights';
import { pipLanes, pipLeft, scorerLines, type Tile, type TileGoal } from '../../../../football/look/worldTiles';
import { NameLink } from '../NameLink';
import { CrestPlate } from '../Parts';
import { nameOf } from './Bits';

/** The round-up's parts: highlights in words, and a tile per result. */

/** "3 to 5 Dec" for an issue dated the 5th (three days: the 3rd, 4th and 5th); across a month "30 Nov to 2 Dec". */
export function rangeLabel(date: string): string {
  const from = addDays(date, -2);
  return from.slice(0, 7) === date.slice(0, 7) ? `${Number(from.slice(8))} to ${fmtDayMonth(date)}` : `${fmtDayMonth(from)} to ${fmtDayMonth(date)}`;
}

const fixtureWords = (t: { home: string; away: string; score: [number, number] }) =>
  <><NameLink kind="club" id={t.home}>{nameOf(t.home)}</NameLink> {t.score[0]}–{t.score[1]} <NameLink kind="club" id={t.away}>{nameOf(t.away)}</NameLink></>;

/** The highlights that exist, each a card on the winning club's colour. */
export function Highlights({ list }: { list: Highlight[] }) {
  if (!list.length) return null;
  return (
    <ul className="b12-list b12-blocks" aria-label="Highlights">
      {list.map((h) => (
        <li key={h.kind} className="b12-blk" style={kitVars(h.club)}>
          <CrestPlate id={h.club} size={46} />
          {h.kind === 'hat-trick' ? (
            <div>
              <b>{h.link ? <NameLink kind={h.link.kind} id={h.link.id}>{h.name}</NameLink> : h.name}, {goalsInWords(h.goals)} goals</b>
              <span>{h.goals === 3 ? 'A hat-trick' : 'More than a hat-trick'} for {nameOf(h.club)}: {fixtureWords(h.match)}.</span>
            </div>
          ) : (
            <div>
              <b>{winWords(h.kind, h.by)}</b>
              <span>{fixtureWords(h.match)}.</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

const LANE = 16; // px: a pip (14) and its gap
const AIR = 4; // px between the line and the nearest pip

/** The 90 minutes as a line: home goals above it, away goals below, a pip each; pips close together stack. */
function Line90({ tile }: { tile: Tile }) {
  const side = (s: 0 | 1) => {
    const goals = tile.goals.filter((g) => g.side === s);
    const lanes = pipLanes(goals.map((g) => g.minute));
    return { goals, lanes, height: Math.max(1, ...lanes.map((l) => l + 1)) * LANE + AIR };
  };
  const rows = [side(0), side(1)] as const;
  const club = [tile.home, tile.away];
  const pip = (g: TileGoal, lane: number, s: 0 | 1, i: number) => {
    const style: CSSProperties = { ...kitVars(club[s]), left: `${pipLeft(g.minute)}%`, [s === 0 ? 'bottom' : 'top']: lane * LANE + AIR };
    return <i key={i} className={`b12-pip ${s === 0 ? 'b12-pip-h' : 'b12-pip-a'}`} style={style} />;
  };
  return (
    <div className="b12-90" aria-hidden="true">
      <div className="b12-90s" style={{ height: rows[0].height }}>{rows[0].goals.map((g, i) => pip(g, rows[0].lanes[i], 0, i))}</div>
      <div className="b12-90ax" />
      <div className="b12-90s" style={{ height: rows[1].height }}>{rows[1].goals.map((g, i) => pip(g, rows[1].lanes[i], 1, i))}</div>
      <div className="b12-90t"><span>0′</span><span>45′</span><span>90′</span></div>
    </div>
  );
}

function Scorers({ tile, side }: { tile: Tile; side: 0 | 1 }) {
  const lines = scorerLines(tile.goals, side);
  return (
    <ul className="b12-sc">
      {lines.map((l, i) => (
        <li key={i}>
          {l.link ? <NameLink kind={l.link.kind} id={l.link.id}>{l.name}</NameLink> : l.name}
          {l.own && <span className="b12-og"> (own goal)</span>}
          <span className="b12-mins"> {l.minutes.map((m) => `${m}′`).join(' ')}</span>
        </li>
      ))}
      {lines.length === 0 && tile.score[side] === 0 && <li className="b12-none">No goals</li>}
    </ul>
  );
}

/** A result: the two clubs split in their colours, the score between, and (when scorers are on record) the 90 minutes. */
export function ResultTile({ tile }: { tile: Tile }) {
  const half = (id: string) => (
    <div className="b12-th" style={kitVars(id)}>
      <NameLink kind="club" id={id} className="b12-tha"><CrestPlate id={id} size={46} /><b>{nameOf(id)}</b></NameLink>
    </div>
  );
  return (
    <article className="b12-tile" aria-label={`${nameOf(tile.home)} ${tile.score[0]}, ${nameOf(tile.away)} ${tile.score[1]}`}>
      <div className="b12-tsplit">
        {half(tile.home)}
        <div className="b12-tsc"><b>{tile.score[0]}</b><i>FT</i><b>{tile.score[1]}</b></div>
        {half(tile.away)}
      </div>
      {tile.goals.length > 0 && (
        <>
          <Line90 tile={tile} />
          <div className="b12-tsl"><Scorers tile={tile} side={0} /><Scorers tile={tile} side={1} /></div>
        </>
      )}
    </article>
  );
}
