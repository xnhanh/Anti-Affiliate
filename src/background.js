// Cung cấp luật mặc định cho content script (không cần quyền truy cập mạng).
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'getRules') {
    fetch(chrome.runtime.getURL('rules/default-rules.json'))
      .then((r) => r.json())
      .then(sendResponse)
      .catch(() => sendResponse(null));
    return true;
  }
});
