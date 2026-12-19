import { getSettings } from './settings.js';
import { getDuplicateSets, mergeSets, colorDuplicates, uncolorDuplicates, getRecent, hostLabel, canGroup, canMarkTitles } from './actions.js';
import { colorFor, dotFor } from './duplicates.js';

// Chrome tab group colors, so the dot in the popup matches the group in the tab strip.
const GROUP_HEX = { grey: '#5f6368', blue: '#1a73e8', red: '#d93025', yellow: '#f9ab00', green: '#188038',
  pink: '#d01884', purple: '#a142f4', cyan: '#007b83', orange: '#fa903e' };

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

function favicon(tab) {
  if (tab.favIconUrl && /^(https?|data):/.test(tab.favIconUrl)) {
    const img = el('img', { className: 'fav', src: tab.favIconUrl, alt: '' });
    img.addEventListener('error', () => img.replaceWith(letterIcon(tab)), { once: true });
    return img;
  }
  return letterIcon(tab);
}

function letterIcon(tab) {
  return el('span', { className: 'fav fav-letter', ariaHidden: 'true' }, hostLabel(tab.url).charAt(0).toUpperCase());
}

async function focusTab(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

function ago(time) {
  const min = Math.round((Date.now() - time) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  return `${Math.round(min / 60)} h ago`;
}

function renderSet(set, windowCount) {
  const keeper = set.tabs[0];
  const copies = el('ul', { className: 'copies', hidden: true });
  set.tabs.forEach((tab, i) => {
    const tags = [];
    if (i === 0) tags.push(el('span', { className: 'tag' }, 'kept'));
    if (tab.pinned) tags.push(el('span', { className: 'tag' }, 'pinned'));
    if (windowCount > 1) tags.push(el('span', { className: 'tag' }, `window ${tab.windowIndex}`));
    const show = el('button', { type: 'button', className: 'link', title: tab.url }, tab.title || tab.url);
    show.addEventListener('click', () => focusTab(tab));
    const close = i === 0 || tab.pinned ? null
      : el('button', { type: 'button', className: 'icon-btn', title: 'Close this copy', ariaLabel: `Close copy of ${tab.title}` }, '×');
    close?.addEventListener('click', async () => {
      await chrome.tabs.remove(tab.id);
      await render();
    });
    copies.append(el('li', { className: 'copy' }, show, ...tags, close));
  });

  const toggle = el('button', { type: 'button', className: 'icon-btn', title: 'Show copies', ariaExpanded: 'false',
    ariaLabel: `Show ${set.tabs.length} copies of ${keeper.title}` }, '▾');
  toggle.addEventListener('click', () => {
    copies.hidden = !copies.hidden;
    toggle.ariaExpanded = String(!copies.hidden);
    toggle.textContent = copies.hidden ? '▾' : '▴';
  });
  const merge = el('button', { type: 'button', className: 'ghost', title: 'Keep one tab, close the copies' }, 'Merge');
  merge.addEventListener('click', async () => {
    await mergeSets([set]);
    await render();
  });

  const head = el('div', { className: 'set-head' },
    canMarkTitles
      ? el('span', { className: 'dot-emoji', ariaHidden: 'true' }, dotFor(set.key))
      : el('span', { className: 'dot', style: `background:${GROUP_HEX[colorFor(set.key)]}` }),
    favicon(keeper),
    el('div', { className: 'set-text' },
      el('div', { className: 'title', title: keeper.url }, keeper.title || keeper.url),
      el('div', { className: 'host' }, hostLabel(keeper.url))),
    el('span', { className: 'chip', title: `${set.tabs.length} tabs show this page` }, `×${set.tabs.length}`),
    merge, toggle);
  return el('li', { className: 'set' }, head, copies);
}

async function render() {
  const [settings, sets, recent, windows] = await Promise.all([
    getSettings(), getDuplicateSets(), getRecent(), chrome.windows.getAll({ windowTypes: ['normal'] })]);
  const windowIndex = new Map(windows.map((w, i) => [w.id, i + 1]));
  for (const set of sets) for (const tab of set.tabs) tab.windowIndex = windowIndex.get(tab.windowId);

  $('active').checked = !settings.paused;
  $('activeText').textContent = settings.paused ? 'Paused' : 'On';
  $('colorDuplicates').checked = settings.colorDuplicates;
  $('ignoreFragment').checked = settings.ignoreFragment;
  if (document.activeElement !== $('allowList')) $('allowList').value = settings.allowList.join('\n');

  const extra = sets.reduce((n, set) => n + set.tabs.length - 1, 0);
  $('count').textContent = String(extra);
  $('countLabel').textContent = extra === 1 ? 'duplicate tab open' : 'duplicate tabs open';
  $('count').parentElement.parentElement.classList.toggle('has', extra > 0);
  $('mergeAll').hidden = extra === 0;
  $('empty').hidden = extra > 0;
  $('sets').replaceChildren(...sets.map((set) => renderSet(set, windows.length)));

  $('recentBox').hidden = recent.length === 0;
  $('recent').replaceChildren(...recent.map((r) => el('li', {},
    el('span', { className: 'title', title: r.url }, r.title), el('span', { className: 'muted small' }, ago(r.at)))));

  $('stats').textContent = `${settings.closedCount} duplicate tab${settings.closedCount === 1 ? '' : 's'} closed so far`;
}

$('active').addEventListener('change', (e) => chrome.storage.local.set({ paused: !e.target.checked }).then(render));
$('ignoreFragment').addEventListener('change', (e) => chrome.storage.local.set({ ignoreFragment: e.target.checked }).then(render));
$('colorDuplicates').addEventListener('change', async (e) => {
  await chrome.storage.local.set({ colorDuplicates: e.target.checked });
  await (e.target.checked ? colorDuplicates() : uncolorDuplicates());
});
$('allowList').addEventListener('change', (e) => chrome.storage.local.set({
  allowList: e.target.value.split('\n').map((d) => d.trim()).filter(Boolean),
}).then(render));
$('mergeAll').addEventListener('click', async () => {
  await mergeSets(await getDuplicateSets());
  await render();
});

$('colorRow').hidden = !canGroup && !canMarkTitles;
if (canMarkTitles) $('colorLabel').textContent = 'Mark duplicate tabs with a colored dot';
const [command] = (await chrome.commands.getAll()).filter((c) => c.name === 'merge-duplicates');
$('shortcut').textContent = command?.shortcut || 'not set';
await render();
