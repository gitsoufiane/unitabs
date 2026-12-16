import { urlKey } from './normalize.js';

// Keeper first: the tab the user looks at, then a pinned tab, then the oldest.
function keeperOrder(a, b) {
  return (b.active - a.active) || (b.pinned - a.pinned) || (a.id - b.id);
}

// Groups open tabs that show the same page. Each set has 2+ tabs, keeper first.
export function findDuplicateSets(tabs, settings) {
  const byKey = new Map();
  for (const tab of tabs) {
    const key = urlKey(tab.pendingUrl || tab.url, settings);
    if (!key) continue;
    const scoped = `${tab.incognito ? 'incognito' : 'normal'}|${key}`;
    if (!byKey.has(scoped)) byKey.set(scoped, []);
    byKey.get(scoped).push(tab);
  }
  return [...byKey.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([key, group]) => ({ key, tabs: [...group].sort(keeperOrder) }));
}

// Tabs that "merge" closes: every copy except the keeper. Pinned tabs are never closed.
export function extraTabs(set) {
  return set.tabs.slice(1).filter((t) => !t.pinned);
}

export const GROUP_COLORS = ['orange', 'pink', 'purple', 'cyan', 'red', 'blue', 'yellow', 'green'];

// Same page, same color, so colors do not jump when other sets change.
export function colorFor(key) {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return GROUP_COLORS[hash % GROUP_COLORS.length];
}
