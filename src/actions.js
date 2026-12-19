import { findDuplicateSets, extraTabs, colorFor, dotFor, markTitle, stripMark } from './duplicates.js';
import { getSettings } from './settings.js';

// Groups that UniTabs creates start with this mark, so it never touches the user's own groups.
export const GROUP_MARK = '⧉ ';
const RECENT_LIMIT = 5;

// Chrome colors duplicates with tab groups. Safari has no tab group API, so it puts a colored dot in the title.
export const canGroup = Boolean(chrome.tabGroups && chrome.tabs.group);
export const canMarkTitles = !canGroup && Boolean(chrome.scripting?.executeScript);
export const canColor = canGroup || canMarkTitles;

export async function getDuplicateSets() {
  const [tabs, settings] = await Promise.all([chrome.tabs.query({ windowType: 'normal' }), getSettings()]);
  return findDuplicateSets(tabs, settings);
}

export function hostLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

async function ourGroups() {
  if (!canGroup) return [];
  return (await chrome.tabGroups.query({})).filter((g) => g.title?.startsWith(GROUP_MARK));
}

// Removes UniTabs groups that no longer hold a duplicate (for example after a merge).
export async function cleanupGroups() {
  for (const group of await ourGroups()) {
    const tabs = await chrome.tabs.query({ groupId: group.id });
    if (tabs.length < 2) await chrome.tabs.ungroup(tabs.map((t) => t.id));
  }
}

// Puts the copies of each page in a colored tab group, one group per window.
// Tabs that are already in the user's own groups stay where they are.
export async function colorDuplicates() {
  if (canMarkTitles) return markTitles(true);
  if (!canGroup) return;
  const ours = new Set((await ourGroups()).map((g) => g.id));
  for (const set of await getDuplicateSets()) {
    const byWindow = new Map();
    for (const tab of set.tabs) {
      if (tab.pinned || (tab.groupId !== -1 && !ours.has(tab.groupId))) continue;
      if (!byWindow.has(tab.windowId)) byWindow.set(tab.windowId, []);
      byWindow.get(tab.windowId).push(tab.id);
    }
    for (const [windowId, tabIds] of byWindow) {
      if (tabIds.length < 2) continue;
      const groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
      await chrome.tabGroups.update(groupId, { title: GROUP_MARK + hostLabel(set.tabs[0].url), color: colorFor(set.key) });
    }
  }
}

export async function uncolorDuplicates() {
  if (canMarkTitles) return markTitles(false);
  for (const group of await ourGroups()) {
    const tabs = await chrome.tabs.query({ groupId: group.id });
    if (tabs.length) await chrome.tabs.ungroup(tabs.map((t) => t.id));
  }
}

// Runs inside the page, so it cannot use imports: the dots arrive as an argument.
function setPageTitle(title) {
  if (document.title !== title) document.title = title;
}

// Adds a colored dot to the title of each duplicate tab, and removes stale dots.
async function markTitles(on) {
  const dotByTab = new Map();
  if (on) {
    for (const set of await getDuplicateSets()) {
      for (const tab of set.tabs) dotByTab.set(tab.id, dotFor(set.key));
    }
  }
  for (const tab of await chrome.tabs.query({ windowType: 'normal' })) {
    const title = tab.title ?? '';
    const dot = dotByTab.get(tab.id);
    const wanted = dot ? markTitle(title, dot) : stripMark(title);
    if (wanted === title) continue;
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: setPageTitle, args: [wanted] });
    } catch (error) {
      // Pages Safari does not let extensions touch (settings, other extensions) keep their title.
      console.error('UniTabs: cannot mark tab title', tab.url, error);
    }
  }
}


// Closes every copy except the keeper. Returns the number of closed tabs.
export async function mergeSets(sets) {
  const ids = sets.flatMap((set) => extraTabs(set).map((t) => t.id));
  if (ids.length) await chrome.tabs.remove(ids);
  await cleanupGroups();
  if (canMarkTitles) await markTitles((await getSettings()).colorDuplicates);
  const { closedCount } = await getSettings();
  await chrome.storage.local.set({ closedCount: closedCount + ids.length });
  return ids.length;
}

export async function addRecent(entries) {
  const { recent = [] } = await chrome.storage.session.get('recent');
  await chrome.storage.session.set({ recent: [...entries, ...recent].slice(0, RECENT_LIMIT) });
}

export async function getRecent() {
  return (await chrome.storage.session.get('recent')).recent ?? [];
}
