import { clubById } from '../../../football/data/load';
import { dayOfLogging } from '../../../domain/dates';
import { recallLoanOut, setNoLoan } from '../../../football/store/globe';
import { useSave } from '../../../football/store/hooks';
import { on3a } from '../../../football/store/switch3a';
import { Switch } from '../../../ui/controls';
import { CrestPlate } from '../b12/Parts';
import { NameLink } from '../b12/NameLink';

/** The "No loans" row and, while he is out, where he is. Plain rows with no box of their own: they sit inside the card around them. */
export function LoanOutView({ player, stay, onNoLoan, onRecall }: {
  player: { id: string; noLoan?: boolean };
  stay?: { clubId: string; recallOn?: string };
  onNoLoan: (on: boolean) => void;
  onRecall: () => void;
}) {
  return (
    <div className="b12-loan">
      <label className="b12-loan-row">
        <span><b>No loans</b><small>Other clubs can't borrow this player.</small></span>
        <Switch checked={Boolean(player.noLoan)} onChange={onNoLoan} label="No loans" />
      </label>
      {stay && (
        <div className="b12-loan-out">
          <CrestPlate id={stay.clubId} size={46} />
          <span className="b12-loan-at">On loan at <NameLink kind="club" id={stay.clubId}>{clubById(stay.clubId).name}</NameLink></span>
          {stay.recallOn ? <b className="b12-loan-req">Recall requested</b>
            : <button type="button" className="b12-btn b12-btn-quiet b12-loan-btn" onClick={onRecall}>Recall</button>}
        </div>
      )}
    </div>
  );
}

export function LoanOutControls({ player }: { player: { id: string; noLoan?: boolean } }) {
  const save = useSave();
  const date = dayOfLogging(Date.now());
  if (!save || !on3a(save, date)) return null;
  const stay = save.globe?.loanOuts?.find((s) => s.habitId === player.id && s.from <= date && s.until >= date);
  return <LoanOutView player={player} stay={stay} onNoLoan={(on) => void setNoLoan(player.id, on)} onRecall={() => void recallLoanOut(player.id, date)} />;
}
