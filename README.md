# 🗂️ UniTabs

One tab per page. When a link opens a page that is already open in Chrome, UniTabs closes the new copy and shows the tab you already have.

Project page: <https://schaoufi.com/projects/unitabs>

![UniTabs popup](store/popup-light.png)

## Features

- **Stops duplicates** from links, `target=_blank`, typed URLs, and redirects.
- **Background tabs** (Cmd or Ctrl + click) close quietly. You stay on your page.
- **Smart matching:** `www.`, trailing `/`, `http`/`https`, query order, and tracking parameters (`utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`) do not count.
- **Colors:** copies that are already open get one colored tab group per page (title starts with `⧉`).
- **Merge:** one page, all pages (`Alt+Shift+U`), or close one copy from the popup.
- **Badge** shows how many extra copies are open now.
- **Recently stopped** lists the last 5 pages UniTabs closed (this browser session only).
- **Light and dark** popup.

## Safe by design

- Sign-in and payment popups (`popup` windows) are never closed.
- Incognito and normal tabs never match.
- Tabs that Chrome restores at startup are never closed.
- The tab you already have is never closed or reloaded.
- A tab that navigates by itself to an open page is not closed, so its back history stays.
- Merge never closes pinned tabs and never touches your own tab groups.
- `localhost`, `chrome://`, `file://`, and extension pages are skipped.

## Install

UniTabs is not in the Chrome Web Store. Install it by hand (works in Chrome, Edge, Brave, and other Chromium browsers):

1. Download [`unitabs.zip`](https://github.com/gitsoufiane/unitabs/releases/latest/download/unitabs.zip) from the latest release.
2. Unzip it into a folder you keep, for example `Documents/unitabs`. Chrome loads the extension from that folder, so do not delete or move it.
3. Open `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and select the unzipped folder (the one that contains `manifest.json`).
6. Optional: pin UniTabs from the puzzle icon in the toolbar.

**Update:** download the new zip, replace the files in the same folder, then click the reload arrow on the UniTabs card in `chrome://extensions`. Your settings stay. Chrome does not update it by itself.

Why not a `.crx` file: on Windows and macOS, Chrome installs `.crx` files only from the Chrome Web Store ([Chrome docs](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions)).

To change the shortcut, open `chrome://extensions/shortcuts`.

## Settings (popup)

- **On / Paused** switch.
- **Color duplicate tabs in groups** (on by default).
- **Ignore the part after `#`** (off by default; Gmail and other apps use it as a page route).
- **Allow duplicates on these domains**, one per line. Subdomains are included.
- Right-click a link, then **Open link in new tab (allow duplicate)** to keep one copy on purpose.

## Privacy

UniTabs reads tab URLs and titles on your device only. No network requests, no analytics. See [PRIVACY.md](PRIVACY.md).

## Development

```sh
npm test                        # unit tests (Node only)
npm run test:e2e                # 14 scenarios in Chromium with the extension loaded
node scripts/popup-shots.mjs    # popup screenshots for the store
npm run assets                  # icons and store images from assets/icon.svg
npm run package                 # dist/unitabs-<version>.zip for a release
```

`test:e2e` and the image scripts need Playwright's Chromium (branded Chrome does not load unpacked extensions from the command line). Set `PLAYWRIGHT_CORE` and `CHROMIUM` if your paths differ from the defaults in `test/e2e.mjs`.

Release: run `npm run package`, then attach the zip to a GitHub release as `unitabs.zip`. Chrome Web Store fields, for a later store submission: [STORE.md](STORE.md).

## Files

```text
manifest.json        MV3 manifest
src/background.js    service worker: stop duplicates, badge, colors
src/normalize.js     URL rules
src/duplicates.js    duplicate sets, keeper choice, colors
src/actions.js       merge, group, recent list (popup and worker)
src/popup.*          popup UI
icons/               toolbar and store icons
assets/icon.svg      icon source
store/               store screenshots and promo tile
```
