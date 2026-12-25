import { useEffect, useRef, useState } from 'react';
import { isIdle, touch, usePersonal } from '../personal';
import { backend, logout } from '../store';
import { Field } from '../ui';
import { useSubmit } from './Gate';

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/** Lâu không dùng thì che màn hình và hỏi lại mật khẩu. Biểu mẫu đang nhập dở vẫn còn sau khi mở. */
export function Lock({ name, unsaved }: { name: string; unsaved: boolean }) {
  const { lock } = usePersonal();
  const [locked, setLocked] = useState(isIdle);
  useEffect(() => {
    if (locked || !lock) return;
    let wrote = 0;
    // Máy ngủ dậy thì cử động đầu tiên phải bị xét trước, không được tính là đang dùng.
    const used = () => { if (isIdle()) setLocked(true); else if (Date.now() - wrote > 5000) { wrote = Date.now(); touch(); } };
    used();
    const timer = setInterval(() => { if (isIdle()) setLocked(true); }, 10_000);
    EVENTS.forEach(e => addEventListener(e, used, { capture: true, passive: true }));
    return () => { clearInterval(timer); EVENTS.forEach(e => removeEventListener(e, used, { capture: true })); };
  }, [locked, lock]);
  return locked && <Screen name={name} unsaved={unsaved} onOpen={() => { touch(); setLocked(false); }} />;
}

function Screen({ name, unsaved, onOpen }: { name: string; unsaved: boolean; onOpen: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [password, setPassword] = useState('');
  const { submit, busy, error } = useSubmit(async () => { await (await backend).check(password); onOpen(); });
  const show = () => { if (ref.current && !ref.current.open) ref.current.showModal(); };
  useEffect(show, []);
  return (
    <dialog ref={ref} className="lock" aria-label="Đã khóa" onCancel={e => e.preventDefault()} onClose={show} onKeyDown={e => { if (e.key === 'Escape') e.preventDefault(); }}>
      <form className="body" onSubmit={submit}>
        <h2>{name}</h2>
        <Field label="Mật khẩu"><input required autoFocus type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {error}
        <div className="row"><button className="primary" disabled={busy}>Mở khóa</button><button type="button" disabled={unsaved} onClick={() => void logout()}>Đăng xuất</button></div>
      </form>
    </dialog>
  );
}
