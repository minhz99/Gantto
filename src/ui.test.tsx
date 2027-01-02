// @vitest-environment happy-dom
import { act, useState, type ReactNode } from 'react';
import { afterEach, assert, test, vi } from 'vitest';
import { useToday } from './day';
import { askFirst, dropMenu, MenuHost } from './menu';
import { button, buttons, click, clickAgain, field, focused, press, show, type } from './testui';
import { ColorPick, Copy, DateInput, DeleteButton, dropRow, Field, Modal, tabKeys, Toast, useNowShown } from './ui';

afterEach(() => { vi.useRealTimers(); });

/** Một nút mở hộp thoại có một ô chữ, một ô ngày. */
function Page({ guard, dirty, onClosed = () => {} }: { guard?: boolean; dirty?: boolean; onClosed?: () => void }) {
  const [open, setOpen] = useState(false), [day, setDay] = useState('2026-12-30');
  return <>
    <button type="button" onClick={() => setOpen(true)}>Mở</button>
    {open && <Modal title="Thử" guard={guard} dirty={dirty} onClose={() => { setOpen(false); onClosed(); }}>
      <input aria-label="Ghi chú" />
      <DateInput label="Ngày" value={day} onChange={setDay} />
    </Modal>}
  </>;
}
const open = () => !!document.querySelector('dialog');

test('đóng hộp thoại thì con trỏ về nút đã mở nó', () => {
  show(<Page guard />);
  click(button('Mở'));
  field('Ghi chú').focus();
  press('Escape');
  assert.deepEqual([open(), focused()], [false, 'Mở']);
  click(button('Mở'));
  click(button('Đóng'));
  assert.deepEqual([open(), focused()], [false, 'Mở']);
});

test('bấm đúp nút làm đóng hộp thoại: cú thứ hai không trúng thứ nằm bên dưới, cú bấm sau đó thì vẫn ăn', () => {
  const under = vi.fn();
  function Save() { const [open, setOpen] = useState(true); return <><button type="button" onClick={under}>Ô ngày</button>{open && <Modal title="Thử" onClose={() => {}}><button type="button" onClick={() => setOpen(false)}>Lưu</button></Modal>}</>; }
  show(<Save />);
  click(button('Lưu'));
  clickAgain(button('Ô ngày'));
  assert.lengthOf(under.mock.calls, 0);
  click(button('Ô ngày'));
  assert.lengthOf(under.mock.calls, 1);
});

test('bấm đúp thứ mở hộp thoại: cú thứ hai không trúng ô trong hộp vừa mở, cú bấm sau đó thì vẫn ăn', () => {
  function Trip() { const [open, setOpen] = useState(false); return <><button type="button" onClick={() => setOpen(true)}>Chuyến</button>{open && <Modal title="Thử" onClose={() => {}}><label><input type="checkbox" aria-label="Người đi" />Người đi</label></Modal>}</>; }
  show(<Trip />);
  click(button('Chuyến'));
  const tick = field('Người đi');
  clickAgain(tick);
  assert.isFalse(tick.checked);
  clickAgain(tick);
  assert.isFalse(tick.checked, 'bấm ba cú liền');
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 2 });
  act(() => { tick.dispatchEvent(down); });
  assert.isTrue(down.defaultPrevented, 'danh sách chọn không được mở ra lúc nhấn xuống');
  click(tick);
  assert.isTrue(tick.checked);
});

test('hộp thoại đóng mà con trỏ đã đi chỗ khác thì không kéo về', () => {
  const other = document.body.appendChild(document.createElement('input'));
  other.setAttribute('aria-label', 'Ô khác');
  show(<Page onClosed={() => other.focus()} />);
  click(button('Mở'));
  click(button('Đóng'));
  assert.equal(focused(), 'Ô khác');
});

test('đã gõ mà đóng thì hỏi lại, sửa tiếp thì về đúng ô đang gõ', () => {
  const closed = vi.fn();
  show(<Page guard onClosed={closed} />);
  click(button('Mở'));
  type(field('Ghi chú'), 'abc');
  press('Escape');
  assert.deepEqual([open(), focused()], [true, 'Sửa tiếp']);
  click(button('Sửa tiếp'));
  assert.deepEqual([focused(), field('Ghi chú').value], ['Ghi chú', 'abc']);
  click(button('Đóng'));
  click(button('Sửa tiếp'));
  assert.equal(focused(), 'Đóng', 'hỏi từ nút Đóng thì về nút Đóng');
  assert.equal(closed.mock.calls.length, 0);
  click(button('Đóng'));
  click(button('Bỏ thay đổi'));
  assert.deepEqual([open(), closed.mock.calls.length], [false, 1]);
});

