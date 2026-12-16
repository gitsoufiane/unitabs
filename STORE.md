# Chrome Web Store submission

Status: not published. UniTabs ships as a GitHub release for manual install (see README). This file keeps the store fields for a later submission.

Copy each field into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Rules come from the Chrome docs listed at the end.

## Package

`npm run package` makes `dist/unitabs-<version>.zip`. Upload that file.

## Store listing tab

**Name:** UniTabs

**Summary** (manifest `description`, max 132 characters):
🗂️ One tab per page. When a link opens a page that is already open, UniTabs shows that tab instead of a copy.

**Category:** Tools (Workflow & Planning)

**Language:** English

**Description:**

```text
🗂️ One tab per page.

When you open a link to a page that is already open, UniTabs closes the new copy and takes you to the tab you already have. Your tab strip stays short and clean.

✨ What it does
• Stops duplicate tabs: links, new-tab links, typed URLs, and short links that redirect.
• Background tabs (Cmd or Ctrl + click) close quietly, and you stay on your page.
• Smart matching: www, a trailing slash, http or https, query order, and tracking parameters (utm_*, fbclid, gclid) do not make a page different.
• Colors: duplicates that are already open get one colored tab group per page.
• Merge: keep one tab of a page, merge all pages at once, or close one copy. Shortcut: Alt+Shift+U.
• Recently stopped: see the last pages UniTabs stopped from opening twice.
• Light and dark mode.

🛡️ Safe by design
• Never closes sign-in or payment popups.
• Never mixes incognito and normal tabs.
• Never closes tabs that Chrome restores at startup.
• Never closes or reloads the tab you already have, so form input is safe.
• Never closes pinned tabs when you merge.
• Leaves your own tab groups alone.

⚙️ You are in control
• Pause with one switch.
• Allow duplicates on domains you choose (for example meet.google.com).
• Right-click a link and choose "Open link in new tab (allow duplicate)" to keep one copy on purpose.
• Choose whether the part after # in a URL makes a different page.

🔒 Privacy
UniTabs works only on your device. No network requests, no analytics, no ads, no accounts.
```

**Graphics:**

| Field | File | Size |
| --- | --- | --- |
| Store icon | `icons/icon128.png` | 128x128 |
| Screenshot 1 | `store/screenshot-1.png` | 1280x800 |
| Screenshot 2 | `store/screenshot-4.png` | 1280x800 |
| Screenshot 3 | `store/screenshot-2.png` | 1280x800 |
| Screenshot 4 | `store/screenshot-3.png` | 1280x800 |
| Small promo tile | `store/promo-small-440x280.png` | 440x280 |

Run `npm run assets` after you change `assets/icon.svg`. Run `node scripts/popup-shots.mjs` first when the popup changes.

## Privacy tab

**Single purpose:**
UniTabs prevents and removes duplicate browser tabs. When a new tab opens a page that is already open, it closes the new tab and shows the open one. It also lists, colors, and merges duplicate tabs that are already open.

**Permission justifications:**

- `tabs`: Read the URL and title of open tabs, to find tabs that show the same page, and to close or switch to a tab.
- `tabGroups`: Put the copies of one page in a colored tab group, and remove only the groups that UniTabs made.
- `webNavigation`: Know the final URL of a new tab after redirects, and which tab opened a link, so a copy is found before the user works in it.
- `storage`: Save the user's settings and the list of recently stopped pages on the device.
- `contextMenus`: Add the "Open link in new tab (allow duplicate)" item to the link menu.

**Remote code:** No, I am not using remote code.

**Data usage:** In the first group, check the box for web browsing activity or history. UniTabs reads tab URLs, and the User Data FAQ counts "the domains or URLs the browser interacts with" as user data, even when it stays on the device. In the second group, check every certification box (no sale, no unrelated use, no credit or lending use). The doc shows these boxes only as an image, so confirm the exact labels in the dashboard.

**Privacy policy URL:** <https://schaoufi.com/projects/unitabs/privacy> (same text as `PRIVACY.md`; also at <https://github.com/gitsoufiane/unitabs/blob/master/PRIVACY.md>).

**Homepage URL:** <https://schaoufi.com/projects/unitabs>

**Support URL:** <https://github.com/gitsoufiane/unitabs/issues>

## Distribution tab

- Visibility: Public.
- Regions: All regions.
- Price: Free.

## Before you submit

- [ ] `npm test` and `npm run test:e2e` pass.
- [ ] `version` in `manifest.json` is higher than the last published version.
- [ ] The privacy URL above loads, and it is in the Privacy tab.
- [ ] A developer account is registered (one-time fee) and the contact email is verified.

## Sources

- Images: https://developer.chrome.com/docs/webstore/images
- Listing: https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- Privacy tab: https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- Program policies: https://developer.chrome.com/docs/webstore/program-policies/policies
- User data FAQ: https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- Permission warnings: https://developer.chrome.com/docs/extensions/reference/permissions-list
