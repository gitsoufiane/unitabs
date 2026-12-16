# UniTabs: plan

Goal: when a new tab opens a URL that is already open in Chrome, close the new tab and show the existing one.

## 1. Platform facts (checked in Chrome docs, 2026-12-16)

- Chrome has no API to stop a tab before it opens. The extension can only see the new tab, then close it. A short flash is unavoidable.
- `chrome.tabs.Tab.url` and `pendingUrl` need the `"tabs"` permission (or host permissions). `pendingUrl` is the URL before the page commits.
- `chrome.webNavigation.onCreatedNavigationTarget` gives `sourceTabId`, `tabId`, `url` when a page opens a link in a new tab or window.
- `chrome.webNavigation.onHistoryStateUpdated` fires on `history.pushState` (single-page apps change URL without a load).
- Manifest V3 (MV3) background code is a service worker. Chrome stops it when idle, so memory state is lost.

Sources:
- https://developer.chrome.com/docs/extensions/reference/api/tabs
- https://developer.chrome.com/docs/extensions/reference/api/webNavigation

## 2. Gaps in the simple idea ("same URL = close")

| # | Gap | Decision |
|---|-----|----------|
| 1 | Same page, different URL text: `http`/`https`, `www.`, trailing `/`, query order, `utm_*`, `fbclid`, `gclid`. | Compare a normalized URL key (see section 4). |
| 2 | `#fragment`: `page#a` and `page#b` are the same document, but hash-routed apps (`mail.google.com/#inbox`) use it as a route. | Default: keep the fragment in the key. Option: ignore it. |
| 3 | Redirects: a short link (`t.co/x`, `bit.ly/x`) lands on a page that is already open. | Check again when the main frame commits (`onCommitted`) with the final URL. |
| 4 | At `tabs.onCreated`, `url` and `pendingUrl` can be empty. | Check on `onCreated`, `onCreatedNavigationTarget`, and `onUpdated` (`changeInfo.url`). First match wins. |
| 5 | Background open (Cmd+click, middle-click). Jumping to the old tab would break the user's flow. | New tab active: switch to the old tab. New tab in background: close it, do not switch, show a badge and a short notification. |
| 6 | Old tab is in another window. | Focus that window, then activate the tab. |
| 7 | Incognito and normal profiles. | Never match across them. Incognito off by default. |
| 8 | OAuth and payment popups (`window.open`) talk to their opener. Closing them breaks login. | Ignore tabs in windows of type `popup`. |
| 9 | Session restore or "Reopen closed window" creates many tabs at once. | Do not auto-close at browser start or on restore. Offer a "Close duplicates" button instead. |
| 10 | Race: user opens 5 copies of one link fast. | Handle events in one serial queue. Keep a set of tab IDs that are being closed. |
| 11 | Service worker restarts. | No long-lived index. Each check runs `chrome.tabs.query({})`. It is fast for hundreds of tabs. |
| 12 | Old tab is discarded (sleeping) or pinned. | Still a match. Activating it reloads it; that is fine. |
| 13 | Same tab navigates to a URL that is open in another tab (omnibox, normal link click). | Out of scope by default: closing that tab loses its back history. Option for later. |
| 14 | Pages that must not be deduplicated: `chrome://newtab`, `about:blank`, `chrome://*`, extension pages, `file://`, `view-source:`, `localhost` dev servers, Google Meet, docs where the user wants two copies. | Built-in skip list plus a user allow list (by domain). |
| 15 | User wants a duplicate on purpose. | Toolbar "Pause" toggle and a context menu item "Open link in new tab (allow duplicate)". |
| 16 | Old tab has unsaved form input. | Never close or reload the old tab. Only the new one is closed. |
| 17 | Privacy: `"tabs"` permission shows "Read your browsing history". | No network calls, no analytics, data stays in `chrome.storage.local`. State this in the store listing. |
| 18 | Tab groups and split view. | Activating the old tab is enough. Chrome expands a collapsed group when its tab becomes active (verify in manual test). |

## 3. Architecture

```text
unitabs/
  manifest.json        MV3, permissions: tabs, webNavigation, storage, contextMenus, notifications
  src/normalize.js     pure function: urlKey(url, options) -> string | null
  src/background.js    events, serial queue, match and close logic
  src/popup.html/.js   Pause toggle, "Close duplicates now", count of closed tabs
  src/options.html/.js fragment option, tracking params list, allow list
  test/normalize.test.js  node:test unit tests
```

No build step, no dependencies. Plain ES modules.

Flow for one event:
1. Get the candidate URL (`pendingUrl || url`, or `details.url`).
2. Skip if paused, if the tab is in the closing set, if the window is `popup`, or if `urlKey` returns `null` (skip list, allow list).
3. `chrome.tabs.query({})`, filter same `incognito` value, exclude the tab itself, find the first tab with the same key (check `pendingUrl` too, so two loading tabs match).
4. On match: add tab ID to the closing set, `chrome.tabs.remove(newTab)`, then switch or notify (gap 5).

## 4. URL key rules (`normalize.js`)

1. Parse with `new URL()`. Invalid: return `null`.
2. Only `http:` and `https:`. Other schemes: return `null`.
3. Lowercase host. Remove leading `www.`.
4. Treat `http` and `https` as equal (key drops the scheme).
5. Remove default ports.
6. Remove a trailing `/` from the path (not from `/` alone).
7. Remove tracking params: `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`. Sort the remaining params.
8. Fragment: keep by default; drop when the option is on.

## 5. Steps

1. Write `normalize.js` and its unit tests first (`node --test`). Cases: each rule in section 4, plus `null` for skip-listed URLs.
2. Write `manifest.json` and `background.js` with events from gap 4 and the serial queue.
3. Add the background-tab notification and toolbar badge.
4. Add popup: Pause, "Close duplicates now" (keeps the oldest tab of each key; skips pinned tabs).
5. Add options page and context menu item.
6. Manual test matrix in Chrome (load unpacked):
   - Cmd+click a link that is already open (background case).
   - Click a `target=_blank` link that is already open (active case).
   - Paste a URL in a new tab.
   - Short link that redirects to an open page.
   - Old tab in another window; old tab discarded; old tab pinned; old tab in a collapsed group.
   - Google login popup (must stay open).
   - Open the same link 5 times fast (only one survives).
   - Quit and restore Chrome with duplicates (nothing closes).
   - Incognito window with the same URL (nothing closes).
7. Optional later: Chrome Web Store listing with the privacy text from gap 17.

## 6. Out of scope for v1

- Same-tab navigation dedup (gap 13).
- Sync of settings across devices.
- Fuzzy matching (same article, different URL).
