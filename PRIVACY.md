# UniTabs privacy policy

Last updated: 2026-12-19

UniTabs is a browser extension for Chrome and Safari that finds and closes duplicate tabs.

Public copy: <https://schaoufi.com/projects/unitabs/privacy>

## Data UniTabs reads

- The URL and title of your open tabs. UniTabs compares URLs to find tabs that show the same page.
- Tab group information (Chrome), to color duplicate tabs and to leave your own groups alone.

## Data UniTabs changes

- In Safari, UniTabs adds a colored dot to the start of the title of a duplicate tab, and removes it when the duplicate is gone. It changes nothing else on the page, and it reads nothing from the page.

## Data UniTabs stores

All data stays on your device:

- Your settings (on or paused, colors, fragment rule, allowed domains) and the count of closed tabs, in `chrome.storage.local`.
- The last 5 pages that UniTabs stopped from opening twice, in `chrome.storage.session`. The browser deletes this list when you close it. Incognito and private pages are never added.

## Data UniTabs shares

None. UniTabs makes no network requests. It has no analytics, no ads, no accounts, and no remote code. No person reads your data, and UniTabs sells or transfers it to no one.

The use of information that UniTabs gets from browser APIs follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Delete your data

Chrome: remove the extension from `chrome://extensions`. Safari: delete `UniTabs.app` from Applications. The browser deletes all UniTabs data.

## Contact

Open an issue at <https://github.com/gitsoufiane/unitabs/issues>, or email <soufiane.chaoufi@gmail.com>.
