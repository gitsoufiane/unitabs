import { findDuplicateSets, extraTabs, colorFor } from './duplicates.js';
import { getSettings } from './settings.js';

// Groups that UniTabs creates start with this mark, so it never touches the user's own groups.
export const GROUP_MARK = '⧉ ';
const RECENT_LIMIT = 5;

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
  for (const group of await ourGroups()) {
    const tabs = await chrome.tabs.query({ groupId: group.id });
    if (tabs.length) await chrome.tabs.ungroup(tabs.map((t) => t.id));
  }
}

// Closes every copy except the keeper. Returns the number of closed tabs.
export async function mergeSets(sets) {
  const ids = sets.flatMap((set) => extraTabs(set).map((t) => t.id));
  if (ids.length) await chrome.tabs.remove(ids);
  await cleanupGroups();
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
