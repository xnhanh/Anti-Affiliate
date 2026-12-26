/* Adapter Facebook: tìm bài/bình luận, chấm điểm, làm mờ/ẩn, và cho người dùng dạy tiện ích. */
(function () {
  const AA = self.AA;
  const SEL = AA.SEL;
  const DEFAULTS = { enabled: true, sensitivity: 'normal', autoHideOn: false, autoHideThreshold: 85, autoPerMin: 3, autoPerHour: 30, autoPerDay: 100, autoGapMin: 6, autoGapMax: 15, allowOwnAffiliate: true };
  let rules = null, settings = DEFAULTS, user = AA.emptyUser();
  let timer = null;
  const ART = SEL.LIST.article.join(', ');
  const ART_OR_LOOSE = ART + ', [data-aa-loose]';

  const hashKey = (s) => String(AA.fingerprint(s).join(',') + '|' + s.length);

  const info = new WeakMap();

  // selector: chuỗi CSS, hoặc danh sách phần tử đã tìm sẵn (từ selectors.js).
  function ownNodes(article, selector) {
    const isArticle = SEL.isArticle(article);
    return (typeof selector === 'string' ? Array.from(article.querySelectorAll(selector)) : selector).filter((n) => {
      if (n.closest('.aa-ui')) return false;
      const inner = SEL.closestArticle(n);
      return isArticle ? inner === article : !(inner && article.contains(inner));
    });
  }

  function authorAnchorOf(article) {
    const own = ownNodes(article, 'a[href]');
    return own.find((a) => a.closest('h2, h3, h4, strong')) ||
      own.find((a) => { const t = a.textContent.trim(); return t && t.length < 60 && !a.querySelector('img, svg'); }) || null;
  }

  function readItem(article) {
    const text = ownNodes(article, SEL.textNodes(article)).map((n) => n.innerText).join('\n');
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
    const own = (n) => n.closest(ART_OR_LOOSE) === article;
    article.querySelectorAll(':scope > .aa-ui').forEach((n) => n.remove());
    article.querySelectorAll('.aa-notice').forEach((n) => { if (own(n)) n.remove(); });
    article.querySelectorAll('.aa-x').forEach((n) => { if (own(n)) n.classList.remove('aa-x'); });
    delete article.dataset.aaHid;
    clearTimeout(article._aaT); article.style.maxHeight = '';
    article.classList.remove('aa-flag', 'aa-hidden', 'aa-comment', 'aa-collapsed', 'aa-collapsing', 'aa-reveal');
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


  // Bình luận: lồng trong bài, thấp, hoặc có nút "Trả lời" (bình luận có thẻ xem trước có thể rất cao).
  function looksLikeComment(article) {
    if (SEL.closestArticle(article.parentElement) || article.offsetHeight < 170) return true;
    return ownNodes(article, '[role="button"]').some((b) => SEL.LABEL.replyButton.test(b.textContent.trim()));
  }

  function render(article, res, item) {
    clearUi(article);
    if (res.action === 'keep') { addTeach(article); return; }
    const notSpam = btn('Không phải spam', true, () => saveUser(AA.learnNotSpam(user, item, {})));
    const showBtn = btn('Hiện', false, () => reveal(article));
    const chips = Array.from(new Set(res.reasons.map(chipText)));
    const isComment = article.dataset.aaKind === 'comment';
    if (isComment) {
      article.dataset.aaHid = '1'; // ẩn tại chỗ; bảng thông báo chung do layoutBanners() vẽ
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

  function hasNativeLabel(article) {
    return ownNodes(article, 'span, div[dir="auto"], div[lang]').some((n) => n.children.length < 3 && AA.hasCommissionLabel(n.textContent));
  }

  function process(article) {
    if (article.dataset.aaState === 'shown') return;
    if (!article.dataset.aaKind) article.dataset.aaKind = looksLikeComment(article) ? 'comment' : 'post';
    const item = readItem(article);
    if (!item.text && !item.links.length) return;
    const key = hashKey(item.text) + '|' + item.links.length;
    if (article.dataset.aaKey === key) return;
    article.dataset.aaKey = key;
    // Chừa đường kiếm cho người đăng: bài có nhãn hoa hồng của Facebook (kèm thẻ sản phẩm, link trong caption) thì giữ nguyên.
    // Bình luận không bao giờ được miễn, vì ai cũng gõ được dòng chữ đó.
    let res;
    if (settings.allowOwnAffiliate !== false && article.dataset.aaKind !== 'comment' && hasNativeLabel(article)) {
      res = { score: 0, action: 'keep', reasons: ['Tiếp thị liên kết do người đăng khai báo'], allowed: true };
    } else {
      res = AA.analyze(item, rules, user, { sensitivity: settings.sensitivity });
    }
    info.set(article, { item, res });
    render(article, res, item);
    if (settings.autoHideOn && article.dataset.aaKind === 'comment' && res.score >= settings.autoHideThreshold && !attempted.has(article)) {
      attempted.add(article);
      autoQueue.push(article);
      autoState.queued++;
      runAuto();
    }
  }


  // Bảng thông báo chung ở đầu mỗi khu bình luận: "Đã xử lý nội dung tiếp thị liên kết x/y".
  const banners = new WeakMap();

  function wrapperOf(a) {
    let w = a;
    while (w.parentElement && w.parentElement !== document.body && w.parentElement.children.length === 1) w = w.parentElement;
    return w;
  }

  function commonAncestor(nodes) {
    let anc = nodes[0];
    for (const n of nodes) { while (anc && !anc.contains(n)) anc = anc.parentElement; }
    return anc;
  }

  // Mỗi khu bình luận (theo bài đăng chứa nó) chỉ có đúng MỘT bảng, đặt ở đầu tổ tiên chung của các bình luận.
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Thu gọn/mở bình luận có animation (fade + co chiều cao); tôn trọng prefers-reduced-motion.
  function setCollapsed(a, collapse) {
    const isCol = a.classList.contains('aa-collapsed') || a.classList.contains('aa-collapsing');
    if (collapse === isCol) return;
    clearTimeout(a._aaT);
    if (!collapse) {
      a.classList.remove('aa-collapsing', 'aa-collapsed');
      a.style.maxHeight = '';
      if (!reduceMotion()) { a.classList.add('aa-reveal'); a._aaT = setTimeout(() => a.classList.remove('aa-reveal'), 300); }
      return;
    }
    if (reduceMotion() || !a.offsetHeight) { a.classList.add('aa-collapsed'); return; }
    a.style.maxHeight = a.offsetHeight + 'px';
    void a.offsetHeight;
    a.classList.add('aa-collapsing');
    a.style.maxHeight = '0px';
    a._aaT = setTimeout(() => {
      a.classList.remove('aa-collapsing'); a.style.maxHeight = ''; a.classList.add('aa-collapsed');
    }, 280);
  }

  function layoutBanners() {
    const sections = new Map();
    document.querySelectorAll(ART + '[data-aa-kind="comment"]').forEach((a) => {
      const key = a.parentElement.closest(ART + '[data-aa-kind="post"]') || document.body;
      let g = sections.get(key);
      if (!g) { g = { top: [], hidden: [], total: 0 }; sections.set(key, g); }
      g.total++;
      if (a.dataset.aaHid === '1') g.hidden.push(a);
      if (!a.parentElement.closest(ART + '[data-aa-kind="comment"]')) g.top.push(a);
    });
    const used = new Set();
    sections.forEach((g, key) => {
      if (!g.hidden.length || !g.top.length) return;
      let b = banners.get(key);
      if (!b) {
        b = el('div', 'aa-ui aa-banner');
        b._t = el('span', 'aa-banner-t');
        b._open = btn('Xem lại', true, () => { b.dataset.open = b.dataset.open ? '' : '1'; layoutBanners(); }, 'aa-link');
        b.append(shieldIcon(), b._t, b._open);
        banners.set(key, b);
      }
      used.add(b);
      const t = 'Đã xử lý ' + g.hidden.length + ' nội dung tiếp thị liên kết';
      if (b._t.textContent !== t) b._t.textContent = t;
      const open = !!b.dataset.open;
      const lbl = open ? 'Ẩn lại' : 'Xem lại';
      if (b._open.textContent !== lbl) b._open.textContent = lbl;

      let lca = commonAncestor(g.top);
      let parent, before;
      if (!lca || lca === document.body || g.top.includes(lca) || SEL.isArticle(lca)) {
        const w = wrapperOf(g.top[0]); // chỉ một bình luận (hoặc không tìm được khung chung)
        parent = w.parentElement; before = w;
      } else {
        parent = lca; before = lca.firstChild;
      }
      if (parent && (b.parentElement !== parent || b.nextSibling !== before)) parent.insertBefore(b, before);

      g.hidden.forEach((a) => {
        setCollapsed(a, !open);
        a.classList.toggle('aa-spamshown', open);
        if (open && !a.dataset.aaFlagged) { a.dataset.aaFlagged = '1'; a.querySelectorAll(':scope > .aa-teach').forEach((n) => n.remove()); addTeach(a); }
        if (!open && a.dataset.aaFlagged) { delete a.dataset.aaFlagged; a.querySelectorAll(':scope > .aa-teach').forEach((n) => n.remove()); }
      });
    });
    document.querySelectorAll('.aa-banner').forEach((b) => { if (!used.has(b)) b.remove(); });
  }

  function scan() {
    if (!rules || !settings.enabled) return;
    SEL.articles(document).forEach(process);
    scanCards();
    scanLooseLinks();
    layoutBanners();
    checkHealth();
  }

  // Tự phát hiện khi Facebook đổi cấu trúc: nhiều lần quét liên tiếp mà không nhận ra bài/bình luận nào.
  // Chỉ lưu mã lý do (không chứa nội dung trang) để popup báo cho người dùng.
  let badScans = 0, lastHealth = 'ok';
  function currentHealth() {
    const arts = SEL.articles(document);
    const h = SEL.health(document, { withText: arts.filter((a) => info.has(a)).length });
    return { h, arts: arts.length };
  }
  function checkHealth() {
    const { h } = currentHealth();
    badScans = h.ok ? 0 : badScans + 1;
    const reason = badScans >= 5 ? h.reason : 'ok';
    if (reason === lastHealth) return;
    lastHealth = reason;
    try { chrome.storage.local.set({ health: reason === 'ok' ? null : { t: Date.now(), reason } }); } catch (e) { /* bỏ qua */ }
  }

  function isAffiliateLink(href) {
    const p = AA.parseUrl(href);
    return !!p && ((rules.affiliateDomains || []).some((d) => AA.hostMatches(p.host, d.host) && d.weight >= 40 && (!d.pathPrefix || p.path.startsWith(d.pathPrefix))) ||
      (rules.affiliateParams || []).some((k) => k in p.params));
  }

  // Thẻ sản phẩm affiliate trên Reels: chỉ ẩn thẻ, giữ nguyên video và bài.
  // Tính lại mỗi lần quét vì Facebook có thể dùng lại phần tử cũ khi chuyển Reel; đánh dấu bằng data-* vì React hay ghi đè class.
  function scanCards() {
    const boxes = new Set(SEL.productCards(document).filter((a) => isAffiliateLink(a.href)).map((a) => SEL.cardBox(a)));
    document.querySelectorAll('[data-aa-card]').forEach((n) => { if (!boxes.has(n)) delete n.dataset.aaCard; });
    boxes.forEach((n) => { if (!n.dataset.aaCard) n.dataset.aaCard = '1'; });
  }

  // Dự phòng: link affiliate nằm ngoài khung bài/bình luận (cấu trúc bình luận Reels có thể khác).
  function scanLooseLinks() {
    document.querySelectorAll('a[href]').forEach((a) => {
      if (a.dataset.aaSeen || a.closest('.aa-ui')) return;
      a.dataset.aaSeen = '1';
      const art = SEL.closestArticle(a);
      if (art) return;
      const p = AA.parseUrl(a.href);
      if (!p) return;
      const hit = (rules.affiliateDomains || []).some((d) => AA.hostMatches(p.host, d.host) && d.weight >= 40) ||
        (rules.affiliateParams || []).some((k) => k in p.params);
      if (!hit) return;
      const box = a.closest(SEL.LIST.looseBox.join(', '));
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
    document.querySelectorAll('[data-aa-card]').forEach((n) => { delete n.dataset.aaCard; });
    document.querySelectorAll(ART_OR_LOOSE).forEach((a) => {
      delete a.dataset.aaKey; delete a.dataset.aaState; delete a.dataset.aaFlagged; delete a.dataset.aaKind; clearUi(a);
    });
    scan();
  }


  /* ---------- Dọn bằng tính năng của Facebook (luôn xem trước + xác nhận) ---------- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function flaggedItems() {
    return Array.from(document.querySelectorAll(ART_OR_LOOSE)).filter((a) => {
      const i = info.get(a);
      return i && i.res.action !== 'keep' && a.dataset.aaState !== 'shown';
    }).map((a) => Object.assign({ article: a }, info.get(a)));
  }

  function hover(node) {
    ['mouseenter', 'mouseover', 'mousemove'].forEach((t) => node.dispatchEvent(new MouseEvent(t, { bubbles: true })));
  }

  function findMoreButton(article) {
    return SEL.moreButton(ownNodes(article, SEL.moreCandidates(article)));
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
    const item = await waitFor(() => SEL.menuItems(document)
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

  // Nhật ký chỉ lưu thời gian, điểm, lý do và tên miền khớp. Không lưu tên người hay nội dung bình luận.
  async function logAuto(i) {
    try {
      const st = await chrome.storage.local.get('autoLog');
      const l = st.autoLog || [];
      const hosts = Array.from(new Set(AA.extractUrls(i.item.text || '').concat(i.item.links || [])
        .map((u) => AA.parseUrl(u)).filter(Boolean).map((p) => p.host)
        .filter((h) => (rules.affiliateDomains || []).some((d) => AA.hostMatches(h, d.host)) ||
          (rules.shorteners || []).some((d) => AA.hostMatches(h, d)) ||
          (rules.storeHosts || []).some((d) => AA.hostMatches(h, d))))).slice(0, 2);
      const why = Array.from(new Set(i.res.reasons.map(chipText))).slice(0, 2).join(' · ');
      l.unshift({ t: Date.now(), score: i.res.score, why, host: hosts.join(', ') });
      await chrome.storage.local.set({ autoLog: l.slice(0, 100) });
    } catch (e) { /* bỏ qua */ }
  }

  let autoState = { queued: 0, done: 0, fails: 0, last: '' };
  async function setAutoErr(reason) {
    autoState.last = reason;
    try { await chrome.storage.local.set({ autoErr: reason ? { t: Date.now(), reason } : null }); } catch (e) { /* bỏ qua */ }
  }

  /* Giới hạn an toàn: giãn nhịp, trần theo phút/giờ/ngày, chỉ chạy khi người dùng đang xem, tự dừng khi Facebook cảnh báo. */
  const WARN_RE = /(tạm thời bị chặn|bị giới hạn|hạn chế (tính năng|hoạt động)|temporarily (blocked|restricted)|we limit how often|checkpoint|xác nhận (danh tính|bạn là)|confirm (your identity|you're human)|suspicious|hoạt động bất thường)/i;
  const lim = (k, d, lo, hi) => Math.min(hi, Math.max(lo, Number(settings[k]) || d));
  async function readHist() {
    try { const st = await chrome.storage.local.get(['autoHist', 'autoPause']); return { hist: (st.autoHist || []).filter((t) => Date.now() - t < 864e5), pause: st.autoPause || 0 }; }
    catch (e) { return { hist: [], pause: 0 }; }
  }
  // Trả về số mili giây phải chờ trước lần ẩn kế tiếp (0 nếu được phép).
  function waitNeeded(hist) {
    const now = Date.now();
    const rules2 = [[6e4, lim('autoPerMin', 3, 1, 10)], [36e5, lim('autoPerHour', 30, 1, 120)], [864e5, lim('autoPerDay', 100, 1, 400)]];
    let w = 0;
    for (const [span, max] of rules2) {
      const inSpan = hist.filter((t) => now - t < span).sort((a, b) => a - b);
      if (inSpan.length >= max) w = Math.max(w, inSpan[inSpan.length - max] + span - now);
    }
    return w;
  }
  function facebookWarning() {
    const d = SEL.dialog(document);
    return !!(d && WARN_RE.test((d.innerText || '').slice(0, 600))) || /checkpoint/i.test(location.pathname);
  }
  const jitter = () => {
    const lo = lim('autoGapMin', 6, 3, 120), hi = Math.max(lo, lim('autoGapMax', 15, 3, 300));
    return (lo + Math.random() * (hi - lo)) * 1000;
  };
  const watching = () => document.visibilityState === 'visible' && document.hasFocus();

  async function runAuto() {
    if (autoRunning) return;
    autoRunning = true;
    while (autoQueue.length && settings.autoHideOn && settings.enabled) {
      if (autoDone >= 30 || autoFails >= 3) { if (autoFails >= 3) await setAutoErr('Đã dừng sau 3 lần thất bại liên tiếp: ' + autoState.last); autoQueue.length = 0; break; } // phanh an toàn mỗi lần tải trang
      const a = autoQueue.shift();
      const i = info.get(a);
      if (!a.isConnected || !i || a.dataset.aaState === 'shown' || i.res.score < settings.autoHideThreshold) continue;
      if (!watching()) { autoQueue.unshift(a); await sleep(3000); continue; }
      const hs = await readHist();
      if (hs.pause > Date.now()) { await setAutoErr('Tự động ẩn đang tạm nghỉ đến ' + new Date(hs.pause).toLocaleTimeString('vi-VN') + ' sau cảnh báo của Facebook'); autoQueue.length = 0; break; }
      if (facebookWarning()) {
        try { await chrome.storage.local.set({ autoPause: Date.now() + 864e5 }); } catch (e) { /* bỏ qua */ }
        await setAutoErr('Facebook đang hiện cảnh báo/xác minh. Đã tạm dừng tự động ẩn 24 giờ; hãy xử lý cảnh báo rồi bật lại.');
        autoQueue.length = 0; break;
      }
      const need = waitNeeded(hs.hist);
      if (need > 0) {
        if (need > 3 * 6e4) { await setAutoErr('Đã chạm giới hạn an toàn, sẽ ẩn tiếp sau ' + Math.ceil(need / 6e4) + ' phút.'); autoQueue.length = 0; break; }
        autoQueue.unshift(a); await sleep(need + 500); continue;
      }
      a.dataset.aaState = 'shown';
      clearUi(a);
      a.classList.remove('aa-collapsed');
      const r = await clickMenuItem(a, /^(ẩn bình luận|hide comment)/i);
      if (r === 'ok') {
        try { const h = await readHist(); h.hist.push(Date.now()); await chrome.storage.local.set({ autoHist: h.hist }); } catch (e) { /* bỏ qua */ }
        autoDone++; autoFails = 0; autoState.done++; a.dataset.aaAuto = '1'; a.dataset.aaHid = '1';
        await logAuto(i);
        await setAutoErr('');
      } else {
        autoFails++; autoState.fails++;
        await setAutoErr(r);
        delete a.dataset.aaState; delete a.dataset.aaKey; // lỗi: quay về làm mờ như cũ
        process(a);
      }
      await sleep(jitter());
      if (facebookWarning()) { try { await chrome.storage.local.set({ autoPause: Date.now() + 864e5 }); } catch (e) { /* bỏ qua */ } await setAutoErr('Facebook đang hiện cảnh báo/xác minh. Đã tạm dừng tự động ẩn 24 giờ.'); autoQueue.length = 0; break; }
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
    const arts = SEL.articles(document);
    const anchors = [];
    document.querySelectorAll('a[href]').forEach((a) => {
      if (anchors.length >= 10 || a.closest('.aa-ui')) return;
      const p = AA.parseUrl(a.href);
      if (!p || !(rules.affiliateDomains || []).some((d) => AA.hostMatches(p.host, d.host))) return;
      const art = SEL.closestArticle(a);
      const i = art && info.get(art);
      anchors.push({ host: p.host, seen: !!a.dataset.aaSeen, article: art ? (i ? i.res.action + ':' + i.res.score : 'chưa chấm') : 'không có article', chain: chain(a) });
    });
    return {
      v: '0.1', build: '2026-12-01-diag', health: currentHealth().h.reason, badScans,
      auto: { on: !!settings.autoHideOn, thr: settings.autoHideThreshold, state: autoState, queue: autoQueue.length },
      comments: arts.filter((a) => a.dataset.aaKind === 'comment').map((a) => {
        const i = info.get(a);
        const btns = ownNodes(a, '[role="button"], [aria-haspopup]').map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().split(/\s+/).slice(0, 4).join(' ')).filter(Boolean).slice(0, 8);
        return { score: i ? i.res.score : null, hid: a.dataset.aaHid || '', state: a.dataset.aaState || '', auto: a.dataset.aaAuto || '', hasMore: !!findMoreButton(a), buttons: btns };
      }),
      rules: !!rules, enabled: settings.enabled, sens: settings.sensitivity,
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
