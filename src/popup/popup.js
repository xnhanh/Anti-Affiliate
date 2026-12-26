const REPO = 'xnhanh/anti-affiliate';
const $ = (id) => document.getElementById(id);
let user = AA.emptyUser();
let sens = 'normal';

async function load() {
  const st = await chrome.storage.local.get(['settings', 'userRules', 'autoLog', 'autoErr', 'health']);
  const s = Object.assign({ enabled: true, sensitivity: 'normal', autoHideOn: false, autoHideThreshold: 85, autoPerMin: 3, autoPerHour: 30, autoPerDay: 100, autoGapMin: 6, autoGapMax: 15, allowOwnAffiliate: true }, st.settings);
  $('enabled').checked = s.enabled;
  $('auto').checked = !!s.autoHideOn;
  $('own').checked = s.allowOwnAffiliate !== false;
  $('thr').value = s.autoHideThreshold;
  $('thr-v').textContent = s.autoHideThreshold;
  $('thr-low').hidden = Number(s.autoHideThreshold) >= 80;
  ['autoPerMin', 'autoPerHour', 'autoPerDay', 'autoGapMin', 'autoGapMax'].forEach((k) => { $(k).value = s[k]; });
  setSens(s.sensitivity);
  user = AA.sanitize(st.userRules);
  drawState();
  const log = (st.autoLog || []).map((x) => ({ t: x.t, score: x.score, why: x.why || '', host: x.host || '' }));
  if ((st.autoLog || []).some((x) => 'name' in x || 'snippet' in x)) await chrome.storage.local.set({ autoLog: log });
  drawLog(log);
  drawErr(st.autoErr);
  drawHealth(st.health);
  draw();
}

function setSens(v) {
  sens = v;
  document.querySelectorAll('#sens button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
}

function drawState() {
  $('state').textContent = $('enabled').checked ? 'Đang bảo vệ' : 'Đã tắt';
}

function draw() {
  $('s-dom').textContent = user.blockDomains.length;
  $('s-fp').textContent = user.blockFingerprints.length;
  $('stats').textContent = user.blockFingerprints.length + ' nội dung mẫu · ' + user.blockAuthors.length +
    ' người bị chặn · ' + user.allowFingerprints.length + ' mục cho phép';
  const ul = $('domains');
  ul.textContent = '';
  if (!user.blockDomains.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Chưa có. Bấm nút khiên trên bình luận để dạy.';
    ul.append(li);
  }
  user.blockDomains.forEach((d) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = d;
    const b = document.createElement('button');
    b.textContent = '×';
    b.title = 'Xoá';
    b.onclick = () => { user.blockDomains = user.blockDomains.filter((x) => x !== d); save(); };
    li.append(span, b);
    ul.append(li);
  });
}

function drawErr(e) {
  const n = $('auto-err');
  n.hidden = !e;
  if (e) n.textContent = 'Lần thử gần nhất không thành công: ' + e.reason;
}

function drawHealth(h) {
  const n = $('health-warn');
  n.hidden = !h;
  if (h) n.textContent = 'Không nhận diện được bài/bình luận trên trang này (mã: ' + h.reason + '). Có thể Facebook vừa đổi giao diện. Vào tab nâng cao, bấm "Chẩn đoán" rồi gửi báo cáo lên GitHub.';
}

function drawLog(l) {
  $('s-auto').textContent = l.length;
  const ul = $('autolog');
  ul.textContent = '';
  if (!l.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Chưa có bình luận nào được tự ẩn.';
    ul.append(li);
  }
  l.slice(0, 6).forEach((x) => {
    const li = document.createElement('li');
    li.textContent = new Date(x.t).toLocaleTimeString('vi-VN') + ' · ' + x.score + ' điểm' + (x.host ? ' · ' + x.host : '') + (x.why ? ' · ' + x.why : '');
    ul.append(li);
  });
}

async function save() { await chrome.storage.local.set({ userRules: user }); draw(); }
const clamp = (id, d, lo, hi) => Math.min(hi, Math.max(lo, Number($(id).value) || d));
async function saveSettings() {
  drawState();
  await chrome.storage.local.set({ settings: {
    enabled: $('enabled').checked, sensitivity: sens, autoHideOn: $('auto').checked, allowOwnAffiliate: $('own').checked,
    autoHideThreshold: Math.min(100, Math.max(60, Number($('thr').value) || 85)),
    autoPerMin: clamp('autoPerMin', 3, 1, 10), autoPerHour: clamp('autoPerHour', 30, 1, 120), autoPerDay: clamp('autoPerDay', 100, 1, 400),
    autoGapMin: clamp('autoGapMin', 6, 3, 120), autoGapMax: Math.max(clamp('autoGapMin', 6, 3, 120), clamp('autoGapMax', 15, 3, 300))
  } });
}

document.querySelectorAll('.tabs button').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'tab-' + b.dataset.tab));
  };
});
document.querySelectorAll('#sens button').forEach((b) => { b.onclick = () => { setSens(b.dataset.v); saveSettings(); }; });
$('enabled').onchange = saveSettings;
$('auto').onchange = () => {
  if ($('auto').checked) { $('auto').checked = false; $('auto-warn').hidden = false; } // chỉ bật sau khi người dùng xác nhận rủi ro
  else saveSettings();
};
$('warn-ok').onclick = () => { $('auto').checked = true; $('auto-warn').hidden = true; saveSettings(); };
$('warn-cancel').onclick = () => { $('auto-warn').hidden = true; };
$('thr').oninput = () => { $('thr-v').textContent = $('thr').value; $('thr-low').hidden = Number($('thr').value) >= 80; };
$('thr').onchange = saveSettings;
$('own').onchange = saveSettings;
['autoPerMin', 'autoPerHour', 'autoPerDay', 'autoGapMin', 'autoGapMax'].forEach((k) => { $(k).onchange = saveSettings; });
$('clearlog').onclick = async () => { await chrome.storage.local.set({ autoLog: [] }); drawLog([]); };

async function sendToTab(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return chrome.tabs.sendMessage(tab.id, msg);
}
$('cleanup').onclick = async () => {
  try { await sendToTab({ type: 'aa-cleanup' }); window.close(); }
  catch (e) { $('cleanup').textContent = 'Hãy mở Facebook hoặc YouTube, tải lại trang (F5) rồi thử lại'; }
};
$('diag').onclick = async () => {
  try {
    const r = await sendToTab({ type: 'aa-diagnose' });
    $('json').value = JSON.stringify(r, null, 1);
    $('json').select();
    document.execCommand('copy');
    $('diag').textContent = 'Đã sao chép. Dán vào trang báo lỗi vừa mở';
    chrome.tabs.create({ url: 'https://github.com/' + REPO + '/issues/new?template=bao-loi-nhan-dien.yml' });
  } catch (e) { $('diag').textContent = 'Hãy mở Facebook hoặc YouTube, tải lại trang (F5) rồi thử lại'; }
};
$('export').onclick = () => { $('json').value = JSON.stringify(user); };
$('import').onclick = () => {
  try { user = AA.sanitize(JSON.parse($('json').value)); save(); } catch (e) { $('json').value = 'JSON không hợp lệ'; }
};
$('share').onclick = () => {
  if (user.blockDomains.length) chrome.tabs.create({ url: AA.shareIssueUrl(REPO, user.blockDomains) });
};
chrome.storage.onChanged.addListener((ch) => {
  if (ch.autoLog) drawLog(ch.autoLog.newValue || []);
  if (ch.autoErr) drawErr(ch.autoErr.newValue);
  if (ch.health) drawHealth(ch.health.newValue);
});
load();
