/* Adapter Facebook: tìm bài/bình luận, chấm điểm, làm mờ/ẩn, và cho người dùng dạy tiện ích. */
(function () {
  const AA = self.AA;
  const DEFAULTS = { enabled: true, sensitivity: 'normal', autoHide: true, autoHideThreshold: 85 };
  let rules = null, settings = DEFAULTS, user = AA.emptyUser();
  let timer = null;

  const hashKey = (s) => String(AA.fingerprint(s).join(',') + '|' + s.length);

  const info = new WeakMap();

  function ownNodes(article, selector) {
    const isArticle = article.matches('[role="article"]');
    return Array.from(article.querySelectorAll(selector)).filter((n) => {
      if (n.closest('.aa-ui')) return false;
      const inner = n.closest('[role="article"]');
      return isArticle ? inner === article : !(inner && article.contains(inner));
    });
  }

  function authorAnchorOf(article) {
    const own = ownNodes(article, 'a[href]');
    return own.find((a) => a.closest('h2, h3, h4, strong')) ||
      own.find((a) => { const t = a.textContent.trim(); return t && t.length < 60 && !a.querySelector('img, svg'); }) || null;
  }

  function readItem(article) {
    const text = ownNodes(article, 'div[dir="auto"], span[dir="auto"]').map((n) => n.innerText).join('\n');
    const links = ownNodes(article, 'a[href]').map((a) => a.href);
    // Tác giả: liên kết đầu tiên trong tiêu đề, nếu không có thì liên kết hồ sơ đầu tiên.
    const a = authorAnchorOf(article);
    let authorId = '';
    const authorName = a ? a.textContent.trim() : '';
    if (a) {
      try {
        const u = new URL(a.href);
        authorId = u.pathname === '/profile.php' ? 'id:' + u.searchParams.get('id') : u.pathname.split('/').filter(Boolean)[0] || '';
      } catch (e) { /* bỏ qua */ }
    }
    return { text, links, authorId, authorName };
  }

  function clearUi(article) {
    const own = (n) => n.closest('[role="article"], [data-aa-loose]') === article;
    article.querySelectorAll(':scope > .aa-ui').forEach((n) => n.remove());
    article.querySelectorAll('.aa-notice').forEach((n) => { if (own(n)) n.remove(); });
    article.querySelectorAll('.aa-x').forEach((n) => { if (own(n)) n.classList.remove('aa-x'); });
    delete article.dataset.aaRedacted;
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


  // Bình luận spam: giữ avatar + tên, xoá nội dung (chữ, link, thẻ xem trước), thay bằng một dòng thông báo.
  function redact(article, item) {
    const name = authorAnchorOf(article);
    const after = (n) => !name || (!!(name.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) && !name.contains(n));
    const own = (sel) => ownNodes(article, sel).filter((n) => after(n) && !n.closest('[role="button"]'));
    const texts = own('div[dir="auto"], span[dir="auto"]').filter((n) => !(name && n.contains(name)));
    const nameHref = name ? name.getAttribute('href') : null;
    const links = own('a[href]').filter((a) => a.getAttribute('href') !== nameHref &&
      (a.textContent.trim().length > 25 || a.querySelector('img, video')));
    const media = own('img, video').filter((n) => n.getBoundingClientRect().width >= 80 || n.getBoundingClientRect().height >= 80);
    const hide = Array.from(new Set(texts.concat(links, media)));
    hide.forEach((n) => n.classList.add('aa-x'));
    const tops = hide.filter((n) => !hide.some((o) => o !== n && o.contains(n)))
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

    const note = el('div', 'aa-ui aa-notice');
    const icon = shieldIcon();
    note.append(icon, el('span', 'aa-notice-t', 'Đã xử lý nội dung tiếp thị liên kết'));
    note.append(btn('Xem lại', true, () => reveal(article), 'aa-link'));
    note.append(btn('Không phải spam', true, () => saveUser(AA.learnNotSpam(user, item, {})), 'aa-link'));
    if (tops[0] && tops[0].parentNode) tops[0].parentNode.insertBefore(note, tops[0]); else article.append(note);
    article.dataset.aaRedacted = '1';
  }

  // Bình luận: lồng trong bài, thấp, hoặc có nút "Trả lời" (bình luận có thẻ xem trước có thể rất cao).
  function looksLikeComment(article) {
    if (article.parentElement.closest('[role="article"]') || article.offsetHeight < 170) return true;
    return ownNodes(article, '[role="button"]').some((b) => /^(trả lời|reply)$/i.test(b.textContent.trim()));
  }

  function render(article, res, item) {
    clearUi(article);
    if (res.action === 'keep') { addTeach(article); return; }
    const notSpam = btn('Không phải spam', true, () => saveUser(AA.learnNotSpam(user, item, {})));
    const showBtn = btn('Hiện', false, () => reveal(article));
    const chips = Array.from(new Set(res.reasons.map(chipText)));
    const isComment = looksLikeComment(article);
    if (isComment) {
      article.dataset.aaKind = 'comment';
      redact(article, item);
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
    if (article.dataset.aaKey === key) {
      const hasNote = Array.from(article.querySelectorAll('.aa-notice')).some((n) => n.closest('[role="article"], [data-aa-loose]') === article);
      if (!(article.dataset.aaRedacted && !hasNote)) return;
    }
    article.dataset.aaKey = key;
    const res = AA.analyze(item, rules, user, { sensitivity: settings.sensitivity });
    info.set(article, { item, res });
    render(article, res, item);
    if (settings.autoHide && article.dataset.aaKind === 'comment' && res.score >= settings.autoHideThreshold && !attempted.has(article)) {
      attempted.add(article);
      autoQueue.push(article);
      runAuto();
    }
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
    scanLooseLinks();
    layoutRuns();
  }

  // Dự phòng: link affiliate nằm ngoài [role="article"] (cấu trúc bình luận Reels có thể khác).
  function scanLooseLinks() {
    document.querySelectorAll('a[href]').forEach((a) => {
      if (a.dataset.aaSeen || a.closest('.aa-ui')) return;
      a.dataset.aaSeen = '1';
      const art = a.closest('[role="article"]');
      if (art) return;
      const p = AA.parseUrl(a.href);
      if (!p) return;
      const hit = (rules.affiliateDomains || []).some((d) => AA.hostMatches(p.host, d.host) && d.weight >= 40) ||
        (rules.affiliateParams || []).some((k) => k in p.params);
      if (!hit) return;
      const box = a.closest('li, [aria-label*="luận"], [aria-label*="omment"]');
      if (!box || box.dataset.aaLoose) return;
      if (box.innerText.length > 800 || box.offsetHeight > 500) return;
      box.dataset.aaLoose = '1';
      process(box);
    });
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(scan, 300);
  }

  function resetAll() {
    document.querySelectorAll('div[role="article"], [data-aa-loose]').forEach((a) => {
      delete a.dataset.aaKey; delete a.dataset.aaState; delete a.dataset.aaFlagged; delete a.dataset.aaKind; clearUi(a);
    });
    scan();
  }


  /* ---------- Dọn bằng tính năng của Facebook (luôn xem trước + xác nhận) ---------- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function flaggedItems() {
    return Array.from(document.querySelectorAll('div[role="article"], [data-aa-loose]')).filter((a) => {
      const i = info.get(a);
      return i && i.res.action !== 'keep' && a.dataset.aaState !== 'shown';
    }).map((a) => Object.assign({ article: a }, info.get(a)));
  }

  function hover(node) {
    ['mouseenter', 'mouseover', 'mousemove'].forEach((t) => node.dispatchEvent(new MouseEvent(t, { bubbles: true })));
  }

  function findMoreButton(article) {
    const btns = ownNodes(article, '[role="button"][aria-label], [aria-haspopup]');
    const good = btns.filter((b) => {
      const l = (b.getAttribute('aria-label') || '').toLowerCase();
      return !/thích|trả lời|like|reply|phản hồi|chia sẻ|share/.test(l);
    });
    return good.find((b) => /(tuỳ|tùy|lựa) chọn|hành động|thêm|more|option|action|ẩn|báo cáo|hide|report/i.test(b.getAttribute('aria-label') || '')) ||
      good.find((b) => b.getAttribute('aria-haspopup')) || null;
  }

  async function waitFor(fn, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(150); }
    return null;
  }

  // Mở menu ⋯ của bình luận rồi bấm mục có chữ khớp. Trả về 'ok' | lý do thất bại.
  async function clickMenuItem(article, re) {
    hover(article);
    await sleep(250);
    const more = findMoreButton(article);
    if (!more) return 'Không tìm thấy nút ⋯ của Facebook';
    more.click();
    const item = await waitFor(() => Array.from(document.querySelectorAll('[role="menuitem"]'))
      .find((m) => re.test((m.innerText || '').trim())), 2500);
    if (!item) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return 'Không thấy mục này trong menu ⋯ của Facebook cho bình luận đó';
    }
    item.click();
    return 'ok';
  }


  /* ---------- Tự động "Ẩn bình luận" của Facebook khi điểm rất cao ---------- */
  const attempted = new WeakSet();
  const autoQueue = [];
  let autoRunning = false, autoDone = 0, autoFails = 0;

  async function logAuto(i) {
    try {
      const st = await chrome.storage.local.get('autoLog');
      const l = st.autoLog || [];
      l.unshift({
        t: Date.now(), score: i.res.score, name: (i.item.authorName || '').slice(0, 40),
        snippet: (i.item.text || i.item.links.join(' ')).replace(/\s+/g, ' ').slice(0, 60)
      });
      await chrome.storage.local.set({ autoLog: l.slice(0, 100) });
    } catch (e) { /* bỏ qua */ }
  }

  async function runAuto() {
    if (autoRunning) return;
    autoRunning = true;
    while (autoQueue.length && settings.autoHide && settings.enabled) {
      if (autoDone >= 30 || autoFails >= 3) { autoQueue.length = 0; break; } // phanh an toàn mỗi lần tải trang
      const a = autoQueue.shift();
      const i = info.get(a);
      if (!a.isConnected || !i || a.dataset.aaState === 'shown' || i.res.score < settings.autoHideThreshold) continue;
      if (document.visibilityState !== 'visible') { autoQueue.unshift(a); await sleep(3000); continue; }
      a.dataset.aaState = 'shown';
      clearUi(a);
      const r = await clickMenuItem(a, /^(ẩn bình luận|hide comment)/i);
      if (r === 'ok') {
        autoDone++; autoFails = 0; a.dataset.aaAuto = '1';
        await logAuto(i);
      } else {
        autoFails++;
        delete a.dataset.aaState; delete a.dataset.aaKey; // lỗi: quay về làm mờ như cũ
        process(a);
      }
      await sleep(3500);
    }
    autoRunning = false;
  }

  function openCleanup() {
    if (document.querySelector('.aa-modal-bg')) return;
    const items = flaggedItems();
    const bg = el('div', 'aa-ui aa-modal-bg');
    const box = el('div', 'aa-modal');
    bg.append(box);
    document.body.append(bg);
    const close = () => { bg.remove(); resetAll(); };
    bg.addEventListener('click', (e) => { if (e.target === bg && !box.dataset.running) close(); });

    if (!items.length) {
      box.append(el('h3', '', 'Không có nội dung spam nào để dọn'), el('p', 'aa-sub', 'Hãy cuộn để tải thêm bình luận rồi thử lại.'),
        btn('Đóng', true, close));
      return;
    }

    box.append(el('h3', '', 'Xem trước: ' + items.length + ' nội dung nghi là spam'));
    box.append(el('p', 'aa-sub', 'Chưa có gì bị thay đổi. Bỏ chọn những mục bạn không muốn xử lý, chọn cách làm rồi bấm Bắt đầu.'));
    const list = el('div', 'aa-list');
    const rows = items.map((it) => {
      const row = el('label', 'aa-row');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = true;
      const txt = el('div', 'aa-rowtxt');
      const name = el('div', 'aa-rowname', (it.item.authorName || 'Không rõ tên') + '  ·  ' + it.res.score + '/100');
      const snip = el('div', 'aa-sub', (it.item.text || it.item.links.join(' ')).replace(/\s+/g, ' ').slice(0, 110));
      const why = el('div', 'aa-sub', Array.from(new Set(it.res.reasons.map(chipText))).slice(0, 3).join(' · '));
      txt.append(name, snip, why);
      row.append(cb, txt);
      list.append(row);
      return { it, cb };
    });
    box.append(list);

    const modes = el('div', 'aa-modes');
    const mk = (val, label, note, checked) => {
      const w = el('label', 'aa-mode');
      const r = document.createElement('input');
      r.type = 'radio'; r.name = 'aa-mode'; r.value = val; r.checked = checked;
      const t = el('div');
      t.append(el('div', 'aa-rowname', label), el('div', 'aa-sub', note));
      w.append(r, t);
      modes.append(w);
      return r;
    };
    mk('hide', 'Ẩn bình luận (Facebook)', 'Dùng mục "Ẩn bình luận" trong menu ⋯ của Facebook, hoàn tác được.', true);
    mk('block', 'Chặn người đăng (Facebook)', 'Mở "Chặn …" cho từng người; bạn tự bấm xác nhận trong hộp thoại của Facebook.', false);
    box.append(modes);

    const actions = el('div', 'aa-actions');
    const status = el('div', 'aa-status');
    const go = btn('Bắt đầu', false, async () => {
      const chosen = rows.filter((r) => r.cb.checked).map((r) => r.it);
      if (!chosen.length) return;
      const mode = box.querySelector('input[name="aa-mode"]:checked').value;
      box.dataset.running = '1';
      list.remove(); modes.remove(); go.remove(); cancel.remove();
      const stop = { v: false };
      const stopBtn = btn('Dừng', true, () => { stop.v = true; });
      actions.append(stopBtn);
      const log = (t) => status.append(el('div', 'aa-sub', t));
      let targets = chosen;
      if (mode === 'block') {
        const seen = new Set();
        targets = chosen.filter((c) => { const k = c.item.authorId || c.item.authorName; if (seen.has(k)) return false; seen.add(k); return true; });
      }
      let done = 0;
      for (const t of targets) {
        if (stop.v) break;
        const who = t.item.authorName || 'người đăng';
        t.article.dataset.aaState = 'shown'; clearUi(t.article);
        t.article.scrollIntoView({ block: 'center' });
        await sleep(400);
        const r = await clickMenuItem(t.article, mode === 'hide' ? /^(ẩn bình luận|hide comment)/i : /^(chặn|block)\b/i);
        if (r !== 'ok') { log('✗ ' + who + ': ' + r); continue; }
        if (mode === 'hide') { done++; log('✓ Đã ẩn bình luận của ' + who); await sleep(1500); continue; }
        log('Facebook đang hỏi xác nhận chặn ' + who + '. Hãy bấm xác nhận trong hộp thoại của Facebook, rồi bấm "Tiếp theo".');
        await new Promise((res) => {
          const nb = btn('Tiếp theo', false, () => { nb.remove(); sk.remove(); res(); });
          const sk = btn('Dừng', true, () => { stop.v = true; nb.remove(); sk.remove(); res(); });
          actions.prepend(nb, sk);
        });
        done++;
      }
      stopBtn.remove();
      log('Xong: ' + done + '/' + targets.length + ' mục được xử lý.');
      actions.append(btn('Đóng', false, close));
    });
    const cancel = btn('Huỷ', true, close);
    actions.append(go, cancel);
    box.append(status, actions);
  }


  function chain(n) {
    const out = [];
    for (let i = 0; i < 8 && n && n !== document.body; i++, n = n.parentElement) {
      const d = n.dataset || {};
      out.push(n.tagName.toLowerCase() + (n.getAttribute('role') ? '[role=' + n.getAttribute('role') + ']' : '') +
        (d.aaKey !== undefined ? '[aaKey]' : '') + (d.aaState ? '[state=' + d.aaState + ']' : '') +
        (n.classList.contains('aa-hidden') ? '[hidden]' : '') + (n.classList.contains('aa-flag') ? '[blur]' : ''));
    }
    return out.join(' < ');
  }

  // Báo cáo chẩn đoán: không chứa nội dung/tên, chỉ cấu trúc và trạng thái.
  function diagnose() {
    const arts = Array.from(document.querySelectorAll('div[role="article"]'));
    const anchors = [];
    document.querySelectorAll('a[href]').forEach((a) => {
      if (anchors.length >= 10 || a.closest('.aa-ui')) return;
      const p = AA.parseUrl(a.href);
      if (!p || !(rules.affiliateDomains || []).some((d) => AA.hostMatches(p.host, d.host))) return;
      const art = a.closest('[role="article"]');
      const i = art && info.get(art);
      anchors.push({ host: p.host, seen: !!a.dataset.aaSeen, article: art ? (i ? i.res.action + ':' + i.res.score : 'chưa chấm') : 'không có article', chain: chain(a) });
    });
    return {
      v: '0.1', rules: !!rules, enabled: settings.enabled, sens: settings.sensitivity,
      articles: arts.length, chamDiem: arts.filter((a) => info.has(a)).length,
      user: { chan: user.blockDomains.length, chanFp: user.blockFingerprints.length, choPhep: user.allowFingerprints.length, choPhepNguoi: user.allowAuthors.length },
      anchorsAffiliate: anchors
    };
  }

  chrome.runtime.onMessage.addListener((msg, _s, send) => {
    if (msg && msg.type === 'aa-cleanup') openCleanup();
    if (msg && msg.type === 'aa-diagnose') send(diagnose());
  });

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