test('thay đổi không qua ô nhập cũng được hỏi lại, chưa đổi gì hoặc không có gì để mất thì đóng luôn', () => {
  const kept = (ui: ReactNode, before = () => {}) => {
    const draw = show(ui);
    click(button('Mở'));
    before();
    click(button('Đóng'));
    const still = open();
    draw(null);
    return still;
  };
  assert.equal(kept(<Page guard dirty />), true);
  assert.equal(kept(<Page guard />), false);
  assert.equal(kept(<Page />, () => type(field('Ghi chú'), 'abc')), false);
});

test('Esc trên lịch chỉ đóng lịch, không đóng hộp thoại', () => {
  show(<Page guard />);
  click(button('Mở'));
  click(button('Chọn trên lịch'));
  assert.ok(document.querySelector('.cal'));
  press('Escape');
  assert.deepEqual([!!document.querySelector('.cal'), open(), focused()], [false, true, 'Ngày']);
  press('Escape');
  assert.equal(open(), false);
});

test('đi khỏi ô ngày hoặc ô màu bằng bàn phím thì lịch và bảng màu đóng, không che ô đang đứng', () => {
  function Form() { const [day, setDay] = useState('2026-12-30'), [color, setColor] = useState(1); return <><DateInput label="Từ ngày" value={day} onChange={setDay} /><ColorPick label="Màu" value={color} onChange={setColor} /><input aria-label="Ô kế tiếp" /></>; }
  show(<Form />);
  const next = field('Ô kế tiếp'), open = () => document.querySelectorAll('.cal, .palette').length;
  for (const opener of [button('Chọn trên lịch'), document.querySelector<HTMLElement>('.color-pick button')!]) {
    click(opener);
    assert.equal(open(), 1);
    act(() => next.focus());
    assert.equal(open(), 0);
  }
});

test('chọn ngày trên lịch thì ghi đúng ngày và về lại ô ngày', () => {
  show(<Page guard />);
  click(button('Mở'));
  click(button('Chọn trên lịch'));
  click(button('Tháng sau'));
  assert.equal(document.querySelector('.cal b')!.textContent, 'Tháng 1/2027');
  click(button('5'));
  assert.deepEqual([field('Ngày').value, !!document.querySelector('.cal'), focused()], ['05/01/2027', false, 'Ngày']);
  press('Escape');
});

test('lịch đứng ngay dưới ô ngày, hết chỗ thì đứng phía trên hoặc lùi vào, không bao giờ ra ngoài cửa sổ', () => {
  const rect = (x: number, y: number, width: number, height: number) => new DOMRect(x, y, width, height);
  let at = rect(0, 0, 0, 0);
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return this.classList.contains('cal') ? rect(0, 0, 252, 290) : at; });
  const draw = show(null), stood = (x: number, y: number) => {
    at = rect(x, y, 136, 38);
    draw(<DateInput label="Ngày" value="2026-12-30" onChange={() => {}} />);
    click(button('Chọn trên lịch'));
    const { left, top } = document.querySelector<HTMLElement>('.cal')!.style;
    draw(null);
    return [parseInt(left), parseInt(top)];
  };
  assert.deepEqual(stood(100, 100), [100, 142]);
  assert.deepEqual(stood(innerWidth - 150, 100), [innerWidth - 260, 142], 'sát mép phải');
  assert.deepEqual(stood(100, innerHeight - 100), [100, innerHeight - 394], 'sát mép dưới');
  spy.mockRestore();
});

test('ô ngày: gõ đủ năm thì ghi ngay, sai ngày hoặc trước mốc cho phép thì báo tại ô', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9) });
  const set = vi.fn();
  show(<DateInput label="Ngày" value="" min="2026-12-01" onChange={set} />);
  const at = field('Ngày');
  type(at, '31/12/2026');
  assert.deepEqual([set.mock.calls, at.validationMessage, at.getAttribute('aria-invalid')], [[['2026-12-31']], '', null]);
  type(at, '31/02/2026');
  assert.deepEqual([set.mock.calls.length, at.validationMessage, at.getAttribute('aria-invalid')], [1, 'Ngày không đúng', 'true']);
  type(at, '30/11/2026');
  assert.equal(at.validationMessage, 'Phải từ 01/12/2026');
});

