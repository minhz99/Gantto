// Chỉ có trong bản xem thử theo tài khoản: chuyển giữa các tài khoản trên cùng một bộ dữ liệu giả.
import '../setup.css';
import { ACCOUNTS, signIn } from '../demo';
import { connect, useStore } from '../store';
import { Gate } from './Gate';

export function Demo() {
  const { user } = useStore();
  const pick = (id: string) => { signIn(id); void connect(); };
  return (
    <>
      <div className="preview-bar" role="group" aria-label="Xem bằng tài khoản">
        <span>Xem bằng tài khoản</span>
        {ACCOUNTS.map(a => (
          <button key={a.user.id} type="button" aria-pressed={a.user.id === user?.id} onClick={() => pick(a.user.id)}>{a.label}</button>
        ))}
      </div>
      <Gate key={user?.id} />
    </>
  );
}
