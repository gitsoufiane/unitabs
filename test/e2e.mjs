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

  await step('Cmd+click (background tab): new tab closes, current tab stays, badge shows 1', async () => {
    const pageB = await context.newPage();
    await pageB.goto(`${base}/b`);
    await pageB.bringToFront();
    await pageB.click('#plain', { modifiers: ['Meta'] });
    await settle();
    assert.equal(await tabsFor('/a'), 1);
    const active = await ext(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].url);
    assert.equal(active, `${base}/b`);
    assert.equal(await ext(() => chrome.action.getBadgeText({})), '1');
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

  await step('pause allows duplicates', async () => {
    await ext(() => chrome.storage.local.set({ paused: true }));
    await ext((url) => chrome.tabs.create({ url, active: false }), `${base}/a`);
    await settle();
    assert.equal(await tabsFor('/a'), 2);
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

  await step('popup "Close duplicate tabs now" closes extra tabs, keeps the oldest', async () => {
    await reset();
    await ext(() => chrome.storage.local.set({ paused: true }));
    await ext(async (url) => {
      for (let i = 0; i < 3; i++) await chrome.tabs.create({ url, active: false });
    }, `${base}/e`);
    await settle();
    assert.equal(await tabsFor('/e'), 3);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await popup.getByRole('button', { name: 'Close duplicate tabs now' }).click();
    await popup.getByText('Closed 2 tab(s).').waitFor();
    assert.equal(await tabsFor('/e'), 1);
    assert.equal(await popup.locator('#paused').isChecked(), true);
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
