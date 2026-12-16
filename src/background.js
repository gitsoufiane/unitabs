import { urlKey } from './normalize.js';
import { getSettings } from './settings.js';

// Our own choice: long enough for Chrome to restore a large session at startup.
const STARTUP_GRACE_MS = 10_000;
const MENU_ID = 'open-allow-duplicate';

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

async function updateBadge(unseenCount) {
  await chrome.action.setBadgeText({ text: unseenCount ? String(unseenCount) : '' });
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

  const background = !losers.some((t) => t.active);
  if (!background) {
    await chrome.tabs.update(keeper.id, { active: true });
    await chrome.windows.update(keeper.windowId, { focused: true });
  }
  const unseenCount = settings.unseenCount + (background ? losers.length : 0);
  await chrome.storage.local.set({ closedCount: settings.closedCount + losers.length, unseenCount });
  await updateBadge(unseenCount);
}

async function onCommitted(details) {
  if (details.frameId !== 0 || details.documentLifecycle === 'prerender') return;
  const state = freshTabs.get(details.tabId);
  if (!state) return;
  if (state.committedHttp && !details.transitionQualifiers.includes('client_redirect')) {
    freshTabs.delete(details.tabId); // a later navigation in the same tab keeps its back history
    return;
  }
  await check(details.tabId, details.url);
  if (/^https?:/.test(details.url) && freshTabs.has(details.tabId)) state.committedHttp = true;
}

chrome.runtime.onStartup.addListener(() => {
  startupUntil = Date.now() + STARTUP_GRACE_MS;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: MENU_ID, title: 'Open link in new tab (allow duplicate)', contexts: ['link'] });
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

chrome.webNavigation.onCreatedNavigationTarget.addListener((details) => {
  markFresh(details.tabId);
  enqueue(() => check(details.tabId, details.url));
});

chrome.webNavigation.onCommitted.addListener((details) => enqueue(() => onCommitted(details)));

chrome.tabs.onRemoved.addListener((tabId) => {
  freshTabs.delete(tabId);
  closingTabs.delete(tabId);
});
