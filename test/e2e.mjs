// End-to-end test in a real Chromium with the unpacked extension.
// Needs playwright-core and a Chromium that loads unpacked extensions (branded Chrome does not).
// Override with PLAYWRIGHT_CORE=<path to playwright-core> and CHROMIUM=<browser binary>.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const corePath = process.env.PLAYWRIGHT_CORE ?? '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = await import(pathToFileURL(join(corePath, 'index.mjs')).href);
const executablePath = process.env.CHROMIUM ?? join(homedir(),
  'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const extensionDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const server = createServer((req, res) => {
  if (req.url.startsWith('/redirect')) {
    res.writeHead(302, { location: 'http://site.test/a' });
    return res.end();
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<title>${req.url}</title><a id="blank" target="_blank" href="http://site.test/a">A</a>
    <a id="plain" href="http://site.test/a?utm_source=x">A</a>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = 'http://site.test';

const profile = mkdtempSync(join(tmpdir(), 'unitabs-e2e-'));
const context = await chromium.launchPersistentContext(profile, {
  headless: false,
  executablePath,
  args: [
    `--disable-extensions-except=${extensionDir}`,
    `--load-extension=${extensionDir}`,
    `--host-resolver-rules=MAP *.test 127.0.0.1:${port}`,
  ],
});

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (error) {
    results.push(['FAIL', name, error.message]);
  }
}

try {
  const sw = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const ext = (code, arg) => sw.evaluate(code, arg);
  const tabsFor = (path) => ext(async (url) => (await chrome.tabs.query({}))
    .filter((t) => (t.pendingUrl || t.url).startsWith(url)).length, base + path);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function settle() {
    await sleep(1500);
  }
  const reset = async () => {
    await ext(async () => {
      const tabs = await chrome.tabs.query({});
      await chrome.tabs.remove(tabs.filter((t) => t.url.includes('.test')).map((t) => t.id));
      await chrome.storage.local.clear();
      await chrome.storage.session.clear();
    });
    await settle();
  };

  const pageA = await context.newPage();
  await pageA.goto(`${base}/a`);

  await step('target=_blank link to an open page: new tab closes, old tab active', async () => {
    const pageB = await context.newPage();
    await pageB.goto(`${base}/b`);
    await pageB.click('#blank');
    await settle();
    assert.equal(await tabsFor('/a'), 1);
    const active = await ext(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].url);
    assert.equal(active, `${base}/a`);
    await pageB.close();
  });

  await step('Cmd+click (background tab): new tab closes, current tab stays, badge is empty', async () => {
    const pageB = await context.newPage();
    await pageB.goto(`${base}/b`);
    await pageB.bringToFront();
    await pageB.click('#plain', { modifiers: ['Meta'] });
    await settle();
    assert.equal(await tabsFor('/a'), 1);
    const active = await ext(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].url);
    assert.equal(active, `${base}/b`);
    assert.equal(await ext(() => chrome.action.getBadgeText({})), '');
    await pageB.close();
  });

  await step('typed URL in a new tab with utm params: closes', async () => {
    await ext((url) => chrome.tabs.create({ url }), `${base}/a/?utm_source=mail`);
    await settle();
    assert.equal(await tabsFor('/a'), 1);
  });

  await step('redirect to an open page: closes after redirect', async () => {
    await ext((url) => chrome.tabs.create({ url, active: false }), `${base}/redirect`);
    await settle();
    assert.equal(await tabsFor('/a'), 1);
    assert.equal(await tabsFor('/redirect'), 0);
  });

  await step('popup window (OAuth style) stays open', async () => {
    await pageA.evaluate((url) => window.open(url, 'login', 'popup,width=400,height=400'), `${base}/a`);
    await settle();
    assert.equal(await tabsFor('/a'), 2);
    await ext(async () => {
      const wins = await chrome.windows.getAll({ windowTypes: ['popup'] });
      await Promise.all(wins.map((w) => chrome.windows.remove(w.id)));
    });
    await settle();
  });

  await step('same-tab navigation to an open page is not closed', async () => {
    const pageB = await context.newPage();
    await pageB.goto(`${base}/b`);
    await settle();
    await pageB.goto(`${base}/a`);
    await settle();
    assert.equal(await tabsFor('/a'), 2);
    await pageB.close();
  });

  await step('5 fast tabs of one new page: only 1 stays', async () => {
    await ext(async (url) => {
      for (let i = 0; i < 5; i++) chrome.tabs.create({ url, active: false });
    }, `${base}/c`);
    await settle();
    assert.equal(await tabsFor('/c'), 1);
  });

  await step('different fragment is a different page by default', async () => {
    await ext((url) => chrome.tabs.create({ url, active: false }), `${base}/c#two`);
    await settle();
    assert.equal(await tabsFor('/c'), 2);
  });

  await step('pause allows duplicates; badge counts them and they get one colored group', async () => {
    await ext(() => chrome.storage.local.set({ paused: true }));
    await ext((url) => chrome.tabs.create({ url, active: false }), `${base}/a`);
    await settle();
    assert.equal(await tabsFor('/a'), 2);
    assert.equal(await ext(() => chrome.action.getBadgeText({})), '1');
    const groups = await ext(async (url) => {
      const tabs = (await chrome.tabs.query({})).filter((t) => t.url === url);
      return Promise.all(tabs.map(async (t) => (t.groupId === -1 ? null : (await chrome.tabGroups.get(t.groupId)).title)));
    }, `${base}/a`);
    assert.deepEqual(groups, ['⧉ site.test', '⧉ site.test']);
  });

  await step('turning colors off removes the UniTabs groups', async () => {
    await ext(() => chrome.storage.local.set({ colorDuplicates: false }));
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await popup.locator('details.settings summary').click();
    await popup.getByLabel('Color duplicate tabs in groups').check();
    await settle();
    await popup.getByLabel('Color duplicate tabs in groups').uncheck();
    await settle();
    const grouped = await ext(async () => (await chrome.tabs.query({})).filter((t) => t.groupId !== -1).length);
    assert.equal(grouped, 0);
    await popup.close();
  });

  await step('duplicate in your own tab group: new tab closes, your group stays as it was', async () => {
    await reset();
    const groupId = await ext(async (url) => {
      const tab = await chrome.tabs.create({ url, active: false });
      const id = await chrome.tabs.group({ tabIds: [tab.id] });
      await chrome.tabGroups.update(id, { title: 'Work', color: 'blue' });
      return id;
    }, `${base}/g`);
    await settle();
    await ext((url) => chrome.tabs.create({ url }), `${base}/g`);
    await settle();
    assert.equal(await tabsFor('/g'), 1);
    const state = await ext(async (url) => {
      const [tab] = await chrome.tabs.query({ url });
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return { groupId: tab.groupId, title: (await chrome.tabGroups.get(tab.groupId)).title, activeUrl: active.url };
    }, `${base}/g`);
    assert.deepEqual(state, { groupId, title: 'Work', activeUrl: `${base}/g` });
  });

  await step('copies in two of your groups: counted and merged, never moved to a UniTabs group', async () => {
    await ext(() => chrome.storage.local.set({ paused: true }));
    await ext(async (url) => {
      for (const title of ['Work', 'Home']) {
        const tab = await chrome.tabs.create({ url, active: false });
        const id = await chrome.tabs.group({ tabIds: [tab.id] });
        await chrome.tabGroups.update(id, { title });
      }
    }, `${base}/h`);
    await settle();
    assert.equal(await tabsFor('/h'), 2);
    assert.equal(await ext(() => chrome.action.getBadgeText({})), '1');
    const titles = await ext(async (url) => Promise.all((await chrome.tabs.query({ url }))
      .map(async (t) => (await chrome.tabGroups.get(t.groupId)).title)), `${base}/h`);
    assert.deepEqual(titles.sort(), ['Home', 'Work']);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await popup.locator('.set', { hasText: '/h' }).getByRole('button', { name: 'Merge', exact: true }).click();
    await popup.getByText('Every tab is unique.').waitFor();
    assert.equal(await tabsFor('/h'), 1);
    await popup.close();
  });

  await step('allow list allows duplicates for the domain', async () => {
    await reset();
    await ext(() => chrome.storage.local.set({ allowList: ['site.test'] }));
    await ext(async (url) => {
      await chrome.tabs.create({ url });
      await chrome.tabs.create({ url });
    }, `${base}/d`);
    await settle();
    assert.equal(await tabsFor('/d'), 2);
  });

  await step('popup lists each duplicate page; "Merge" keeps one tab of that page only', async () => {
    await reset();
    await ext(() => chrome.storage.local.set({ paused: true }));
    await ext(async (base) => {
      for (let i = 0; i < 3; i++) await chrome.tabs.create({ url: `${base}/e`, active: false });
      for (let i = 0; i < 2; i++) await chrome.tabs.create({ url: `${base}/f`, active: false });
    }, base);
    await settle();
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await popup.locator('.set').nth(1).waitFor();
    assert.equal(await popup.locator('#count').textContent(), '3');
    assert.equal(await popup.locator('#active').isChecked(), false);
    await popup.locator('.set', { hasText: '/e' }).getByRole('button', { name: 'Merge', exact: true }).click();
    await popup.locator('.set').nth(1).waitFor({ state: 'detached' });
    assert.equal(await tabsFor('/e'), 1);
    assert.equal(await tabsFor('/f'), 2);
    await popup.close();
  });

  await step('popup "Merge all" closes every copy and shows the empty state', async () => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await popup.getByRole('button', { name: 'Merge all' }).click();
    await popup.getByText('Every tab is unique.').waitFor();
    assert.equal(await tabsFor('/f'), 1);
    assert.match(await popup.locator('#stats').textContent(), /^3 duplicate tabs closed/);
    await popup.close();
  });

  await step('recently stopped list shows a page that UniTabs closed', async () => {
    await ext(() => chrome.storage.local.set({ paused: false }));
    await ext((url) => chrome.tabs.create({ url, active: false }), `${base}/f`);
    await settle();
    assert.equal(await tabsFor('/f'), 1);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await popup.getByText('Recently stopped').waitFor();
    assert.equal(await popup.locator('#recent li').count(), 1);
    await popup.close();
  });
} finally {
  await context.close();
  server.close();
  rmSync(profile, { recursive: true, force: true });
}

for (const [status, name, error] of results) console.log(`${status} ${name}${error ? `\n     ${error}` : ''}`);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