test('ô ngày: gõ liền không dấu thì đủ tám số mới ghi, đừng hiểu 2012 là ngày 20 tháng 12 của năm nay', () => {
  vi.useFakeTimers({ now: new Date(2027, 0, 2, 9) });
  const set = vi.fn(), at = () => field('Ngày');
  show(<DateInput label="Ngày" value="2026-12-18" onChange={set} />);
  for (const x of ['2012', '201220', '20122026']) type(at(), x);
  assert.deepEqual(set.mock.calls, [['2026-12-20']]);
  type(at(), '2112');
  act(() => { at().focus(); at().blur(); });
  assert.deepEqual(set.mock.calls.slice(1), [['2027-12-21']], 'gõ tắt thì rời ô mới ghi');
});

test('ô ngày: đang có chữ gõ sai mà ngày được đặt từ chỗ khác thì hiện ngày mới', () => {
  const draw = show(<DateInput label="Ngày" value="2026-12-18" onChange={() => {}} />), at = field('Ngày');
  type(at, '31/2/2027');
  assert.deepEqual([at.value, at.validationMessage], ['31/2/2027', 'Ngày không đúng']);
  draw(<DateInput label="Ngày" value="2027-02-16" onChange={() => {}} />);
  assert.deepEqual([at.value, at.validationMessage], ['16/02/2027', '']);
});

test('ô ngày có ngày muộn nhất: gõ quá thì báo, trên lịch thì không bấm được', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9) });
  show(<DateInput label="Ngày" value="2026-12-29" max="2026-12-30" onChange={() => {}} />);
  click(button('Chọn trên lịch'));
  assert.deepEqual([button('29').disabled, button('30').disabled, button('31').disabled], [false, false, true]);
  type(field('Ngày'), '31/12/2026');
  assert.equal(field('Ngày').validationMessage, 'Không được sau 30/12/2026');
  type(field('Ngày'), '30/12/2026');
  assert.equal(field('Ngày').validationMessage, '');
});

test('nút xoá hỏi lại tại chỗ, con trỏ không rơi mất', () => {
  const drop = vi.fn();
  show(<DeleteButton label="Xoá" sure="Xoá hẳn" onDelete={drop} />);
  assert.equal(focused(), 'trang', 'mới hiện ra thì không giành con trỏ');
  click(button('Xoá'));
  assert.deepEqual([buttons(), focused()], [['Xoá hẳn', 'Giữ lại'], 'Giữ lại']);
  click(button('Giữ lại'));
  assert.deepEqual([focused(), drop.mock.calls.length], ['Xoá', 0]);
  click(button('Xoá'));
  click(button('Xoá hẳn'));
  assert.equal(drop.mock.calls.length, 1);
});

