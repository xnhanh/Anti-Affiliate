/* Chấm điểm spam affiliate: link + từ khoá + luật người dùng dạy. */
(function (root, factory) {
  const N = typeof require === 'function' && typeof module === 'object' ? require('./normalize') : root.AA;
  const api = factory(N);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AA = Object.assign(root.AA || {}, api);
})(typeof self !== 'undefined' ? self : this, function (N) {
  const THRESHOLDS = {
    light: { blur: 55, hide: 85 },
    normal: { blur: 40, hide: 70 },
    strong: { blur: 30, hide: 55 }
  };
  const SIM = 0.6;
  const prepared = new WeakMap();

  function prepare(rules) {
    let p = prepared.get(rules);
    if (!p) {
      p = {
        groups: (rules.keywordGroups || []).map((g) => ({
          id: g.id, weight: g.weight, phrases: g.phrases.map((x) => ' ' + N.words(x) + ' ')
        }))
      };
      prepared.set(rules, p);
    }
    return p;
  }

  function emptyUser() {
    return {
      blockDomains: [], blockAuthors: [], blockFingerprints: [],
      allowAuthors: [], allowFingerprints: []
    };
  }

  function analyze(item, rules, user, opts) {
    user = user || emptyUser();
    const th = THRESHOLDS[(opts && opts.sensitivity) || 'normal'] || THRESHOLDS.normal;
    const text = item.text || '';
    const reasons = [];
    const fp = N.fingerprint(text);

    // Người dùng đã nói "không phải spam" -> luôn giữ.
    if (item.authorId && (user.allowAuthors || []).includes(item.authorId)) {
      return { score: 0, action: 'keep', reasons: ['Bạn đã cho phép người đăng này'], allowed: true };
    }
    if ((user.allowFingerprints || []).some((f) => N.similarity(fp, f) >= SIM)) {
      return { score: 0, action: 'keep', reasons: ['Bạn đã đánh dấu nội dung tương tự là không phải spam'], allowed: true };
    }

    const urls = Array.from(new Set(N.extractUrls(text).concat(item.links || [])));
    const parsed = urls.map((u) => N.parseUrl(u)).filter(Boolean);
    let score = 0;

    // 1. Tên miền affiliate / rút gọn.
    let domainScore = 0;
    for (const p of parsed) {
      for (const d of rules.affiliateDomains || []) {
        if (N.hostMatches(p.host, d.host) && (!d.pathPrefix || p.path.startsWith(d.pathPrefix))) {
          if (d.weight > domainScore) domainScore = d.weight;
        }
      }
    }
    if (domainScore) { score += domainScore; reasons.push('Link tiếp thị liên kết'); }
    else if (parsed.some((p) => (rules.shorteners || []).some((s) => N.hostMatches(p.host, s)))) {
      score += 25; reasons.push('Link rút gọn chưa rõ đích');
    }

    // 2. Tham số affiliate.
    const hasParam = parsed.some((p) =>
      (rules.affiliateParams || []).some((k) => k in p.params) ||
      (rules.affiliateParamPairs || []).some((q) => {
        const v = String(p.params[q.key] || '').toLowerCase();
        return q.prefix ? v.startsWith(q.prefix) : v === q.value;
      }));
    if (hasParam) { score += 40; reasons.push('Có tham số affiliate trong link'); }

    // 3. Nhiều link.
    if (new Set(parsed.map((p) => p.host + p.path)).size >= 3) { score += 10; reasons.push('Nhiều link trong một nội dung'); }

    // 4. Cụm từ.
    const padded = ' ' + N.words(N.stripUrls(text)) + ' ';
    let kw = 0;
    for (const g of prepare(rules).groups) {
      if (g.phrases.some((ph) => padded.includes(ph))) { kw += g.weight; reasons.push('Cụm từ quảng cáo: ' + g.id); }
    }
    score += Math.min(kw, 35);

    // 5. Chữ bị lách: sh0pee, s.h.o.p.e.e ...
    const noUrl = N.stripUrls(text);
    const plain = noUrl.toLowerCase();
    const cmp = N.compact(noUrl);
    if ((rules.brands || []).some((b) => cmp.includes(b) && !plain.includes(b))) {
      score += 20; reasons.push('Tên sàn bị viết lách chữ');
    }

    // 6. Luật người dùng dạy.
    if (parsed.some((p) => (user.blockDomains || []).some((d) => N.hostMatches(p.host, d)))) {
      score += 60; reasons.push('Tên miền bạn đã dạy là spam');
    }
    if (item.authorId && (user.blockAuthors || []).includes(item.authorId)) {
      score += 50; reasons.push('Người đăng bạn đã chặn');
    }
    if ((user.blockFingerprints || []).some((f) => N.similarity(fp, f) >= SIM)) {
      score += 70; reasons.push('Giống nội dung bạn đã dạy là spam');
    }

    score = Math.min(100, score);
    const action = score >= th.hide ? 'hide' : score >= th.blur ? 'blur' : 'keep';
    return { score, action, reasons, allowed: false };
  }

  // Nhãn do chính Facebook gắn khi người đăng khai báo tiếp thị liên kết hợp lệ cho bài của họ.
  const COMMISSION_RE = /(đủ điều kiện nhận tiền hoa hồng|eligible to earn (a )?commissions?)/i;
  const hasCommissionLabel = (text) => COMMISSION_RE.test(String(text || '').normalize('NFC'));

  return { analyze, emptyUser, THRESHOLDS, hasCommissionLabel };
});
