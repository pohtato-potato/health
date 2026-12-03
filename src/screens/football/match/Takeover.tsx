// The full-screen moments of a match. `Takeover` is the replay's screamer and big-night page (boards 9–10). `MomentPage`
// is the live match's wonder save (boards 17 and 23): one shell, a scene on top, then the word, the odds, the score, the
// line, the facts and Carry on. The live goal is GoalDark.tsx (part 6). Pure views: the saver's card comes in as children.
import type { ReactNode } from 'react';
import type { Takeover as Kind } from './Replay';

export function Takeover({ kind, minute, scorer, score, back }: { kind: Kind; minute: number; scorer: string; score: [number, number]; /** The painting behind the word (task 3). */ back?: ReactNode }) {
  return (
    <div className={`fb-takeover t-${kind}`} role="alert">
      {back}
      <div className="fb-field" aria-hidden="true"><i className="bl b1" /><i className="bl b2" /><i className="bl b3" /></div>
      <span className="fb-num tk-min">{minute}’</span>
      <b className="tk-word">{kind === 'screamer' ? 'SCREAMER' : 'GOAL'}</b>
      <span className="tk-who">{scorer}</span>
      <span className="fb-num tk-score">{score[0]}–{score[1]}</span>
    </div>
  );
}

/** Home first, as it stands after the moment. */
export interface MomentScore { home: string; away: string; n: [number, number] }

/** The shell every live moment shares: it covers the whole screen, tab bar included, its one button at the foot. */
export function MomentPage({ className, minute, fixture, scene, word, odds, score, still, line, facts, back, onOn }: {
  className: string;
  /** The moment's painting, behind everything (task 3). */
  back?: ReactNode;
  minute: number;
  /** "Brabo v Harbour Town", home first. */
  fixture: string;
  scene: ReactNode;
  word: string;
  odds?: { pct: number; words: string };
  score: MomentScore;
  /** A save leaves the score as it was: the label says "Still". */
  still?: boolean;
  line?: string;
  facts: string[];
  onOn: () => void;
}) {
  return (
    <div className={`ws-page ${className}`} role="alert">
      {back}
      <span className="ws-min">{minute}′ · {fixture}</span>
      {scene}
      <b className="ws-word">{word}</b>
      {odds && <p className="ws-odds"><b>{odds.pct}%</b><span>{odds.words}</span></p>}
      <p className="ws-score" aria-label={`${still ? 'Still ' : ''}${score.home} ${score.n[0]}, ${score.away} ${score.n[1]}`}><b>{score.n[0]}</b><span aria-hidden="true">–</span><b>{score.n[1]}</b></p>
      {line && <p className="ws-line">{line}</p>}
      {facts.length > 0 && <ul className="ws-facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
      <button type="button" className="ws-go" onClick={onOn}>Carry on</button>
    </div>
  );
}