test('bấm đúp thì mới hỏi, chưa làm: nút đồng ý hiện ra đúng chỗ vừa bấm nên cú thứ hai không tính', () => {
  const drop = vi.fn(), closed = vi.fn();
  const draw = show(<DeleteButton label="Xoá" sure="Xoá hẳn" onDelete={drop} />);
  click(button('Xoá'));
  clickAgain(button('Xoá hẳn'));
  assert.deepEqual([drop.mock.calls.length, buttons()], [0, ['Xoá hẳn', 'Giữ lại']]);
  click(button('Xoá hẳn'));
  assert.equal(drop.mock.calls.length, 1, 'đọc xong rồi bấm thì vẫn xoá');
  draw(<Page guard dirty onClosed={closed} />);
  click(button('Mở'));
  click(button('Đóng'));
  clickAgain(button('Bỏ thay đổi'));
  assert.deepEqual([open(), closed.mock.calls.length], [true, 0]);
  click(button('Bỏ thay đổi'));
  assert.deepEqual([open(), closed.mock.calls.length], [false, 1]);
  draw(<><button type="button" onClick={e => dropMenu(e, '', [askFirst('Xoá mốc', 'Xoá mốc này?', drop)])}>Mở menu</button><MenuHost /></>);
  click(button('Mở menu'));
  const item = (name: string) => [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(x => x.textContent!.startsWith(name))!;
  click(item('Xoá mốc'));
  clickAgain(item('Xoá'));
  assert.equal(drop.mock.calls.length, 1);
  click(item('Xoá'));
  assert.equal(drop.mock.calls.length, 2);
});

/** Danh sách sửa được, mỗi dòng một nút xoá, dưới cùng là nút thêm. `byKey` là dòng mang khoá riêng, không thì theo số thứ tự. */
function Rows({ byKey }: { byKey: boolean }) {
  const [list, setList] = useState(['a', 'b', 'c']);
  return <div>
    <ul>{list.map((x, i) => <li key={byKey ? x : i}><input aria-label={`Tên ${x}`} defaultValue={x} /><button type="button" className="danger" onClick={() => dropRow(() => setList(list.filter(y => y !== x)))}>{`Xoá ${x}`}</button></li>)}</ul>
    <button type="button" data-add>Thêm</button>
  </div>;
}
const frame = () => act(() => new Promise<void>(done => requestAnimationFrame(() => done())));
test('xoá một dòng thì con trỏ sang dòng kế, hết dòng thì về nút thêm', async () => {
  for (const byKey of [true, false]) {
    const draw = show(<Rows byKey={byKey} />), seen: string[] = [];
    for (const x of ['b', 'c', 'a']) { click(button(`Xoá ${x}`)); await frame(); seen.push(focused()); }
    assert.deepEqual(seen, ['Xoá c', 'Xoá a', 'Thêm'], byKey ? 'theo khoá' : 'theo số thứ tự');
    draw(null);
  }
});

test('đi giữa các thẻ bằng phím mũi tên, hết thẻ thì đứng yên', () => {
  function Tabs({ down }: { down?: boolean }) {
    const [at, setAt] = useState('Một');
    return <div role="tablist" onKeyDown={e => tabKeys(e, down)}>{['Một', 'Hai', 'Ba'].map(x => <button key={x} type="button" role="tab" aria-selected={x === at} tabIndex={x === at ? 0 : -1} onClick={() => setAt(x)}>{x}</button>)}</div>;
  }
  const at = () => [focused(), document.querySelector('[aria-selected=true]')!.textContent], draw = show(<Tabs />);
  click(button('Một'));
  press('ArrowRight');
  assert.deepEqual(at(), ['Hai', 'Hai']);
  press('ArrowDown');
  assert.deepEqual(at(), ['Hai', 'Hai'], 'thẻ nằm ngang thì mũi tên lên xuống để cuộn');
  draw(<Tabs down />);
  press('ArrowDown');
  press('ArrowDown');
  assert.deepEqual(at(), ['Ba', 'Ba']);
  press('ArrowUp');
  press('ArrowLeft');
  press('ArrowLeft');
  assert.deepEqual(at(), ['Một', 'Một']);
});

test('tên ô ngày chỉ là nhãn của ô, không lẫn chữ của nút lịch', () => {
  show(<Field label="Từ ngày"><DateInput value="2026-12-30" onChange={() => {}} /></Field>);
  const named = () => document.getElementById(document.querySelector('.date > input')!.getAttribute('aria-labelledby')!)!.textContent;
  assert.equal(named(), 'Từ ngày');
  click(button('Chọn trên lịch'));
  assert.equal(named(), 'Từ ngày');
});

test('chép không được thì nói ngay trên nút', async () => {
  let good = false;
  vi.stubGlobal('navigator', { clipboard: { writeText: async () => { if (!good) throw new Error('chặn'); } } });
  show(<Copy text="abc" label="Chép địa chỉ" />);
  const press1 = (name: string) => act(async () => { button(name).click(); });
  await press1('Chép địa chỉ');
  assert.deepEqual(buttons(), ['Máy không cho chép']);
  good = true;
  await press1('Máy không cho chép');
  assert.deepEqual(buttons(), ['Đã sao chép']);
  vi.unstubAllGlobals();
});

test('để mở qua nửa đêm thì màn hình tự vẽ lại theo ngày mới', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 23, 59, 30) });
  const Day = () => <p>{useToday()}</p>;
  show(<Day />);
  assert.equal(document.body.textContent, '2026-12-30');
  act(() => { vi.advanceTimersByTime(60_000); });
  assert.equal(document.body.textContent, '2026-12-31');
});

