import { clubById } from '../../../football/data/load';
import { dayOfLogging } from '../../../domain/dates';
import { recallLoanOut, setNoLoan } from '../../../football/store/globe';
import { useSave } from '../../../football/store/hooks';
import { on3a } from '../../../football/store/switch3a';
import { Action, Panel } from '../../../ui/kit/Kit';
import { NameLink } from '../b12/NameLink';

export function LoanOutControls({ player }: { player: { id: string; noLoan?: boolean } }) {
  const save = useSave();
  const date = dayOfLogging(Date.now());
  if (!save || !on3a(save, date)) return null;
  const stay = save.globe?.loanOuts?.find((s) => s.habitId === player.id && s.from <= date && s.until >= date);
  return (
    <Panel>
      <label>
        <input type="checkbox" checked={Boolean(player.noLoan)} onChange={(e) => void setNoLoan(player.id, e.currentTarget.checked)} /> No loans
      </label>
      {stay && (
        <>
          <span className="k-q">On loan at <NameLink kind="club" id={stay.clubId}>{clubById(stay.clubId).name}</NameLink></span>
          {stay.recallOn ? <span className="k-q">Recall requested</span>
            : <Action quiet onClick={() => void recallLoanOut(player.id, date)}>Recall</Action>}
        </>
      )}
    </Panel>
  );
}

