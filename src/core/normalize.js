/* Chuẩn hoá văn bản/URL. Dùng được cả trong trình duyệt (self.AA) và Node (require). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AA = Object.assign(root.AA || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  const ZERO_WIDTH = /[​-‏⁠﻿­]/g;
  const CYRILLIC = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i' };
  const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };

  function fold(s) {
    let t = String(s || '').normalize('NFKC').replace(ZERO_WIDTH, '').toLowerCase();
    t = t.replace(/[аеорсхуі]/g, (c) => CYRILLIC[c] || c);
    return t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  }

  // Chỉ chữ/số và khoảng trắng đơn, dùng để so khớp cụm từ.
  function words(s) {
    return fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
  }

  // Dạng nén + giải leet để bắt "sh0pee", "s.h.o.p.e.e".
  function compact(s) {
    return fold(s).replace(/[^a-z0-9@$!]/g, '').replace(/[013457@$!]/g, (c) => LEET[c] || c);
  }

  function extractUrls(text) {
    const t = String(text || '').replace(ZERO_WIDTH, '');
    const m = t.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
    return m.map((u) => u.replace(/[.,;:!?)\]]+$/, ''));
  }

  function stripUrls(text) {
    return String(text || '').replace(/(?:https?:\/\/|www\.)[^\s<>"']+/gi, ' ');
  }

  function parseUrl(raw, depth) {
    depth = depth || 0;
    let u;
    try {
      u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    } catch (e) {
      return null;
    }
    const host = u.hostname.toLowerCase().replace(/^(www|m|l|lm|web)\./, '');
    const rawHost = u.hostname.toLowerCase();
    // Giải bọc link chuyển hướng của Facebook / Google.
    if (depth < 3) {
      const inner =
        (/(^|\.)facebook\.com$/.test(rawHost) && /^\/(l\.php|flx\/warn)/.test(u.pathname) && u.searchParams.get('u')) ||
        (/(^|\.)youtube\.com$/.test(rawHost) && u.pathname === '/redirect' && u.searchParams.get('q')) ||
        (/(^|\.)google\.[a-z.]+$/.test(rawHost) && u.pathname === '/url' && (u.searchParams.get('q') || u.searchParams.get('url')));
      if (inner) return parseUrl(inner, depth + 1);
    }
    const params = {};
    u.searchParams.forEach((v, k) => { params[k.toLowerCase()] = v; });
    return { href: u.href, host, path: u.pathname, params };
  }

  function hostMatches(host, domain) {
    return host === domain || host.endsWith('.' + domain);
  }

  function hash32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  // Vân tay nội dung: tập con của băng 4-từ, bỏ link và số.
  function fingerprint(text, k) {
    k = k || 40;
    const w = words(stripUrls(text)).replace(/\d+/g, '').split(/\s+/).filter(Boolean);
    if (w.length < 5) return [];
    const set = new Set();
    for (let i = 0; i + 4 <= w.length; i++) set.add(hash32(w.slice(i, i + 4).join(' ')));
    return Array.from(set).sort((a, b) => a - b).slice(0, k);
  }

  function similarity(a, b) {
    if (!a.length || !b.length) return 0;
    const sb = new Set(b);
    let inter = 0;
    for (const x of a) if (sb.has(x)) inter++;
    return inter / (a.length + b.length - inter);
  }

  return { fold, words, compact, extractUrls, stripUrls, parseUrl, hostMatches, fingerprint, similarity };
});
