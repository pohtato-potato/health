// The score bug in the corner (art-led redesign, part 6; board 3's 5b): both crests on a dark plate, the score, the minute.
// It never moves. On a goal the scorer's digit drops in heavily, the old one leaving (`drop`); the aria label always
// carries the score as it stands after the goal. Names live in the label only, so the bug stays small over a painting.
import type { BugSide } from './Broadcast';

/** The side whose digit drops (0 is the left one) and the number it drops from. */
export interface BugDrop { side: 0 | 1; from: number }

function Digit({ s, drop }: { s: BugSide; drop?: number }) {
  const cls = `mx-n fig${s.ours ? ' us' : ''}`;
  if (drop === undefined) return <b className={cls}>{s.n}</b>;
  return <b className={`${cls} mx-dropn`}><i className="mx-old" aria-hidden="true">{drop}</i><i className="mx-new">{s.n}</i></b>;
}

/** `label` stands in for the minute (Half-time); `big` is the larger plate Half-time sits on. */
export function CornerBug({ sides, minute, drop, label, big }: { sides: [BugSide, BugSide]; minute: number; drop?: BugDrop; label?: string; big?: boolean }) {
  const [a, b] = sides;
  return (
    <div className={`mx-bug${big ? ' mx-big' : ''}`} role="group" aria-label={`${a.name} ${a.n}, ${b.name} ${b.n}, ${minute} minutes`}>
      <span className="mx-bc" aria-hidden="true" dangerouslySetInnerHTML={{ __html: a.crest }} />
      <span className="mx-sc">
        <Digit s={a} drop={drop?.side === 0 ? drop.from : undefined} />
        <span className="mx-dash fig" aria-hidden="true">–</span>
        <Digit s={b} drop={drop?.side === 1 ? drop.from : undefined} />
      </span>
      <span className="mx-bc" aria-hidden="true" dangerouslySetInnerHTML={{ __html: b.crest }} />
      <b className="mx-min fig">{label ?? `${minute}′`}</b>
    </div>
  );
}
