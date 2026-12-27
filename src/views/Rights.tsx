import { RIGHTS } from '../settings';
import type { Right } from '../types';

const ALL = Object.keys(RIGHTS) as Right[];
/** Bảng quyền: mỗi vai trò một dòng, mỗi việc một cột. */
export function Rights({ rows, off, onChange }: { rows: { key: string; name: string; can: Right[] }[]; off?: boolean; onChange: (key: string, can: Right[]) => void }) {
  return (
    <div className="scroll"><table className="rights">
      <thead><tr><th scope="col">Vai trò</th>{ALL.map(k => <th scope="col" key={k}>{RIGHTS[k]}</th>)}</tr></thead>
      <tbody>{rows.map(x => (
        <tr key={x.key}><th scope="row">{x.name || '…'}</th>{ALL.map(k => (
          <td key={k}><label><input type="checkbox" aria-label={`${x.name}: ${RIGHTS[k]}`} disabled={off} checked={x.can.includes(k)}
            onChange={e => onChange(x.key, ALL.filter(y => (y === k ? e.target.checked : x.can.includes(y))))} /></label></td>
        ))}</tr>
      ))}</tbody>
    </table></div>
  );
}
