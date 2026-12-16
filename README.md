# UniTabs

Chrome extension. When a new tab opens a page that is already open, UniTabs closes the new tab and shows the open one.

## Install (unpacked)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.

## Behavior

- New tab in front (normal click, `target=_blank`, typed URL): it closes, and Chrome switches to the open tab.
- New tab in the background (Cmd+click, middle-click): it closes, you stay where you are, and the toolbar badge counts it.
- Same page means: same host (without `www.`), path (without trailing `/`), and query (without `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`; any order). `http` and `https` match.
- The `#fragment` counts by default. The popup can turn that off.
- Never closed: popup windows (login, payment), incognito against normal tabs, tabs restored at startup, `localhost`, non-web pages, and domains in the allow list.
- A tab that navigates by itself to an open page is not closed, so its back history stays.
- Right-click a link, then **Open link in new tab (allow duplicate)** to keep a duplicate once.
- The popup has Pause, allow list, and **Close duplicate tabs now** (keeps the oldest; never closes pinned tabs).

## Privacy

The `tabs` permission lets UniTabs read tab URLs. UniTabs sends no data anywhere. Settings stay in `chrome.storage.local`.

## Checks

```sh
npm test          # URL rules, Node only
npm run test:e2e  # 11 scenarios in Chromium with the extension loaded
```

`test:e2e` needs Playwright's Chromium. Set `PLAYWRIGHT_CORE` and `CHROMIUM` if your paths differ from the defaults in `test/e2e.mjs`.
