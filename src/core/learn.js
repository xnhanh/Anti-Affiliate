/* "Dạy" tiện ích: biến một lần bấm của người dùng thành luật cục bộ. */
(function (root, factory) {
  const cjs = typeof require === 'function' && typeof module === 'object';
  const N = cjs ? require('./normalize') : root.AA;
  const S = cjs ? require('./scorer') : root.AA;
  const api = factory(N, S);
  if (cjs) module.exports = api;
  else root.AA = Object.assign(root.AA || {}, api);
})(typeof self !== 'undefined' ? self : this, function (N, S) {
  const MAX_FP = 200;
  const SIM = 0.6;

  function clone(u) {
    return JSON.parse(JSON.stringify(Object.assign(S.emptyUser(), u || {})));
  }
  const without = (list, pred) => list.filter((x) => !pred(x));

  function learnSpam(user, item, rules, opts) {
    const u = clone(user);
    const fp = N.fingerprint(item.text || '');
    const never = (rules && rules.neverBlockHosts) || [];
    const hosts = new Set(
      N.extractUrls(item.text || '').concat(item.links || [])
        .map((x) => N.parseUrl(x)).filter(Boolean).map((p) => p.host)
        .filter((h) => !never.some((n) => N.hostMatches(h, n)))
    );
    hosts.forEach((h) => { if (!u.blockDomains.includes(h)) u.blockDomains.push(h); });
    if (fp.length && !u.blockFingerprints.some((f) => N.similarity(fp, f) >= SIM)) {
      u.blockFingerprints.push(fp);
      if (u.blockFingerprints.length > MAX_FP) u.blockFingerprints.shift();
    }
    if (opts && opts.withAuthor && item.authorId && !u.blockAuthors.includes(item.authorId)) {
      u.blockAuthors.push(item.authorId);
    }
    // Mâu thuẫn với "cho phép" cũ thì gỡ cho phép.
    u.allowFingerprints = without(u.allowFingerprints, (f) => N.similarity(fp, f) >= SIM);
    if (opts && opts.withAuthor) u.allowAuthors = without(u.allowAuthors, (a) => a === item.authorId);
    return u;
  }

  function learnNotSpam(user, item, opts) {
    const u = clone(user);
    const fp = N.fingerprint(item.text || '');
    if (fp.length && !u.allowFingerprints.some((f) => N.similarity(fp, f) >= SIM)) {
      u.allowFingerprints.push(fp);
      if (u.allowFingerprints.length > MAX_FP) u.allowFingerprints.shift();
    }
    if (opts && opts.withAuthor && item.authorId && !u.allowAuthors.includes(item.authorId)) {
      u.allowAuthors.push(item.authorId);
    }
    u.blockFingerprints = without(u.blockFingerprints, (f) => N.similarity(fp, f) >= SIM);
    if (opts && opts.withAuthor) u.blockAuthors = without(u.blockAuthors, (a) => a === item.authorId);
    return u;
  }

  // Nhập luật từ bên ngoài: chỉ nhận đúng kiểu, giới hạn kích thước.
  function sanitize(obj) {
    const u = S.emptyUser();
    const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.length < 200).slice(0, 2000) : []);
    const fps = (a) => (Array.isArray(a) ? a.filter((f) => Array.isArray(f) && f.every(Number.isInteger)).slice(0, MAX_FP).map((f) => f.slice(0, 40)) : []);
    if (obj && typeof obj === 'object') {
      u.blockDomains = strs(obj.blockDomains).map((s) => s.toLowerCase());
      u.blockAuthors = strs(obj.blockAuthors);
      u.allowAuthors = strs(obj.allowAuthors);
      u.blockFingerprints = fps(obj.blockFingerprints);
      u.allowFingerprints = fps(obj.allowFingerprints);
    }
    return u;
  }

  // Link tạo issue GitHub chỉ chứa tên miền (không có nội dung bài, không có người đăng).
  function shareIssueUrl(repo, domains) {
    const body = 'Đề xuất thêm tên miền spam affiliate (ẩn danh, chỉ tên miền):\n\n' +
      domains.map((d) => '- `' + d + '`').join('\n') + '\n';
    return 'https://github.com/' + repo + '/issues/new?title=' + encodeURIComponent('Đề xuất luật: ' + domains.length + ' tên miền') +
      '&body=' + encodeURIComponent(body);
  }

  return { learnSpam, learnNotSpam, sanitize, shareIssueUrl };
});
