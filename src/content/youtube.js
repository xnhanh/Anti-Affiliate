/* Adapter YouTube: làm mờ/ẩn bình luận affiliate (video thường và Shorts). Chỉ đọc trên máy, không gọi mạng. */
(function () {
  const AA = self.AA;
  const YT = AA.YT;
  const DEFAULTS = { enabled: true, sensitivity: 'normal' };
  let rules = null, settings = DEFAULTS, user = AA.emptyUser();
  let timer = null;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function clear(c) {
    c.querySelectorAll(':scope > .aa-ui').forEach((n) => n.remove());
    c.classList.remove('aa-hidden', 'aa-flag');
  }

  function reveal(c) {
    clear(c);
    c.dataset.aaState = 'shown';
  }

  function render(c, res) {
    clear(c);
    if (res.action === 'keep') return;
    const hide = res.action === 'hide';
    c.classList.add(hide ? 'aa-hidden' : 'aa-flag');
    const bar = el('div', 'aa-ui aa-bar aa-slim');
    const msg = el('div', 'aa-msg', hide ? 'Đã ẩn bình luận spam affiliate' : 'Có thể là spam affiliate (' + res.score + '/100)');
    const show = el('button', 'aa-btn', 'Hiện');
    show.type = 'button';
    show.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); reveal(c); });
    bar.append(msg, show);
    c.append(bar);
  }

  function process(c) {
    if (c.dataset.aaState === 'shown') return;
    const text = YT.textOf(c);
    const links = YT.linksOf(c);
    if (!text && !links.length) return;
    const key = text.length + '|' + links.length + '|' + text.slice(0, 40);
    if (c.dataset.aaKey === key) return; // YouTube tái dùng thẻ khi cuộn: chấm lại khi nội dung đổi
    c.dataset.aaKey = key;
    const item = { text, links, authorId: '', authorName: YT.authorOf(c) };
    render(c, AA.analyze(item, rules, user, { sensitivity: settings.sensitivity }));
  }

  function scan() {
    if (!rules || !settings.enabled) return;
    YT.comments(document).forEach(process);
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(scan, 300); }

  function resetAll() {
    YT.comments(document).forEach((c) => { delete c.dataset.aaKey; delete c.dataset.aaState; clear(c); });
    scan();
  }

  async function init() {
    rules = await chrome.runtime.sendMessage({ type: 'getRules' });
    const st = await chrome.storage.local.get(['settings', 'userRules']);
    settings = Object.assign({}, DEFAULTS, st.settings);
    user = AA.sanitize(st.userRules);
    if (!rules) return;
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    chrome.storage.onChanged.addListener((ch) => {
      if (ch.settings) settings = Object.assign({}, DEFAULTS, ch.settings.newValue);
      if (ch.userRules) user = AA.sanitize(ch.userRules.newValue);
      if (ch.settings || ch.userRules) resetAll();
    });
    scan();
  }
  init();
})();
