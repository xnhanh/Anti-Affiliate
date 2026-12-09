// Chặn thay đổi nguy hiểm: quyền manifest, gọi mạng, innerHTML. Chạy: node scripts/check-safety.js
const fs = require('fs');
const path = require('path');
const errors = [];

const m = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const perms = JSON.stringify([...(m.permissions || [])].sort());
if (perms !== JSON.stringify(['storage'])) errors.push('manifest: permissions phải đúng ["storage"], hiện là ' + perms);
for (const k of ['host_permissions', 'optional_permissions', 'optional_host_permissions', 'externally_connectable', 'web_accessible_resources'])
  if (m[k]) errors.push('manifest: không được thêm ' + k);
const hosts = (m.content_scripts || []).flatMap(c => c.matches || []);
for (const h of hosts) if (!/^https:\/\/(www|web|m)\.facebook\.com\/\*$/.test(h) && !/^https:\/\/(www|m)\.youtube\.com\/\*$/.test(h)) errors.push('manifest: matches ngoài Facebook/YouTube: ' + h);

const banned = [
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bsendBeacon\b/, 'sendBeacon'],
  [/\.innerHTML\b|\.outerHTML\s*=|insertAdjacentHTML/, 'innerHTML/outerHTML/insertAdjacentHTML'],
  [/\beval\s*\(|new\s+Function\s*\(/, 'eval/new Function'],
  [/<script[^>]+src=["']https?:/i, 'script từ xa'],
];
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}
for (const f of walk('src').filter(f => /\.(js|html)$/.test(f))) {
  const t = fs.readFileSync(f, 'utf8');
  for (const [re, name] of banned) if (re.test(t)) errors.push(f + ': cấm dùng ' + name);
  for (const mm of t.matchAll(/\bfetch\s*\(\s*([^)]*)/g))
    if (!/^chrome\.runtime\.getURL\(/.test(mm[1].trim())) errors.push(f + ': fetch chỉ được dùng với chrome.runtime.getURL(...)');
}

if (errors.length) {
  console.error('Kiểm tra an toàn thất bại:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('Kiểm tra an toàn: đạt');
