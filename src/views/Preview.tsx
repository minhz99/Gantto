// Chỉ có trong bản xem thử trên web: thêm nút đi thử luồng cài cho công ty mới.
import { useState } from 'react';
import { App } from '../App';
import { NewCompany } from './NewCompany';

export function Preview() {
  const [setup, setSetup] = useState(location.hash === '#cai-cong-ty-moi');
  const leave = () => { location.hash = ''; setSetup(false); };
  if (setup) return (
    <>
      <div className="preview-bar"><span>Bản xem thử, không tạo gì thật.</span><button type="button" onClick={leave}>Về phần mềm</button></div>
      <NewCompany onBack={leave} onDone={leave} />
    </>
  );
  return <><App /><button type="button" className="preview-tag" onClick={() => setSetup(true)}>Xem thử cài cho công ty mới</button></>;
}
