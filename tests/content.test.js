const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const rules = require('../rules/default-rules.json');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// Nạp content script thật vào trang mẫu (jsdom) với chrome giả, để bắt lỗi vỡ khi đổi cấu trúc.
async function run(fixture) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'fixtures', fixture), 'utf8'), { runScripts: 'outside-only' });
  const w = dom.window;
  const store = {};
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  w.chrome = {
    runtime: { sendMessage: async () => rules, onMessage: { addListener() {} } },
    storage: { local: { get: async () => ({}), set: async (o) => { Object.assign(store, o); } }, onChanged: { addListener() {} } }
  };
  ['src/core/normalize.js', 'src/core/scorer.js', 'src/core/learn.js', 'src/content/selectors.js', 'src/content/facebook.js']
    .forEach((f) => w.eval(read(f)));
  await new Promise((r) => setTimeout(r, 700));
  return { doc: w.document, store };
}

test('content script làm mờ/ẩn bình luận affiliate và giữ bình luận thường', async () => {
  const { doc } = await run('feed-basic.html');
  const comments = Array.from(doc.querySelectorAll('[role="article"] [role="article"]'));
  assert.equal(comments[0].dataset.aaHid, '1');
  assert.ok(!comments[1].dataset.aaHid);
});

test('ẩn thẻ sản phẩm affiliate trên Reels, giữ video, tác giả và link thường', async () => {
  const { doc } = await run('reel-product-card.html');
  assert.deepEqual(Array.from(doc.querySelectorAll('[data-aa-card]')).map((n) => n.id), ['overlay-pad', 'side-box']);
  assert.ok(!doc.querySelector('[data-aa-card] video, [data-aa-card] #author'));
});

test('Facebook dùng lại phần tử cho link thường thì thẻ hiện lại', async () => {
  const { doc } = await run('reel-product-card.html');
  doc.getElementById('card-side').href = 'https://vi.wikipedia.org/';
  doc.getElementById('side').append(doc.createElement('p'));
  await new Promise((r) => setTimeout(r, 500));
  assert.ok(!doc.getElementById('side-box').dataset.aaCard);
  assert.equal(doc.getElementById('overlay-pad').dataset.aaCard, '1');
});
