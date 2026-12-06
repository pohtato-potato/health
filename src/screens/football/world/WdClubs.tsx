import { useLiveQuery } from 'dexie-react-hooks';
import { loadWorldDivisions, type WorldDivision } from '../../../football/world/desk';
import { Panel, Sect } from '../../../ui/kit/Kit';

export function WdClubsView({ divisions }: { divisions: WorldDivision[] }) {
  return (
    <>
      {divisions.map((division) => (
        <section key={division.tier}>
          <Sect>{division.name}</Sect>
          <Panel flat ink={`var(--fb-t${division.tier})`}>
            <ul className="wd-clubs">
              {division.clubs.map((club) => (
                <li key={club.id}>
                  <a href={`#/football/club-page?id=${encodeURIComponent(club.id)}&from=world`}>{club.name}</a>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ))}
    </>
  );
}

export function WdClubs() {
  const divisions = useLiveQuery(loadWorldDivisions, []);
  return divisions ? <WdClubsView divisions={divisions} /> : null;
}
