import { urlKey } from './normalize.js';
import { getSettings } from './settings.js';
import { getDuplicateSets, colorDuplicates, uncolorDuplicates, cleanupGroups, addRecent, mergeSets, canMarkTitles } from './actions.js';

// Our own choice: long enough for Chrome to restore a large session at startup.
const STARTUP_GRACE_MS = 10_000;
const MENU_ID = 'open-allow-duplicate';
const BADGE_COLOR = '#E8590C';

// Tabs that may still be closed: created after startup, before their first real page settles.
// shortcut: kept in memory, so a service worker restart forgets fresh tabs; move to storage.session if that shows up.
const freshTabs = new Map();
const closingTabs = new Set();
const allowOnceKeys = new Set();
let startupUntil = 0;
let queue = Promise.resolve();

function enqueue(job) {
  queue = queue.then(job).catch((error) => console.error('UniTabs:', error));
}

async function getTab(tabId) {
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return null; // the tab closed before its event ran
  }
}

function markFresh(tabId) {
  if (Date.now() < startupUntil || freshTabs.has(tabId)) return;
  freshTabs.set(tabId, { committedHttp: false });
}

// Badge = number of extra copies open now. Colors follow the same sets when the user turned them on.
async function refresh() {
  const settings = await getSettings();
  const sets = await getDuplicateSets();
  const extra = sets.reduce((n, set) => n + set.tabs.length - 1, 0);
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  await chrome.action.setBadgeText({ text: extra ? String(extra) : '' });
  await chrome.action.setTitle({ title: extra ? `UniTabs: ${extra} duplicate tab(s)` : 'UniTabs: no duplicate tabs' });
  await (settings.colorDuplicates ? colorDuplicates() : uncolorDuplicates());
  await cleanupGroups();
}

async function check(tabId, url) {
  if (!freshTabs.has(tabId) || closingTabs.has(tabId)) return;
  const settings = await getSettings();
  if (settings.paused) return;
  const key = urlKey(url, settings);
  if (!key) return;
  if (allowOnceKeys.delete(key)) {
    freshTabs.delete(tabId);
    return;
  }

  const tab = await getTab(tabId);
  if (!tab) return;
  const win = await chrome.windows.get(tab.windowId);
  if (win.type !== 'normal') return; // login and payment popups talk to their opener

  const tabs = await chrome.tabs.query({ windowType: 'normal' });
  const matches = tabs.filter((t) => t.id !== tabId && !closingTabs.has(t.id) && t.incognito === tab.incognito
    && urlKey(t.pendingUrl || t.url, settings) === key);
  if (!matches.length) return;

  const group = [tab, ...matches];
  const keeper = matches.find((t) => !freshTabs.has(t.id)) ?? group.reduce((a, b) => (a.id < b.id ? a : b));
  const losers = group.filter((t) => t.id !== keeper.id && freshTabs.has(t.id));
  if (!losers.length) return;

  for (const t of losers) {
    closingTabs.add(t.id);
    freshTabs.delete(t.id);
  }
  await chrome.tabs.remove(losers.map((t) => t.id));

  if (losers.some((t) => t.active)) {
    await chrome.tabs.update(keeper.id, { active: true });
    await chrome.windows.update(keeper.windowId, { focused: true });
  }
  if (!tab.incognito) {
    await addRecent([{ url, title: keeper.title || url, at: Date.now() }]);
  }
  await chrome.storage.local.set({ closedCount: settings.closedCount + losers.length });
}

async function onCommitted(details) {
  if (details.frameId !== 0 || details.documentLifecycle === 'prerender') return;
  const state = freshTabs.get(details.tabId);
  if (!state) return;
  // Safari sends no transitionQualifiers; then only the first page of a new tab is checked.
  if (state.committedHttp && !details.transitionQualifiers?.includes('client_redirect')) {
    freshTabs.delete(details.tabId); // a later navigation in the same tab keeps its back history
    return;
  }
  await check(details.tabId, details.url);
  if (/^https?:/.test(details.url) && freshTabs.has(details.tabId)) state.committedHttp = true;
}

chrome.runtime.onStartup.addListener(() => {
  startupUntil = Date.now() + STARTUP_GRACE_MS;
  enqueue(refresh);
});

chrome.runtime.onInstalled.addListener(async () => {
  // onInstalled also fires on update, when the menu item can already exist.
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: MENU_ID, title: 'Open link in new tab (allow duplicate)', contexts: ['link'] });
  enqueue(refresh);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  enqueue(async () => {
    const key = urlKey(info.linkUrl, await getSettings());
    if (key) allowOnceKeys.add(key);
    await chrome.tabs.create({ url: info.linkUrl, openerTabId: tab?.id, index: tab ? tab.index + 1 : undefined });
  });
});

chrome.tabs.onCreated.addListener((tab) => {
  markFresh(tab.id);
  enqueue(() => check(tab.id, tab.pendingUrl || tab.url));
});

// Chrome only. Safari finds the same tabs a little later, in onCommitted.
chrome.webNavigation.onCreatedNavigationTarget?.addListener((details) => {
  markFresh(details.tabId);
  enqueue(() => check(details.tabId, details.url));
});

chrome.webNavigation.onCommitted.addListener((details) => {
  enqueue(() => onCommitted(details));
  if (details.frameId === 0) enqueue(refresh);
});

chrome.webNavigation.onHistoryStateUpdated?.addListener((details) => {
  if (details.frameId === 0) enqueue(refresh);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  freshTabs.delete(tabId);
  closingTabs.delete(tabId);
  enqueue(refresh);
});

chrome.tabs.onAttached.addListener(() => enqueue(refresh));

// Safari: a page that sets its own title drops the dot, so mark it again.
// No loop: markTitle is idempotent, so the second refresh finds nothing to change.
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (canMarkTitles && changeInfo.title !== undefined) enqueue(refresh);
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'merge-duplicates') enqueue(async () => mergeSets(await getDuplicateSets()));
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ['colorDuplicates', 'ignoreFragment', 'allowList'].some((k) => k in changes)) enqueue(refresh);
});
