/* Adapter Facebook: tìm bài/bình luận, chấm điểm, làm mờ/ẩn, và cho người dùng dạy tiện ích. */
(function () {
  const AA = self.AA;
  const DEFAULTS = { enabled: true, sensitivity: 'normal' };
  let rules = null, settings = DEFAULTS, user = AA.emptyUser();
  let timer = null;

  const hashKey = (s) => String(AA.fingerprint(s).join(',') + '|' + s.length);

  function ownNodes(article, selector) {
    return Array.from(article.querySelectorAll(selector)).filter(
      (n) => n.closest('[role="article"]') === article && !n.closest('.aa-ui')
    );
  }

  function readItem(article) {
    const text = ownNodes(article, 'div[dir="auto"], span[dir="auto"]').map((n) => n.innerText).join('\n');
    const links = ownNodes(article, 'a[href]').map((a) => a.href);
    // Tác giả: liên kết đầu tiên trong tiêu đề, nếu không có thì liên kết hồ sơ đầu tiên.
    const a = ownNodes(article, 'h2 a[href], h3 a[href], h4 a[href], strong a[href]')[0];
    let authorId = '';
    if (a) {
      try {
        const u = new URL(a.href);
        authorId = u.pathname === '/profile.php' ? 'id:' + u.searchParams.get('id') : u.pathname.split('/').filter(Boolean)[0] || '';
      } catch (e) { /* bỏ qua */ }
    }
    return { text, links, authorId };
  }

  function clearUi(article) {
    article.querySelectorAll(':scope > .aa-ui').forEach((n) => n.remove());
    article.classList.remove('aa-flag', 'aa-hidden');
  }

  function btn(label, alt, onClick) {
    const b = document.createElement('button');
    b.className = 'aa-btn' + (alt ? ' aa-alt' : '');
    b.textContent = label;
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }

  async function saveUser(next) {
    user = next;
    await chrome.storage.local.set({ userRules: user });
    resetAll();
  }

  function reveal(article) {
    clearUi(article);
    article.dataset.aaState = 'shown';
    addTeach(article);
  }

  function addTeach(article) {
    const box = document.createElement('div');
    box.className = 'aa-ui aa-teach';
    box.append(
      btn('🚫 Spam', false, () => saveUser(AA.learnSpam(user, readItem(article), rules, {}))),
      btn('🚫 Spam + chặn người đăng', true, () => saveUser(AA.learnSpam(user, readItem(article), rules, { withAuthor: true })))
    );
    article.append(box);
  }

  function render(article, res, item) {
    clearUi(article);
    if (res.action === 'keep') { addTeach(article); return; }
    const why = res.reasons.slice(0, 2).join(' · ');
    const notSpam = btn('Không phải spam', true, () => saveUser(AA.learnNotSpam(user, item, {})));
    if (res.action === 'hide') {
      article.classList.add('aa-hidden');
      const bar = document.createElement('div');
      bar.className = 'aa-ui aa-bar';
      const msg = document.createElement('span');
      msg.textContent = 'Đã ẩn spam affiliate (' + res.score + '): ' + why;
      bar.append(msg, btn('Hiện', true, () => reveal(article)), notSpam);
      article.append(bar);
    } else {
      article.classList.add('aa-flag');
      const ov = document.createElement('div');
      ov.className = 'aa-ui aa-overlay';
      const msg = document.createElement('div');
      msg.textContent = 'Có thể là spam affiliate (' + res.score + '): ' + why;
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px';
      row.append(btn('Hiện', false, () => reveal(article)), notSpam);
      ov.append(msg, row);
      article.append(ov);
    }
  }

  function process(article) {
    if (article.dataset.aaState === 'shown') return;
    const item = readItem(article);
    if (!item.text && !item.links.length) return;
    const key = hashKey(item.text) + '|' + item.links.length;
    if (article.dataset.aaKey === key) return;
    article.dataset.aaKey = key;
    render(article, AA.analyze(item, rules, user, { sensitivity: settings.sensitivity }), item);
  }

  function scan() {
    if (!rules || !settings.enabled) return;
    document.querySelectorAll('div[role="article"]').forEach(process);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(scan, 300);
  }

  function resetAll() {
    document.querySelectorAll('div[role="article"]').forEach((a) => {
      delete a.dataset.aaKey; delete a.dataset.aaState; clearUi(a);
    });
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
