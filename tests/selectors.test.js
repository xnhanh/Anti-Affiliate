const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SEL = require('../src/content/selectors');

const load = (name) => new JSDOM(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8')).window.document;

test('nhận ra bài và bình luận trong trang mẫu', () => {
  const doc = load('feed-basic.html');
  assert.equal(SEL.articles(doc).length, 3);
});

test('đọc được các khối chữ của bài', () => {
  const doc = load('feed-basic.html');
  assert.ok(SEL.textNodes(doc.querySelector('[role="article"]')).length >= 3);
});

test('tìm đúng nút ⋯ nhờ aria-haspopup, bỏ qua nút Trả lời', () => {
  const doc = load('feed-basic.html');
  const comment = doc.querySelectorAll('[role="article"]')[1];
  const btn = SEL.moreButton(SEL.moreCandidates(comment));
  assert.ok(btn);
  assert.equal(btn.getAttribute('aria-haspopup'), 'menu');
});

test('dự phòng theo nhãn khi không có aria-haspopup', () => {
  const doc = new JSDOM('<div role="article"><div role="button" aria-label="Thích"></div><div role="button" aria-label="Tuỳ chọn khác"></div></div>').window.document;
  const btn = SEL.moreButton(SEL.moreCandidates(doc.querySelector('[role="article"]')));
  assert.equal(btn.getAttribute('aria-label'), 'Tuỳ chọn khác');
});

test('tìm được mục menu', () => {
  assert.equal(SEL.menuItems(load('feed-basic.html')).length, 1);
});

test('trang mẫu bình thường được xem là khoẻ', () => {
  const doc = load('feed-basic.html');
  assert.equal(SEL.health(doc, { withText: 3 }).ok, true);
});

test('trang đổi cấu trúc (nhiều chữ, không có bài) bị báo lỗi nhận diện', () => {
  const h = SEL.health(load('feed-broken.html'), { withText: 0 });
  assert.equal(h.ok, false);
  assert.equal(h.reason, 'no-articles');
});

test('trang không phải bảng tin không bị báo lỗi nhầm', () => {
  const doc = new JSDOM('<body><div dir="auto">x</div></body>').window.document;
  assert.equal(SEL.health(doc, { withText: 0 }).ok, true);
});

test('thẻ sản phẩm trên Reels: tìm được thẻ và khung, không ôm sang phần khác', () => {
  const doc = load('reel-product-card.html');
  assert.deepEqual(SEL.productCards(doc).map((a) => a.id), ['card-video', 'card-side', 'card-news']);
  assert.equal(SEL.cardBox(doc.getElementById('card-video')).id, 'overlay-pad');
  assert.equal(SEL.cardBox(doc.getElementById('card-side')).id, 'side-box');
});
