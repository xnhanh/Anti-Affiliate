const REPO = 'xnhanh/anti-affiliate';
const $ = (id) => document.getElementById(id);
let user = AA.emptyUser();

async function load() {
  const st = await chrome.storage.local.get(['settings', 'userRules']);
  const s = Object.assign({ enabled: true, sensitivity: 'normal', autoHide: true, autoHideThreshold: 85 }, st.settings);
  $('enabled').checked = s.enabled;
  $('sens').value = s.sensitivity;
  $('auto').checked = s.autoHide;
  $('thr').value = s.autoHideThreshold;
  drawLog((await chrome.storage.local.get('autoLog')).autoLog || []);
  user = AA.sanitize(st.userRules);
  draw();
}

function draw() {
  $('stats').textContent = user.blockDomains.length + ' tên miền · ' + user.blockFingerprints.length +
    ' nội dung mẫu · ' + user.blockAuthors.length + ' người bị chặn · ' + user.allowFingerprints.length + ' mục cho phép';
  const ul = $('domains');
  ul.textContent = '';
  user.blockDomains.forEach((d) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = d;
    const b = document.createElement('button');
    b.textContent = 'Xoá';
    b.onclick = () => { user.blockDomains = user.blockDomains.filter((x) => x !== d); save(); };
    li.append(span, b);
    ul.append(li);
  });
}

async function save() { await chrome.storage.local.set({ userRules: user }); draw(); }
async function saveSettings() {
  await chrome.storage.local.set({ settings: {
    enabled: $('enabled').checked, sensitivity: $('sens').value, autoHide: $('auto').checked,
    autoHideThreshold: Math.min(100, Math.max(60, Number($('thr').value) || 85))
  } });
}

$('cleanup').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { await chrome.tabs.sendMessage(tab.id, { type: 'aa-cleanup' }); window.close(); }
  catch (e) { $('cleanup').textContent = 'Hãy mở trang Facebook rồi thử lại'; }
};
$('diag').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const r = await chrome.tabs.sendMessage(tab.id, { type: 'aa-diagnose' });
    $('json').value = JSON.stringify(r, null, 1);
    $('json').select();
    document.execCommand('copy');
    $('diag').textContent = 'Đã sao chép, hãy dán cho mình';
  } catch (e) { $('diag').textContent = 'Hãy mở trang Facebook rồi thử lại'; }
};
function drawLog(l) {
  const ul = $('autolog');
  ul.textContent = '';
  const head = document.createElement('li');
  head.textContent = 'Đã tự ẩn: ' + l.length + ' bình luận';
  ul.append(head);
  l.slice(0, 5).forEach((x) => {
    const li = document.createElement('li');
    li.textContent = new Date(x.t).toLocaleTimeString('vi-VN') + ' · ' + x.score + ' · ' + (x.name || '?') + ': ' + x.snippet;
    li.style.fontSize = '11px';
    ul.append(li);
  });
}
$('auto').onchange = saveSettings;
$('thr').onchange = saveSettings;
$('clearlog').onclick = async () => { await chrome.storage.local.set({ autoLog: [] }); drawLog([]); };
$('enabled').onchange = saveSettings;
$('sens').onchange = saveSettings;
$('export').onclick = () => { $('json').value = JSON.stringify(user); };
$('import').onclick = () => {
  try { user = AA.sanitize(JSON.parse($('json').value)); save(); } catch (e) { $('json').value = 'JSON không hợp lệ'; }
};
$('share').onclick = () => {
  if (user.blockDomains.length) chrome.tabs.create({ url: AA.shareIssueUrl(REPO, user.blockDomains) });
};
load();
