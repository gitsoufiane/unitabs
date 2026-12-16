import { urlKey } from './normalize.js';
import { getSettings } from './settings.js';

const $ = (id) => document.getElementById(id);

async function render() {
  const s = await getSettings();
  $('paused').checked = s.paused;
  $('ignoreFragment').checked = s.ignoreFragment;
  $('allowList').value = s.allowList.join('\n');
  $('stats').textContent = `Duplicate tabs closed: ${s.closedCount}`;
}

// Keeps the oldest tab of each page. Pinned tabs are never closed.
async function closeDuplicates() {
  const settings = await getSettings();
  const tabs = (await chrome.tabs.query({ windowType: 'normal' })).sort((a, b) => a.id - b.id);
  const seen = new Set();
  const toClose = [];
  for (const tab of tabs) {
    const key = urlKey(tab.pendingUrl || tab.url, settings);
    if (!key) continue;
    const scoped = `${tab.incognito}|${key}`;
    if (seen.has(scoped)) {
      if (!tab.pinned) toClose.push(tab.id);
    } else {
      seen.add(scoped);
    }
  }
  if (toClose.length) await chrome.tabs.remove(toClose);
  await chrome.storage.local.set({ closedCount: settings.closedCount + toClose.length });
  return toClose.length;
}

$('paused').addEventListener('change', (e) => chrome.storage.local.set({ paused: e.target.checked }));
$('ignoreFragment').addEventListener('change', (e) => chrome.storage.local.set({ ignoreFragment: e.target.checked }));
$('allowList').addEventListener('change', (e) => chrome.storage.local.set({
  allowList: e.target.value.split('\n').map((d) => d.trim()).filter(Boolean),
}));
$('closeNow').addEventListener('click', async () => {
  const count = await closeDuplicates();
  $('result').textContent = `Closed ${count} tab(s).`;
  await render();
});

await chrome.storage.local.set({ unseenCount: 0 });
await chrome.action.setBadgeText({ text: '' });
await render();
