const REPO = 'xnhanh/anti-affiliate';
const $ = (id) => document.getElementById(id);
let user = AA.emptyUser();

async function load() {
  const st = await chrome.storage.local.get(['settings', 'userRules']);
  const s = Object.assign({ enabled: true, sensitivity: 'normal' }, st.settings);
  $('enabled').checked = s.enabled;
  $('sens').value = s.sensitivity;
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
  await chrome.storage.local.set({ settings: { enabled: $('enabled').checked, sensitivity: $('sens').value } });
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
