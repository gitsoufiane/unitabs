// Opens the real popup with sample duplicate tabs and saves light and dark screenshots to store/popup-*.png.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const corePath = process.env.PLAYWRIGHT_CORE ?? '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core';
const executablePath = process.env.CHROMIUM ?? join(homedir(),
  'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const { chromium } = await import(pathToFileURL(join(corePath, 'index.mjs')).href);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(root, 'store'), { recursive: true });

const titles = { '/docs': 'Project plan – Docs', '/issue': 'Fix login retry · Issue #42', '/inbox': 'Inbox (3)' };
const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<title>${titles[req.url] ?? req.url}</title>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const profile = mkdtempSync(join(tmpdir(), 'unitabs-shots-'));
const context = await chromium.launchPersistentContext(profile, {
  headless: false, executablePath,
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`,
    `--host-resolver-rules=MAP *.example 127.0.0.1:${port}`],
});
try {
  const sw = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  await sw.evaluate(async () => {
    await chrome.storage.local.set({ paused: true, closedCount: 27 });
    const open = (url) => chrome.tabs.create({ url, active: false });
    for (let i = 0; i < 3; i++) await open('http://docs.example/docs');
    for (let i = 0; i < 2; i++) await open('http://github.example/issue');
    await open('http://mail.example/inbox');
    await chrome.storage.session.set({ recent: [{ url: 'http://news.example/a', title: 'Weekly release notes', at: Date.now() - 4 * 60_000 }] });
  });
  await new Promise((r) => setTimeout(r, 2000));
  for (const scheme of ['light', 'dark']) {
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 360, height: 400 });
    await page.goto(`chrome-extension://${new URL(sw.url()).host}/src/popup.html`);
    await page.locator('.set').nth(1).waitFor();
    await page.locator('.set').first().getByRole('button', { name: /Show/ }).click();
    await page.screenshot({ path: join(root, `store/popup-${scheme}.png`), fullPage: true });
    await page.close();
  }
  console.log('Saved store/popup-light.png and store/popup-dark.png');
} finally {
  await context.close();
  server.close();
  rmSync(profile, { recursive: true, force: true });
}
