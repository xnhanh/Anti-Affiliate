const test = require('node:test');
const assert = require('node:assert');
const N = require('../src/core/normalize');
const S = require('../src/core/scorer');
const L = require('../src/core/learn');
const rules = require('../rules/default-rules.json');

const act = (text, extra, user, sens) =>
  S.analyze(Object.assign({ text }, extra || {}), rules, user, { sensitivity: sens || 'normal' });

test('giải bọc link chuyển hướng Facebook', () => {
  const p = N.parseUrl('https://l.facebook.com/l.php?u=' + encodeURIComponent('https://shope.ee/abc123') + '&h=x');
  assert.equal(p.host, 'shope.ee');
});

test('spam rõ ràng bị ẩn', () => {
  const r = act('Săn sale sập sàn! Link ở bình luận nha https://shope.ee/9abcXYZ');
  assert.equal(r.action, 'hide');
});

test('link Shopee thường (không affiliate) được giữ', () => {
  const r = act('Mình mới mua cái này ổn lắm https://shopee.vn/product/123/456');
  assert.equal(r.action, 'keep');
});

test('link Shopee có tham số affiliate bị làm mờ trở lên', () => {
  const r = act('Cái này hay https://shopee.vn/product/1/2?af_siteid=abc&af_click_lookback=7d');
  assert.notEqual(r.action, 'keep');
});

test('review thật không bị ẩn dù có chữ khuyến mãi nhẹ', () => {
  const r = act('Hôm nay đi siêu thị thấy đang freeship, mình mua thử thấy ổn.');
  assert.equal(r.action, 'keep');
});

test('chống lách chữ sh0pee', () => {
  const r = act('săn sale sh0pee ib mình để lấy mã giảm giá nhé');
  assert.notEqual(r.action, 'keep');
  assert.ok(r.reasons.some((x) => x.includes('lách chữ')));
});

test('zero-width và cyrillic không qua mặt', () => {
  const r = act('ch​ốt đơn lazаda link ở bình luận');
  assert.notEqual(r.action, 'keep');
});

test('tiktok.com/t/ được nhận, tiktok.com thường thì không', () => {
  assert.ok(act('xem đi https://www.tiktok.com/t/ZSabc/', null, null, 'strong').score > 0);
  assert.equal(act('video hay https://www.tiktok.com/@user/video/123').score, 0);
});

test('dạy là spam: tên miền lạ và nội dung tương tự bị bắt', () => {
  const item = { text: 'Mua ngay combo mỹ phẩm giá sốc chỉ hôm nay tại https://muahang.example/xyz nhanh tay nhé' };
  assert.equal(act(item.text).action, 'keep');
  const u = L.learnSpam(S.emptyUser(), item, rules);
  assert.ok(u.blockDomains.includes('muahang.example'));
  assert.equal(act(item.text, null, u).action, 'hide');
  // nội dung tương tự nhưng link khác vẫn bị bắt nhờ vân tay
  const r = act('Mua ngay combo mỹ phẩm giá sốc chỉ hôm nay tại https://khac.example/q nhanh tay nhé', null, u);
  assert.notEqual(r.action, 'keep');
});

test('dạy: không chặn nguyên cả sàn Shopee/Facebook', () => {
  const u = L.learnSpam(S.emptyUser(), { text: 'xem https://shopee.vn/a và https://facebook.com/b' }, rules);
  assert.deepEqual(u.blockDomains, []);
});

test('không phải spam ghi đè luật và gỡ chặn', () => {
  const item = { text: 'Săn sale sập sàn! Link ở bình luận nha https://shope.ee/9abcXYZ' };
  const u = L.learnNotSpam(S.emptyUser(), item);
  assert.equal(act(item.text, null, u).action, 'keep');
});

test('chặn tác giả khi được yêu cầu', () => {
  const u = L.learnSpam(S.emptyUser(), { text: 'a', authorId: 'u1' }, rules, { withAuthor: true });
  assert.ok(act('bài bình thường', { authorId: 'u1' }, u, 'strong').score >= 50);
});

test('sanitize loại dữ liệu sai kiểu', () => {
  const u = L.sanitize({ blockDomains: ['A.com', 5, {}], blockFingerprints: [[1, 2], ['x']], evil: 1 });
  assert.deepEqual(u.blockDomains, ['a.com']);
  assert.deepEqual(u.blockFingerprints, [[1, 2]]);
});

test('link chia sẻ chỉ chứa tên miền', () => {
  const url = L.shareIssueUrl('o/r', ['x.example']);
  assert.ok(url.includes('x.example') && !url.includes('authorId'));
});

test('link shope.ee không bị tính là lách chữ', () => {
  const r = act('Mình thử cái này ổn https://shope.ee/9abc');
  assert.ok(!r.reasons.some((x) => x.includes('lách chữ')));
  assert.equal(r.action, 'blur');
});

test('utm_medium=affiliates và utm_source=an_ (mẫu link Shopee affiliate) bị nhận ra', () => {
  const r = act('Xem cái này https://shopee.vn/shop/71756544?utm_campaign=-&utm_medium=affiliates&utm_source=an_14301390001&utm_term=8n6b28nofhgj');
  assert.ok(r.reasons.some((x) => x.includes('tham số affiliate')));
  assert.notEqual(r.action, 'keep');
});

test('link Bách Hoá Xanh thường không bị coi là spam', () => {
  assert.equal(act('Giá rau hôm nay https://www.bachhoaxanh.com/rau-cu').action, 'keep');
});

test('dạy không chặn nguyên cả tên miền siêu thị', () => {
  const u = L.learnSpam(S.emptyUser(), { text: 'xem https://www.bachhoaxanh.com/a' }, rules);
  assert.deepEqual(u.blockDomains, []);
});

test('nhận diện nhãn hoa hồng của Facebook', () => {
  assert.ok(S.hasCommissionLabel('Đủ điều kiện nhận tiền hoa hồng'));
  assert.ok(S.hasCommissionLabel('Eligible to earn commission'));
  assert.ok(!S.hasCommissionLabel('mua ngay nhé'));
});

test('link Masoffer (go.masoffer.net) và Accesstrade (click.accesstrade.vn) được nhận ra', () => {
  for (const u of ['https://go.masoffer.net/v1/abc/xyz', 'https://click.accesstrade.vn/deep_link/123?url=x']) {
    const r = act('Mua đi mọi người ' + u);
    assert.ok(r.reasons.some((x) => x.includes('tiếp thị liên kết')), u);
  }
});

test('câu mồi "link đầu bình luận", "cmt 1", "để lại sdt" được chấm điểm', () => {
  assert.ok(act('Hàng đẹp lắm, link đầu bình luận nha').score > 0);
  assert.ok(act('Muốn mua thì cmt 1 hoặc để lại sdt nhé').score > 0);
});

test('chỉ có câu mồi, không có link, không bị ẩn', () => {
  assert.equal(act('Ai cần thì cmt 1 mình gửi tài liệu').action, 'keep');
});
