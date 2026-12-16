// Loads an unzipped release folder in Chromium, the way a user installs it, and checks that a duplicate tab closes.
// Usage: node scripts/check-zip.mjs <unzipped-folder>
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '');
const corePath = process.env.PLAYWRIGHT_CORE ?? '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core';
const executablePath = process.env.CHROMIUM ?? join(homedir(),
  'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const { chromium } = await import(pathToFileURL(join(corePath, 'index.mjs')).href);

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<title>${req.url}</title>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = mkdtempSync(join(tmpdir(), 'unitabs-zip-'));
const context = await chromium.launchPersistentContext(profile, {
  headless: false, executablePath,
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`,
    `--host-resolver-rules=MAP *.test 127.0.0.1:${server.address().port}`],
});
try {
  const sw = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10_000 });
  const manifest = await sw.evaluate(() => chrome.runtime.getManifest());
  const page = await context.newPage();
  await page.goto('http://site.test/x');
  await sw.evaluate(() => chrome.tabs.create({ url: 'http://site.test/x', active: false }));
  await new Promise((r) => setTimeout(r, 1500));
  const count = await sw.evaluate(async () => (await chrome.tabs.query({ url: 'http://site.test/x' })).length);
  console.log(`loaded ${manifest.name} ${manifest.version}; tabs of the same page after a duplicate: ${count}`);
  process.exitCode = count === 1 ? 0 : 1;
} finally {
  await context.close();
  server.close();
  rmSync(profile, { recursive: true, force: true });
}
