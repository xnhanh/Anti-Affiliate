/* Mọi chỗ nhận diện cấu trúc YouTube nằm ở đây. YouTube đổi giao diện thì chỉ cần sửa file này.
 * Mỗi loại phần tử có một DANH SÁCH selector, thử lần lượt, dùng cái đầu tiên có kết quả.
 * Bình luận video thường, bình luận Shorts và phần trả lời đều dùng cùng thẻ bình luận. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AA = Object.assign(root.AA || {}, { YT: api });
})(typeof self !== 'undefined' ? self : this, function () {
  const LIST = {
    comment: ['ytd-comment-view-model', 'ytd-comment-renderer', 'yt-comment-view-model'],
    text: ['#content-text', 'yt-attributed-string#content-text', '[id="content-text"]'],
    author: ['#author-text', 'a#author-text', 'a[href^="/@"]']
  };

  function selector(key) { return LIST[key].join(', '); }
  function comments(root) { return Array.from(root.querySelectorAll(selector('comment'))); }
  function textOf(c) {
    const n = c.querySelector(selector('text'));
    return n ? (n.innerText || n.textContent || '') : '';
  }
  function linksOf(c) {
    const n = c.querySelector(selector('text'));
    return n ? Array.from(n.querySelectorAll('a[href]')).map((a) => a.href) : [];
  }
  function authorOf(c) {
    const n = c.querySelector(selector('author'));
    return n ? (n.textContent || '').trim() : '';
  }
  // Tự kiểm tra: có nhiều khối bình luận nhưng không đọc được chữ nào là dấu hiệu YouTube đã đổi cấu trúc.
  function health(root) {
    const cs = comments(root);
    if (cs.length >= 3 && cs.every((c) => !textOf(c))) return { ok: false, reason: 'no-text' };
    return { ok: true, reason: 'ok' };
  }

  return { LIST, selector, comments, textOf, linksOf, authorOf, health };
});
