// @vitest-environment happy-dom
import { assert, beforeEach, test } from 'vitest';
import { watchFoothold } from './foothold';

watchFoothold();
const rest = () => new Promise(r => { setTimeout(r, 120); }), at = (id: string) => document.getElementById(id)!;
beforeEach(() => { document.body.innerHTML = '<main><section id="khung"><p id="dong"><button id="nut">Gỡ</button></p><button id="khac">Khác</button></section></main>'; });

test('nút vừa bấm biến mất: con trỏ về khung gần nhất, rời đi thì khung trở lại như cũ', async () => {
  at('nut').focus();
  at('nut').remove();
  await rest();
  assert.equal(document.activeElement, at('dong'));
  at('khac').focus();
  assert.isFalse(at('dong').hasAttribute('tabindex'));
});

test('cả dòng biến mất thì về khung ngoài, chỗ khác đã tự nhận con trỏ thì thôi', async () => {
  at('nut').focus();
  at('dong').remove();
  await rest();
  assert.equal(document.activeElement, at('khung'));
  document.body.innerHTML = '<main><section id="khung"><button id="nut">Gỡ</button><button id="khac">Khác</button></section></main>';
  at('nut').focus();
  at('nut').remove();
  at('khac').focus();
  await rest();
  assert.equal(document.activeElement, at('khac'));
});

test('người dùng đã bấm chuột ra chỗ khác thì không kéo con trỏ về', async () => {
  at('nut').focus();
  at('khung').dispatchEvent(new Event('pointerdown', { bubbles: true }));
  at('nut').remove();
  await rest();
  assert.equal(document.activeElement, document.body);
});

test('có phần ngay sau thì về đó, để bấm Tab đi tiếp từ chỗ cũ, không nhảy thẳng vào một nút khác', async () => {
  document.body.innerHTML = '<main><header>Đầu trang</header><p id="truoc">Trước</p><div id="loc"><button id="nut">Xoá lọc</button></div><ul id="sau"></ul></main>';
  at('nut').focus();
  at('loc').remove();
  await rest();
  assert.equal(document.activeElement, at('sau'));
  document.body.innerHTML = '<main><p id="dong"><button id="nut">Một</button><button id="khac">Hai</button></p></main>';
  at('nut').focus();
  at('nut').remove();
  await rest();
  assert.equal(document.activeElement, at('dong'));
});
