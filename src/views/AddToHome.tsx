import { useState } from 'react';
import { install, installed, useOffer, wayOf } from '../addtohome';
import { Modal } from '../ui';

const APP_STEPS = {
  ios: [<>Bấm nút <b>Chia sẻ</b> của Safari</>, <>Chọn <b>Thêm vào MH chính</b></>, <>Mở ứng dụng vừa tạo, quét mã QR trong Gantto lần nữa</>],
  android: [<>Mở menu <b>⋮</b> của trình duyệt</>, <>Chọn <b>Thêm vào màn hình chính</b></>],
  desktop: [<>Mở menu <b>⋮</b> của trình duyệt</>, <>Chọn <b>Cài đặt trang này dưới dạng ứng dụng</b></>],
  inside: [<>Mở menu của ứng dụng này, chọn <b>Mở bằng trình duyệt</b></>, <>Bấm <b>Tạo ứng dụng</b> ở đó</>],
};

export function AddToHome() {
  const offer = useOffer(), [open, setOpen] = useState(false);
  if (installed()) return null;
  return (
    <>
      <button type="button" onClick={() => { if (offer) void install(offer).catch(() => {}); else setOpen(true); }}>Tạo ứng dụng</button>
      {open && <Modal title="Tạo ứng dụng" onClose={() => setOpen(false)}><ol className="body add-steps-list">{APP_STEPS[wayOf(navigator.userAgent)].map((x, i) => <li key={i}>{x}</li>)}</ol></Modal>}
    </>
  );
}