test('menu: bấm đúp mục có danh sách con thì chỉ mở danh sách, bấm đúp mục làm luôn thì cú sau không trúng thứ bên dưới', () => {
  const run = vi.fn(), under = vi.fn();
  show(<><button type="button" onClick={e => dropMenu(e, 'Dự án', [{ label: 'Giai đoạn', items: [{ label: 'Đã xong', run }] }, { label: 'Mở', run }])}>Mở menu</button><button type="button" onClick={under}>Ô ngày</button><MenuHost /></>);
  click(button('Mở menu'));
  click(button('Giai đoạn›'));
  clickAgain(button('Đã xong'));
  assert.deepEqual([run.mock.calls.length, buttons().includes('Đã xong')], [0, true]);
  click(button('Đã xong'));
  clickAgain(button('Ô ngày'));
  assert.deepEqual([run.mock.calls.length, under.mock.calls.length], [1, 0]);
  click(button('Ô ngày'));
  assert.lengthOf(under.mock.calls, 1);
});

test('menu: bấm đúp nút quay lại thì chỉ quay lại, cú sau không chạy mục nào của danh sách trước', () => {
  const run = vi.fn();
  show(<><button type="button" onClick={e => dropMenu(e, 'Việc', [{ label: 'Chép sang ngày sau', run }, { label: 'Buổi', parts: [{ label: 'S', name: 'Buổi sáng', checked: false, run }] }, { label: 'Xoá', items: [{ label: 'Giữ lại', run }] }])}>Mở menu</button><MenuHost /></>);
  for (const [name, times] of [['Chép sang ngày sau', 1], ['Buổi sáng', 2]] as const) {
    click(button('Mở menu'));
    click(button('Xoá›'));
    click(button('‹Xoá'));
    clickAgain(button(name));
    assert.deepEqual([run.mock.calls.length, buttons().includes('Chép sang ngày sau')], [times - 1, true]);
    click(button(name));
    assert.lengthOf(run.mock.calls, times);
  }
});

test('bảng cuộn tới hôm nay thì dừng ở mép một cột, cột cạnh cột tên không bị che một phần', () => {
  /** Khung rộng 430, cột tên 100, mỗi cột sau 60, bảng nằm cách mép 21. */
  function Grid({ days, now }: { days: number; now: number }) {
    const box = useNowShown(`${days}`);
    return <div ref={box}><table><thead><tr><th className="name">Tên</th>{Array.from({ length: days }, (_, i) => <th key={i} className={i === now ? 'now' : ''}>{i}</th>)}</tr></thead></table></div>;
  }
  const col = (x: HTMLElement) => (x.tagName === 'TH' ? [...x.parentElement!.children].indexOf(x) : -1), total = (x: HTMLElement) => 100 + 60 * (x.querySelectorAll('th').length - 1);
  const put = (name: string, get: (x: HTMLElement) => number) => vi.spyOn(HTMLElement.prototype, name as 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return get(this); });
  put('offsetLeft', x => (col(x) < 0 ? 21 : col(x) ? 21 + 100 + 60 * (col(x) - 1) : 21));
  put('offsetWidth', x => (col(x) ? 60 : 100));
  put('clientWidth', () => 430);
  put('scrollWidth', total);
  for (const [days, now, want] of [[31, 10, 420], [6, 3, 0], [6, 5, 30], [31, 30, 1530]]) {
    const draw = show(<Grid days={days} now={now} />);
    assert.equal(document.querySelector('table')!.parentElement!.scrollLeft, want, `${days} cột, hôm nay là cột ${now}`);
    draw(null);
  }
  vi.restoreAllMocks();
});

test('thẻ báo nằm trong hộp thoại trên cùng, hộp đóng thì về lại trang', () => {
  const Page = ({ n }: { n: number }) => <><Toast role="alert">Máy chủ từ chối</Toast>{n > 0 && <Modal title="Một" onClose={() => {}}>a</Modal>}{n > 1 && <Modal title="Hai" onClose={() => {}}>b</Modal>}</>;
  const draw = show(<Page n={0} />), at = () => document.querySelector('.toast')!.closest('dialog')?.querySelector('h2')?.textContent;
  assert.isUndefined(at());
  for (const [n, name] of [[1, 'Một'], [2, 'Hai'], [1, 'Một'], [0, undefined]] as const) { draw(<Page n={n} />); assert.equal(at(), name); }
});
