/* Mọi chỗ nhận diện cấu trúc Facebook nằm ở đây. Facebook đổi giao diện thì chỉ cần sửa file này.
 * Nguyên tắc: mỗi loại phần tử có một DANH SÁCH selector, thử lần lượt từ ổn định nhất
 * (role, aria-haspopup, cấu trúc) đến kém ổn định nhất (chữ trên nhãn). Dùng cái đầu tiên có kết quả. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AA = Object.assign(root.AA || {}, { SEL: api });
})(typeof self !== 'undefined' ? self : this, function () {
  const LIST = {
    article: ['div[role="article"]'],
    text: ['div[dir="auto"], span[dir="auto"]', 'div[lang], span[lang]'],
    main: ['[role="feed"]', '[role="main"]'],
    moreButton: ['[role="button"][aria-haspopup]', '[aria-haspopup="menu"]', '[role="button"][aria-label]'],
    menuItem: ['[role="menuitem"]', '[role="menu"] [role="button"]'],
    dialog: ['[role="dialog"], [role="alertdialog"]'],
    cardLink: ['a[href][target="_blank"]'],
    looseBox: ['li', '[aria-label*="luận"], [aria-label*="omment"]']
  };

  // Chữ trên nhãn: dự phòng cuối cùng, chỉ dùng khi cấu trúc không đủ phân biệt.
  const LABEL = {
    moreWanted: /(tuỳ|tùy|lựa) chọn|hành động|thêm|more|option|action|ẩn|báo cáo|hide|report/i,
    moreUnwanted: /thích|trả lời|like|reply|phản hồi|chia sẻ|share/,
    replyButton: /^(trả lời|reply)$/i
  };

  function first(root, key) {
    for (const sel of LIST[key]) {
      const found = Array.from(root.querySelectorAll(sel));
      if (found.length) return found;
    }
    return [];
  }
  const joined = (key) => LIST[key].join(', ');

  function articles(root) { return Array.from(root.querySelectorAll(joined('article'))); }
  function isArticle(n) { return n.matches(joined('article')); }
  function textNodes(scope) { return first(scope, 'text'); }
  function menuItems(root) { return first(root, 'menuItem'); }
  function dialog(root) { return root.querySelector(joined('dialog')); }
  function closestArticle(n) { return n.closest(joined('article')); }

  // Thẻ sản phẩm Facebook gắn vào Reels/video (đè trên video và ở cột phải): link ra ngoài có ảnh và ít chữ, không thuộc bài/bình luận nào.
  function productCards(root) {
    return first(root, 'cardLink').filter((a) => !closestArticle(a) && a.querySelector('img, image') &&
      a.textContent.trim() && a.textContent.length <= 300);
  }

  // Khung bao quanh thẻ (kèm đường kẻ, khoảng đệm): leo lên khi khung cha không chứa gì khác ngoài thẻ.
  function cardBox(a) {
    const text = a.textContent.trim();
    let box = a;
    for (let i = 0; i < 4; i++) {
      const p = box.parentElement;
      if (!p || p === a.ownerDocument.body || p.textContent.trim() !== text) break;
      if (Array.from(p.querySelectorAll('a, button, video, input, [role="button"], [role="article"]')).some((n) => n !== a && !a.contains(n))) break;
      box = p;
    }
    return box;
  }

  // Nút "⋯": ưu tiên có aria-haspopup (cấu trúc), sau đó mới xét chữ trên nhãn.
  function moreButton(candidates) {
    const label = (b) => b.getAttribute('aria-label') || '';
    const ok = candidates.filter((b) => !LABEL.moreUnwanted.test(label(b).toLowerCase()));
    return ok.find((b) => b.getAttribute('aria-haspopup')) ||
      ok.find((b) => LABEL.moreWanted.test(label(b))) || null;
  }
  const moreCandidates = (scope) => Array.from(scope.querySelectorAll(LIST.moreButton.join(', ')));

  // Tự kiểm tra: đang ở trang có nội dung nhưng không nhận ra bài/bình luận nào là dấu hiệu Facebook đã đổi cấu trúc.
  // Trả về { ok, reason } với reason là mã ngắn để người dùng đính kèm vào issue.
  function health(doc, stats) {
    const main = first(doc, 'main')[0];
    if (!main) return { ok: true, reason: 'no-main' };
    const blocks = textNodes(main).length;
    const arts = articles(doc).length;
    if (blocks >= 40 && arts === 0) return { ok: false, reason: 'no-articles' };
    if (stats && arts >= 3 && stats.withText === 0) return { ok: false, reason: 'no-text' };
    return { ok: true, reason: 'ok' };
  }

  return { LIST, LABEL, articles, isArticle, closestArticle, textNodes, menuItems, dialog, productCards, cardBox, moreButton, moreCandidates, health, first };
});
