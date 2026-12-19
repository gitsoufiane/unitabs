# 🗂️ UniTabs

One tab per page, in Chrome and Safari. When a link opens a page that is already open, UniTabs closes the new copy and shows the tab you already have.

Project page: <https://schaoufi.com/projects/unitabs>

![UniTabs popup](store/popup-light.png)

## Features

- **Stops duplicates** from links, `target=_blank`, typed URLs, and redirects.
- **Background tabs** (Cmd or Ctrl + click) close quietly. You stay on your page.
- **Smart matching:** `www.`, trailing `/`, `http`/`https`, query order, and tracking parameters (`utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`) do not count.
- **Colors:** copies that are already open get one color per page. Chrome uses a colored tab group (title starts with `⧉`). Safari has no tab groups for extensions, so it puts a colored dot (🟠 🟣 🔵 🔴 🟡 🟢 🟤) at the start of the tab title.
- **Merge:** one page, all pages (`Alt+Shift+U`), or close one copy from the popup.
- **Badge** shows how many extra copies are open now.
- **Recently stopped** lists the last 5 pages UniTabs closed (this browser session only).
- **Light and dark** popup.

## Safe by design

- Sign-in and payment popups (`popup` windows) are never closed.
- Incognito (private) and normal tabs never match.
- Tabs that Chrome restores at startup are never closed.
- The tab you already have is never closed or reloaded.
- A tab that navigates by itself to an open page is not closed, so its back history stays.
- Merge never closes pinned tabs and never touches your own tab groups.
- `localhost`, `127.0.0.1`, `chrome://`, `file://`, and extension pages are skipped.

## Install in Chrome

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

## Install in Safari (Mac)

UniTabs for Safari is a small Mac app that holds the extension. It is not signed by Apple, so Safari only runs it while **Allow unsigned extensions** is on. Needs Safari 16.4 or later (macOS 12 or later), Apple silicon or Intel.

1. Download [`UniTabs-safari.zip`](https://github.com/gitsoufiane/unitabs/releases/latest/download/UniTabs-safari.zip) and unzip it.
2. Drag `UniTabs.app` to **Applications**, then open it once. macOS may block it the first time: open **System Settings > Privacy & Security** and click **Open Anyway**.
3. In Safari, open **Settings > Advanced** and check **Show features for web developers**.
4. Open **Settings > Developer** and check **Allow unsigned extensions**. Safari asks for your password.
5. Open **Settings > Extensions** and check **UniTabs**.
6. Click the UniTabs button in the toolbar and choose **Always Allow on Every Website**. Safari hides tab URLs from UniTabs without this.

**Each time Safari starts:** Safari turns **Allow unsigned extensions** off when it quits ([Apple docs](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension)). Turn it on again in **Settings > Developer**; UniTabs stays checked.

**Update:** quit Safari, replace `UniTabs.app` in Applications with the new one, and open it once.

**Safari limits:**

- Duplicates are found only inside the current Safari tab group. A page open in tab group A does not block the same page in tab group B.
- No colored tab groups: Safari marks duplicates with a dot in the title instead. A bookmark you make while the dot is there keeps the dot in its name.
- Safari finds a new duplicate a little later than Chrome (after the page starts to load), so you may see it for a moment.

## Settings (popup)

- **On / Paused** switch.
- **Color duplicate tabs in groups** (Chrome) or **Mark duplicate tabs with a colored dot** (Safari). On by default.
- **Ignore the part after `#`** (off by default; Gmail and other apps use it as a page route).
- **Allow duplicates on these domains**, one per line. Subdomains are included.
- Right-click a link, then **Open link in new tab (allow duplicate)** to keep one copy on purpose.

## Privacy

UniTabs reads tab URLs and titles on your device only. No network requests, no analytics. In Safari, it also changes the title of duplicate tabs to add the dot. See [PRIVACY.md](PRIVACY.md).

## Development

One `src/` folder serves both browsers. `manifest.json` is the Chrome manifest; `scripts/safari-manifest.jq` derives the Safari one from it.

```sh
npm test                        # unit tests (Node only)
npm run test:e2e                # 16 scenarios in Chromium with the extension loaded
npm run package                 # dist/unitabs-<version>.zip (Chrome)
npm run safari                  # dist/UniTabs-safari-<version>.zip (needs Xcode)
npm run safari:install          # install that zip into /Applications for a local check
node scripts/popup-shots.mjs    # popup screenshots for the store
npm run assets                  # icons and store images from assets/icon.svg
```

`test:e2e` and the image scripts need Playwright's Chromium (branded Chrome does not load unpacked extensions from the command line). Set `PLAYWRIGHT_CORE` and `CHROMIUM` if your paths differ from the defaults in `test/e2e.mjs`.

**Release both browsers:**

1. Raise `version` in `manifest.json` and `package.json`.
2. Run `npm test`, `npm run test:e2e`, `npm run package`, and `npm run safari`.
3. Create a GitHub release with both files, named `unitabs.zip` and `UniTabs-safari.zip`.

Chrome Web Store fields, for a later store submission: [STORE.md](STORE.md).

## Files

```text
manifest.json             MV3 manifest (Chrome)
src/background.js         service worker: stop duplicates, badge, colors
src/normalize.js          URL rules
src/duplicates.js         duplicate sets, keeper choice, colors and title dots
src/actions.js            merge, groups or title dots, recent list (popup and worker)
src/popup.*               popup UI
scripts/safari-manifest.jq  Chrome manifest -> Safari manifest
scripts/build-safari.sh   Safari app build (unsigned, ad-hoc signature for the sandbox)
scripts/install-safari.sh local Safari install, removes stale copies
icons/                    toolbar and store icons
assets/icon.svg           icon source
store/                    store screenshots and promo tile
```
