import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { dayOfLogging } from '../../../domain/dates';
import { SPONSOR_HIT, SPONSOR_LABEL, SPONSOR_MISS, SPONSOR_OPEN } from '../../../football/content/desk';
import { ROUNDS, type SponsorPush } from '../../../football/market/market';
import type { SponsorRound } from '../../../football/market/talks';
import { euros } from '../../../football/money';
import { loadSponsorRound, tapSponsorReply, useSponsorOffersSeen } from '../../../football/store/market';
import { useSave } from '../../../football/store/hooks';
import { Panel } from '../../../ui/kit/Kit';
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

export function TalksRoute({ talk }: { talk: string }) {
  const date = dayOfLogging(Date.now());
  const save = useSave();
  useSponsorOffersSeen(save, date, talk);
  const loaded = useLiveQuery(async () => ({ model: await loadSponsorRound(talk, date) }), [talk, date]);
  const model = loaded?.model;
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<LastRound>();
  const [error, setError] = useState('');
  const result = last?.row.e;
  const replyTo = async (reply: Reply) => {
    if (!model || busy) return;
    setBusy(true);
    setError('');
    try {
      const played = await tapSponsorReply(model, reply, dayOfLogging(Date.now()));
      if (played) setLast(played);
      else setError('The offer changed. Check the terms and try again.');
    } catch {
      setError('The reply could not be saved. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <FootballHome section="club" inner={{ title: 'Sponsor talks', back: 'Deals', to: '/football/club', params: { view: 'deals' } }}>
      <div className="k-page">
        {result?.end === 'deal' && save?.signed && <SigningView save={save} />}
        {result?.end ? <Note>{last?.news?.text ?? 'You walked away.'}</Note>
          : model ? <TalksView model={model} last={last} busy={busy} onReply={(reply) => void replyTo(reply)} />
          : loaded && <Note>This offer is closed.</Note>}
        {error && <p role="status">{error}</p>}
      </div>
    </FootballHome>
  );
}
