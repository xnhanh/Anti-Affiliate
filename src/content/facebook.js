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
    article.classList.remove('aa-flag', 'aa-hidden', 'aa-comment', 'aa-collapsed');
  }

  const SVG = 'http://www.w3.org/2000/svg';
  function shieldIcon() {
    const wrap = document.createElement('div');
    wrap.className = 'aa-icon';
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', 'M12 3l8 3v6c0 4.5-3.2 8.3-8 9-4.8-.7-8-4.5-8-9V6l8-3zM9 12l2 2 4-4');
    svg.append(path);
    wrap.append(svg);
    return wrap;
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function btn(label, alt, onClick, cls) {
    const b = el('button', cls || ('aa-btn' + (alt ? ' aa-alt' : '')), label);
    b.type = 'button';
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
    article.dataset.aaFlagged = '1';
    addTeach(article);
  }

  function revealRun(bar, article) {
    (bar._run || [article]).forEach(reveal);
  }

  function addTeach(article) {
    const box = el('div', 'aa-ui aa-teach');
    const toggle = btn('', false, () => {
      document.querySelectorAll('.aa-teach.aa-open').forEach((x) => { if (x !== box) x.classList.remove('aa-open'); });
      box.classList.toggle('aa-open');
    }, 'aa-tmain');
    toggle.title = 'Anti-Affiliate: dạy tiện ích';
    toggle.append(shieldIcon());
    const menu = el('div', 'aa-menu');
    const close = (fn) => () => { box.classList.remove('aa-open'); fn(); };
    if (article.dataset.aaFlagged) {
      menu.append(btn('Không phải spam', false, close(() => saveUser(AA.learnNotSpam(user, readItem(article), {}))), 'aa-mitem'));
    } else {
      menu.append(
        btn('Đây là spam', false, close(() => saveUser(AA.learnSpam(user, readItem(article), rules, {}))), 'aa-mitem'),
        btn('Spam + chặn người đăng', false, close(() => saveUser(AA.learnSpam(user, readItem(article), rules, { withAuthor: true }))), 'aa-mitem')
      );
    }
    box.append(toggle, menu);
    article.append(box);
  }

  const CHIP = {
    link_in_comment: 'Hẹn link ở bình luận', dm_me: 'Kêu nhắn tin', promo: 'Từ khoá khuyến mãi', cart: 'Kêu mua hàng'
  };
  function chipText(r) {
    const m = r.match(/^Cụm từ quảng cáo: (\w+)/);
    return m ? (CHIP[m[1]] || 'Từ khoá quảng cáo') : r;
  }

  function render(article, res, item) {
    clearUi(article);
    if (res.action === 'keep') { addTeach(article); return; }
    const notSpam = btn('Không phải spam', true, () => saveUser(AA.learnNotSpam(user, item, {})));
    const showBtn = btn('Hiện', false, () => reveal(article));
    const chips = Array.from(new Set(res.reasons.map(chipText)));
    const isComment = !!article.parentElement.closest('[role="article"]') || article.offsetHeight < 170;
    if (isComment) {
      // Bình luận: một dòng mảnh, các bình luận spam liền nhau được gộp lại (xem layoutRuns).
      article.classList.add('aa-hidden', 'aa-comment');
      const bar = el('div', 'aa-ui aa-bar aa-slim');
      const main = el('span', 'aa-msg-main', 'Đã ẩn 1 bình luận spam affiliate');
      const msg = el('div', 'aa-msg');
      msg.append(main);
      bar.title = chips.slice(0, 3).join(' · ');
      bar.append(shieldIcon(), msg, btn('Hiện', true, () => revealRun(bar, article)));
      article.append(bar);
      return;
    }
    if (res.action === 'hide') {
      article.classList.add('aa-hidden');
      const bar = el('div', 'aa-ui aa-bar');
      const msg = el('div', 'aa-msg');
      msg.append(el('div', '', 'Đã ẩn một nội dung spam affiliate'), el('div', 'aa-sub', chips.slice(0, 2).join(' · ')));
      const showAlt = btn('Hiện', true, () => reveal(article));
      bar.append(shieldIcon(), msg, showAlt, notSpam);
      article.append(bar);
    } else {
      article.classList.add('aa-flag');
      const ov = el('div', 'aa-ui aa-overlay');
      if (article.offsetHeight < 170) ov.classList.add('aa-compact');
      const card = el('div', 'aa-card');
      const head = el('div', 'aa-title', 'Có thể là spam affiliate');
      const score = el('span', 'aa-score', res.score + '/100');
      const chipBox = el('div', 'aa-chips');
      chips.slice(0, 4).forEach((c) => chipBox.append(el('span', 'aa-chip', c)));
      const actions = el('div', 'aa-actions');
      actions.append(showBtn, notSpam);
      card.append(shieldIcon(), head, score, chipBox, actions);
      ov.append(card);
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

  // Gộp các bình luận spam liền nhau: chỉ dòng đầu hiện, ghi tổng số.
  function layoutRuns() {
    let run = [];
    const flush = () => {
      if (!run.length) return;
      run.forEach((a, i) => a.classList.toggle('aa-collapsed', i > 0));
      const bar = run[0].querySelector(':scope > .aa-bar');
      if (bar) {
        bar._run = run.slice();
        const main = bar.querySelector('.aa-msg-main');
        const t = run.length > 1 ? 'Đã ẩn ' + run.length + ' bình luận spam affiliate' : 'Đã ẩn 1 bình luận spam affiliate';
        if (main && main.textContent !== t) main.textContent = t;
      }
      run = [];
    };
    document.querySelectorAll('div[role="article"]').forEach((a) => {
      if (a.parentElement.closest('.aa-collapsed, .aa-hidden')) return; // nằm trong mục đã thu gọn
      if (a.classList.contains('aa-comment')) run.push(a); else flush();
    });
    flush();
  }

  function scan() {
    if (!rules || !settings.enabled) return;
    document.querySelectorAll('div[role="article"]').forEach(process);
    layoutRuns();
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(scan, 300);
  }

  function resetAll() {
    document.querySelectorAll('div[role="article"]').forEach((a) => {
      delete a.dataset.aaKey; delete a.dataset.aaState; delete a.dataset.aaFlagged; clearUi(a);
    });
    scan();
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('.aa-teach')) document.querySelectorAll('.aa-teach.aa-open').forEach((x) => x.classList.remove('aa-open'));
  });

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
