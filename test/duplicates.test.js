import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicateSets, extraTabs, colorFor, GROUP_COLORS } from '../src/duplicates.js';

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
