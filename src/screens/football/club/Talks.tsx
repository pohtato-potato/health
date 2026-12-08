import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { dayOfLogging } from '../../../domain/dates';
import { REPLY_LABEL, SPONSOR_HIT, SPONSOR_LABEL, SPONSOR_MISS, SPONSOR_OPEN } from '../../../football/content/desk';
import { ROUNDS, type LoanPush, type LoanTerms, type SignTerms, type SponsorPush } from '../../../football/market/market';
import { SPONSOR_PREFIX, type LoanRound, type SponsorRound } from '../../../football/market/talks';
import { euros } from '../../../football/money';
import { loadLoanRound, loadSponsorRound, noteLoanLeadOpened, tapLoanReply, tapSponsorReply, useSponsorOffersSeen } from '../../../football/store/market';
import { useSave } from '../../../football/store/hooks';
import type { FbSave } from '../../../football/store/tables';
import { talkLine } from '../../../football/look/talks';
import { UNATTACHED } from '../../../football/world/loans';
import { Panel } from '../../../ui/kit/Kit';
import { NameLink } from '../b12/NameLink';
import { Said, MoodMeter, TalkTable } from '../b12/club/Table';
import { FootballHome } from '../FootballHome';
import { SigningView } from '../moments/Signing';
import { GOLD, Note } from './Bits';

type Reply = SponsorRound['options'][number]['reply'];
type LastRound = Awaited<ReturnType<typeof tapSponsorReply>>;

function termsText(t: SponsorRound['state']['terms']): string {
  return `${euros(t.perSeason)} a season for ${t.seasons} ${t.seasons === 1 ? 'season' : 'seasons'}${t.bonus ? ` · ${euros(t.bonus)} on signing` : ''}`;
}

