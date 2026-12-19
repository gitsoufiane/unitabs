import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicateSets, extraTabs, colorFor, GROUP_COLORS, dotFor, TITLE_DOTS, markTitle, stripMark } from '../src/duplicates.js';

const settings = { ignoreFragment: false, allowList: [] };
const tab = (id, url, extra = {}) => ({ id, url, active: false, pinned: false, incognito: false, ...extra });

test('finds sets of the same page and ignores unique and skipped tabs', () => {
  const sets = findDuplicateSets([
    tab(1, 'https://a.com/x'), tab(2, 'https://www.a.com/x/?utm_source=m'), tab(3, 'https://b.com'),
    tab(4, 'chrome://newtab/'), tab(5, 'chrome://newtab/'),
  ], settings);
  assert.equal(sets.length, 1);
  assert.deepEqual(sets[0].tabs.map((t) => t.id), [1, 2]);
});

test('keeper is the active tab, then pinned, then the oldest', () => {
  const [set] = findDuplicateSets([tab(1, 'https://a.com'), tab(2, 'https://a.com', { pinned: true }),
    tab(3, 'https://a.com', { active: true })], settings);
  assert.deepEqual(set.tabs.map((t) => t.id), [3, 2, 1]);
  const [oldest] = findDuplicateSets([tab(9, 'https://a.com'), tab(4, 'https://a.com')], settings);
  assert.equal(oldest.tabs[0].id, 4);
});

test('incognito and normal tabs never form one set', () => {
  assert.equal(findDuplicateSets([tab(1, 'https://a.com'), tab(2, 'https://a.com', { incognito: true })], settings).length, 0);
});

test('pendingUrl counts for tabs that are still loading', () => {
  assert.equal(findDuplicateSets([tab(1, 'https://a.com'), tab(2, '', { pendingUrl: 'https://a.com' })], settings).length, 1);
});

test('extraTabs keeps the keeper and pinned copies', () => {
  const [set] = findDuplicateSets([tab(1, 'https://a.com', { active: true }), tab(2, 'https://a.com', { pinned: true }),
    tab(3, 'https://a.com')], settings);
  assert.deepEqual(extraTabs(set).map((t) => t.id), [3]);
});

test('colorFor is stable and returns a Chrome group color', () => {
  assert.equal(colorFor('a.com/x'), colorFor('a.com/x'));
  assert.ok(GROUP_COLORS.includes(colorFor('anything')));
});

test('tabs in different groups and windows still form one set', () => {
  const sets = findDuplicateSets([tab(1, 'https://a.com', { groupId: 5, windowId: 1 }),
    tab(2, 'https://a.com', { groupId: 9, windowId: 2 }), tab(3, 'https://a.com', { groupId: -1, windowId: 1 })], settings);
  assert.equal(sets.length, 1);
  assert.equal(sets[0].tabs.length, 3);
});

test('title marker adds one dot, never stacks, and strips cleanly', () => {
  const dot = dotFor('a.com/x');
  assert.ok(TITLE_DOTS.includes(dot));
  assert.equal(dotFor('a.com/x'), dot);
  const marked = markTitle('Inbox', dot);
  assert.equal(marked, `${dot} Inbox`);
  assert.equal(markTitle(marked, TITLE_DOTS[0]), `${TITLE_DOTS[0]} Inbox`);
  assert.equal(stripMark(marked), 'Inbox');
  assert.equal(stripMark('🟠Inbox'), '🟠Inbox');
});
