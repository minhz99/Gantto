// Hình vẽ lại các trang của Supabase, chỉ giữ phần cần bấm. Chữ trên nút lấy đúng theo trang thật.
import type { ReactNode } from 'react';

function Shot({ label, address, children }: { label: string; address: string; children: ReactNode }) {
  return <figure className="shot" role="img" aria-label={label}><div className="shot-url" aria-hidden="true"><i /><i /><i /><span>{address}</span></div><div className="shot-page" aria-hidden="true">{children}</div></figure>;
}
const Box = ({ name, value, hit }: { name: string; value: string; hit?: boolean }) => <div className="shot-field"><span>{name}</span><b className={hit ? 'hit' : ''}>{value}</b></div>;

export const SignUpShot = () => (
  <Shot label="Trang đăng ký của Supabase: điền Email, Password rồi bấm nút Sign up màu xanh" address="supabase.com/dashboard/sign-up">
    <strong>Get started</strong>
    <Box name="Email" value="ban@congty.vn" /><Box name="Password" value="••••••••••" />
    <div className="shot-btn go hit">Sign up</div>
  </Shot>
);
export const NewTokenShot = () => (
  <Shot label="Trang Access Tokens: nút Generate new token màu xanh" address="supabase.com/dashboard/account/tokens">
    <strong>Access Tokens</strong>
    <div className="shot-btn go hit">Generate new token</div>
  </Shot>
);
export const LegacyShot = ({ name, expires }: { name: string; expires: string }) => (
  <Shot label={`Khung Generate token: gõ tên ở ô Name, chọn ${expires} ở ô Expires in, rồi bấm dòng chữ Create legacy token`} address="Generate token">
    <Box name="Name" value={name} hit /><Box name="Expires in" value={`${expires} ▾`} hit />
    <p>Need a token with full access to your account? <u className="hit">Create legacy token</u></p>
  </Shot>
);
export const GenerateShot = () => (
  <Shot label="Góc dưới bên phải: nút Generate token màu xanh" address="Generate token">
    <div className="shot-foot"><span className="shot-btn">Cancel</span><span className="shot-btn go hit">Generate token</span></div>
  </Shot>
);
export const CopyShot = () => (
  <Shot label="Khung Token created: nút Copy nằm cạnh mã" address="Token created">
    <div className="shot-code"><span>sbp_4f7c••••••••••</span><span className="shot-btn hit">Copy</span></div>
  </Shot>
);
export const DeleteShot = () => (
  <Shot label="Danh sách mã: bấm nút ba chấm ở cuối dòng rồi chọn Delete token" address="supabase.com/dashboard/account/tokens">
    <div className="shot-code"><span>cai dat</span><span className="shot-btn hit">⋮</span></div>
    <div className="shot-menu"><span className="hit">Delete token</span></div>
  </Shot>
);