export function TalksView({ model, onReply, busy, last }: { model: SponsorRound; onReply?: (reply: Reply) => void; busy?: boolean; last?: LastRound }) {
  const { offer, state, options } = model;
  const prior = last?.row.e;
  const reaction = prior && prior.reply !== 'agree' && prior.reply !== 'walk'
    ? (prior.hit ? SPONSOR_HIT : SPONSOR_MISS)[prior.reply as SponsorPush]
    : SPONSOR_OPEN.replace('{brand}', () => offer.brand);
  return (
    <>
      <h2 className="k-title">Round {state.round} of {ROUNDS}</h2>
      <Panel ink={GOLD}>
        <b>{offer.brand}</b>
        <p className="km-say">{reaction}</p>
        <span>{termsText(state.terms)}</span>
      </Panel>
      <div className="kb-rows" role="group" aria-label="Your reply">
        {options.map((o) => (
          <button key={o.reply} type="button" className="k-panel k-tap" disabled={busy} onClick={() => onReply?.(o.reply)}>
            <span className="k-row">
              <b>{o.reply === 'walk' ? 'Walk away' : SPONSOR_LABEL[o.reply as keyof typeof SPONSOR_LABEL]}</b>
              {o.reply !== 'agree' && o.reply !== 'walk' && <b className="k-num">{o.pct}%</b>}
            </span>
            {o.reply !== 'agree' && o.reply !== 'walk' && o.terms.kind === 'sponsor' && <span className="k-q">{termsText(o.terms)}</span>}
            {o.edges.length > 0 && <span className="k-q">{o.edges.map(({ why, d }) => `${why} ${d > 0 ? '+' : '−'}${Math.abs(d)}`).join(' · ')}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

const loanTerms = (t: LoanTerms | SignTerms) => t.kind === 'sign'
  ? `${euros(t.fee)} transfer fee`
  : `${t.days} days · ${t.world ? 'Free loan' : euros(t.fee)} · ${t.promise ? 'Starts every match' : 'No promise of minutes'}`;

export function LoanTalksView({ model, onReply, busy, last, save }: { model: LoanRound; onReply: (reply: Reply) => void; busy: boolean; last?: LastRound; save?: Pick<FbSave, 'master' | 'lastPlayed'> }) {
  const { name, who, state, options } = model;
  const signing = state.terms.kind === 'sign';
  // The club comes from the talk's own lead, never from guessing at its id: a free agent has no crest and no link.
  const club = model.club && model.club !== UNATTACHED ? model.club : undefined;
  const from = club ? <NameLink kind="club" id={club}>{who}</NameLink> : 'Free agent';
  const across = club ? who : 'Free agent';
  const line = talkLine({ save, club, talk: state.talk, round: state.round, mood: state.mood, lastHit: last?.row.e.hit });
  return (
    <div className="b12-tk">
      <TalkTable club={club} who={across} />
      <h2 className="b12-tk-round">Round {state.round} of {ROUNDS}</h2>
      <section className="b12-tk-terms" aria-label="The terms">
        <b>{signing ? (club ? <>Sign {name} from {from}</> : <>Sign {name}, a free agent</>) : <>{name} on loan from {from}</>}</b>
        <p>{loanTerms(state.terms)}</p>
      </section>
      <Said club={club} who={across} line={line} />
      {last && <Note>{last.row.e.hit ? 'They agreed to your push.' : 'They turned down your push. The terms stand.'}</Note>}
      <MoodMeter mood={state.mood} who={across} />
      <div className="b12-tk-replies" role="group" aria-label="Your reply">
        {options.map((o) => {
          const push = o.reply !== 'agree' && o.reply !== 'walk';
          const label = o.reply === 'walk' ? 'Walk away' : o.reply === 'agree' ? (signing ? 'Sign for good' : 'Accept loan')
            : REPLY_LABEL[o.reply as LoanPush].replace('{days}', String(o.terms.kind === 'loan' ? o.terms.days : ''));
          return (
            <button key={o.reply} type="button" className="b12-reply" disabled={busy || !o.ok} onClick={() => onReply(o.reply)}>
              <span className="b12-reply-top"><b>{label}</b>{push && <b className="b12-reply-pct">{o.pct}%</b>}</span>
              {o.reply === 'agree' && <span className="b12-reply-sub">{o.why ?? (signing ? 'Pay from the club budget.' : 'The player arrives at the next 4 am.')}</span>}
              {push && o.terms.kind !== 'sponsor' && <span className="b12-reply-sub">{loanTerms(o.terms)}</span>}
              {o.edges.length > 0 && <span className="b12-reply-sub">{o.edges.map(({ why, d }) => `${why} ${d > 0 ? '+' : '−'}${Math.abs(d)}`).join(' · ')}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TalksRoute({ talk }: { talk: string }) {
  const date = dayOfLogging(Date.now());
  const save = useSave();
  const sponsor = talk.startsWith(SPONSOR_PREFIX);
  useSponsorOffersSeen(sponsor ? save : undefined, date, talk);
  const loaded = useLiveQuery(async () => ({ model: await (sponsor ? loadSponsorRound(talk, date) : loadLoanRound(talk, date)) }), [sponsor, talk, date]);
  const model = loaded?.model;
  const loanOpen = !sponsor && Boolean(model);
  useEffect(() => {
    if (loanOpen) void noteLoanLeadOpened(talk, date);
  }, [loanOpen, talk, date]);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<LastRound>();
  const [error, setError] = useState('');
  const result = last?.row.e;
  const replyTo = async (reply: Reply) => {
    if (!model || busy) return;
    setBusy(true);
    setError('');
    try {
      const today = dayOfLogging(Date.now());
      const played = await ('offer' in model ? tapSponsorReply(model, reply, today) : tapLoanReply(model, reply, today));
      if (played) setLast(played);
      else setError('The offer changed. Check the terms and try again.');
    } catch {
      setError('The reply could not be saved. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <FootballHome section="club" inner={sponsor ? { title: 'Sponsor talks', back: 'Deals', to: '/football/club', params: { view: 'deals' } }
      : { title: talk.startsWith('sign:') ? 'Signing talks' : 'Loan talks', back: 'Market', to: '/football/market' }}>
      <div className="k-page">
        {sponsor && result?.end === 'deal' && save?.signed && <SigningView save={save} />}
        {result?.end ? <Note>{result.terms.kind === 'loan' && result.end === 'deal' ? 'Loan agreed. The player arrives at the next 4 am.' : last?.news?.text ?? 'You walked away.'}</Note>
          : model ? ('offer' in model
            ? <TalksView model={model} last={last} busy={busy} onReply={(reply) => void replyTo(reply)} />
            : <LoanTalksView model={model} last={last} busy={busy} save={save ?? undefined} onReply={(reply) => void replyTo(reply)} />)
          : loaded && <Note>This offer is closed.</Note>}
        {error && <p role="status">{error}</p>}
      </div>
    </FootballHome>
  );
}
