// Renders the icons into icons/ and the Chrome Web Store images into store/.
// Uses the same playwright-core and Chromium as test/e2e.mjs.
import { readFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const corePath = process.env.PLAYWRIGHT_CORE ?? '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core';
const executablePath = process.env.CHROMIUM ?? join(homedir(),
  'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const { chromium } = await import(pathToFileURL(join(corePath, 'index.mjs')).href);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'assets/icon.svg'), 'utf8');
const iconUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
mkdirSync(join(root, 'icons'), { recursive: true });
mkdirSync(join(root, 'store'), { recursive: true });

const browser = await chromium.launch({ executablePath });

async function render(html, width, height, path, omitBackground = false) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<!doctype html><html><body style="margin:0">${html}</body></html>`);
  await page.screenshot({ path, omitBackground });
  await page.close();
}

for (const size of [16, 32, 48, 128]) {
  // Small toolbar sizes use the full canvas; Web Store wants 16 px transparent padding at 128.
  const img = size === 128
    ? `<img src="${iconUri}" width="128" height="128">`
    : `<img src="${iconUri}" style="width:${size * 1.333}px;height:${size * 1.333}px;margin:${-size / 6}px">`;
  await render(`<div style="width:${size}px;height:${size}px;overflow:hidden">${img}</div>`, size, size, join(root, `icons/icon${size}.png`), true);
}

const font = 'font-family: -apple-system, system-ui, sans-serif';
const tab = (label, extra = '') => `<div style="display:flex;align-items:center;gap:10px;background:#fff;border-radius:12px 12px 0 0;
  padding:14px 22px;font-size:22px;color:#1f2937;min-width:190px;${extra}">${label}</div>`;

const scene = (title, before, after, note) => `
<div style="width:1280px;height:800px;${font};background:linear-gradient(135deg,#EEF2FF,#E0E7FF);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px">
  <div style="display:flex;align-items:center;gap:18px"><img src="${iconUri}" width="96" height="96">
    <div style="font-size:54px;font-weight:700;color:#312E81">${title}</div></div>
  <div style="display:flex;align-items:center;gap:40px">
    <div style="display:flex;gap:6px;background:#C7D2FE;padding:14px 14px 0;border-radius:16px 16px 0 0">${before}</div>
    <div style="font-size:64px;color:#4338CA">→</div>
    <div style="display:flex;gap:6px;background:#C7D2FE;padding:14px 14px 0;border-radius:16px 16px 0 0">${after}</div>
  </div>
  <div style="font-size:28px;color:#3730A3;max-width:1000px;text-align:center;line-height:1.4">${note}</div>
</div>`;

const dup = 'outline:4px solid #F87171';
const active = 'outline:4px solid #4F46E5';
await render(scene('One tab per page',
  tab('📄 Docs') + tab('📬 Inbox') + tab('📄 Docs', dup),
  tab('📄 Docs', active) + tab('📬 Inbox'),
  'Open a link that is already open, and UniTabs takes you to the open tab. No copy is left behind.'),
1280, 800, join(root, 'store/screenshot-1.png'));

await render(scene('Smart about URLs',
  tab('example.com/a') + tab('www.example.com/a/?utm_source=mail', dup),
  tab('example.com/a', active),
  'Same page, different text: www, a trailing slash, http or https, and tracking parameters such as utm_source and fbclid.'),
1280, 800, join(root, 'store/screenshot-2.png'));

await render(scene('Stays out of your way',
  tab('🔐 Sign-in popup') + tab('🕶️ Incognito') + tab('📌 Pinned'),
  tab('🔐 Sign-in popup') + tab('🕶️ Incognito') + tab('📌 Pinned'),
  'Sign-in popups, incognito tabs, and tabs that Chrome restores at startup are never closed. Pause it any time, or allow a domain.'),
1280, 800, join(root, 'store/screenshot-3.png'));

// Needs store/popup-light.png from scripts/popup-shots.mjs.
const popupUri = `data:image/png;base64,${readFileSync(join(root, 'store/popup-light.png')).toString('base64')}`;
await render(`
<div style="width:1280px;height:800px;${font};background:linear-gradient(135deg,#EEF2FF,#E0E7FF);display:flex;align-items:center;justify-content:center;gap:80px">
  <div style="max-width:520px">
    <div style="font-size:54px;font-weight:700;color:#312E81;line-height:1.1">See every copy.<br>Merge in one click.</div>
    <div style="font-size:26px;color:#3730A3;margin-top:24px;line-height:1.45">Copies of a page get one color in your tab strip. Merge one page, merge all, or close a single copy.</div>
  </div>
  <img src="${popupUri}" width="432" style="border-radius:16px;box-shadow:0 24px 60px rgb(49 46 129 / 0.25)">
</div>`, 1280, 800, join(root, 'store/screenshot-4.png'));

await render(`
<div style="width:440px;height:280px;${font};background:linear-gradient(135deg,#6366F1,#4338CA);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff">
  <img src="${iconUri}" width="128" height="128" style="margin:-16px">
  <div style="font-size:40px;font-weight:700">UniTabs</div>
</div>`, 440, 280, join(root, 'store/promo-small-440x280.png'));

await browser.close();
console.log('Rendered icons/ and store/');
