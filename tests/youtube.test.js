const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const rules = require('../rules/default-rules.json');
const N = require('../src/core/normalize');
const YT = require('../src/content/youtube-selectors');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const fixture = () => fs.readFileSync(path.join(__dirname, 'fixtures', 'youtube-comments.html'), 'utf8');

test('selector YouTube đọc được bình luận, chữ, link và tên', () => {
  const doc = new JSDOM(fixture()).window.document;
  const cs = YT.comments(doc);
  assert.equal(cs.length, 2);
  assert.match(YT.textOf(cs[0]), /shope\.ee/);
  assert.equal(YT.linksOf(cs[0]).length, 1);
  assert.equal(YT.authorOf(cs[1]), 'Người B');
});

test('health YouTube báo lỗi khi không đọc được chữ nào', () => {
  const doc = new JSDOM('<body>' + '<ytd-comment-view-model></ytd-comment-view-model>'.repeat(3) + '</body>').window.document;
  assert.equal(YT.health(doc).ok, false);
});

test('giải bọc link chuyển hướng youtube.com/redirect', () => {
  const p = N.parseUrl('https://www.youtube.com/redirect?q=' + encodeURIComponent('https://shope.ee/abc123') + '&v=x');
  assert.equal(p.host, 'shope.ee');
});

test('content script YouTube làm mờ/ẩn bình luận affiliate, giữ bình luận thường', async () => {
  const dom = new JSDOM(fixture(), { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  w.chrome = {
    runtime: { sendMessage: async () => rules, onMessage: { addListener() {} } },
    storage: { local: { get: async () => ({}), set: async () => {} }, onChanged: { addListener() {} } }
  };
  ['src/core/normalize.js', 'src/core/scorer.js', 'src/core/learn.js', 'src/content/youtube-selectors.js', 'src/content/youtube.js']
    .forEach((f) => w.eval(read(f)));
  await new Promise((r) => setTimeout(r, 700));
  const [spam, ok] = Array.from(w.document.querySelectorAll('ytd-comment-view-model'));
  assert.ok(spam.classList.contains('aa-hidden') || spam.classList.contains('aa-flag'));
  assert.ok(spam.querySelector('.aa-bar'));
  assert.ok(!ok.querySelector('.aa-bar'));
});

test('manifest YouTube chỉ thêm host youtube.com, không thêm quyền', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.deepEqual(m.permissions, ['storage']);
  assert.ok(!m.host_permissions);
  const yt = m.content_scripts.find((c) => c.matches.some((h) => h.includes('youtube')));
  assert.deepEqual(yt.matches, ['https://www.youtube.com/*', 'https://m.youtube.com/*']);
});

test('bình luận ghim kiểu Shorts (không có #content-text, chỉ yt-attributed-string) vẫn bị xử lý', async () => {
  const html = '<body><ytd-comment-thread-renderer><div><a href="/@shop">@shop</a><span>đã ghim</span>' +
    '<yt-attributed-string><span class="yt-core-attributed-string">nếu bạn chưa biết cách châm mực thì xem hết đoạn cuối nha\nMua ngay sản phẩm tại đây để ủng hộ mình nhé : <a href="https://s.shopee.vn/3B9dtoZqbG">https://s.shopee.vn/3B9dtoZqbG</a></span></yt-attributed-string></div></ytd-comment-thread-renderer></body>';
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  w.chrome = {
    runtime: { sendMessage: async () => rules, onMessage: { addListener() {} } },
    storage: { local: { get: async () => ({ settings: { autoHideOn: true, autoHideThreshold: 50 } }), set: async () => {} }, onChanged: { addListener() {} } }
  };
  ['src/core/normalize.js', 'src/core/scorer.js', 'src/core/learn.js', 'src/content/youtube-selectors.js', 'src/content/youtube.js']
    .forEach((f) => w.eval(read(f)));
  await new Promise((r) => setTimeout(r, 700));
  const c = w.document.querySelector('ytd-comment-thread-renderer');
  assert.ok(c.classList.contains('aa-hidden'), 'class=' + c.className + ' score=' + c._aaScore);
});
